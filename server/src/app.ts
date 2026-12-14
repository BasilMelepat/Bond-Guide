import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { createHmac, scrypt, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';

const MAX_IDS = 500;
const SYNC_KEY = /^[A-Za-z0-9-]{16,64}$/;

interface ProgressDoc {
  syncKey: string;
  checked: string[];
  updatedAt: number;
}

const progressSchema = new mongoose.Schema<ProgressDoc>(
  {
    syncKey: { type: String, required: true, unique: true, index: true },
    checked: { type: [String], default: [] },
    updatedAt: { type: Number, required: true, default: 0 },
  },
  // Explicit collection: shares a database with the rdr2-progress and gta6-progress collections, so never rely on pluralized defaults.
  { versionKey: false, collection: 'bond-progress' },
);
const MODEL_NAME = 'BondProgress';
const Progress =
  (mongoose.models[MODEL_NAME] as mongoose.Model<ProgressDoc> | undefined) ??
  mongoose.model<ProgressDoc>(MODEL_NAME, progressSchema);

interface UserDoc {
  email: string;
  name: string;
  passwordHash: string;
}

const userSchema = new mongoose.Schema<UserDoc>(
  {
    email: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    passwordHash: { type: String, required: true },
  },
  // Shared `users` collection: one account works across the trackers that use the same database.
  // Same shape as the RDR2/GTA 6 servers: bcrypt hash, Date createdAt/updatedAt via timestamps, default __v.
  { collection: 'users', timestamps: true },
);
const USER_MODEL = 'TrackerUser';
const User =
  (mongoose.models[USER_MODEL] as mongoose.Model<UserDoc> | undefined) ?? mongoose.model<UserDoc>(USER_MODEL, userSchema);

// Cached connection: required for Vercel serverless cold/warm invocations.
let connection: Promise<typeof mongoose> | null = null;
export const connectDb = (): Promise<typeof mongoose> => {
  const uri = process.env.MONGODB_URI;
  if (!uri) return Promise.reject(new Error('MONGODB_URI is not set'));
  connection ??= mongoose.connect(uri, { dbName: process.env.MONGODB_DB || undefined }).catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
};

const asyncRoute =
  (handler: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) =>
    handler(req, res).catch(next);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
const TOKEN_TTL_S = 60 * 60 * 24 * 30;

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url');

const jwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  return secret;
};

const sign = (userId: string): string => {
  const body = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_S }),
  )}`;
  return `${body}.${createHmac('sha256', jwtSecret()).update(body).digest('base64url')}`;
};

const verify = (token: string): string | null => {
  const [header, payload, signature] = token.split('.');
  if (!header || !payload || !signature) return null;
  const expected = createHmac('sha256', jwtSecret()).update(`${header}.${payload}`).digest();
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const { sub, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { sub?: unknown; exp?: unknown };
    return typeof sub === 'string' && typeof exp === 'number' && exp > Date.now() / 1000 ? sub : null;
  } catch {
    return null;
  }
};

const BCRYPT_COST = 12;
const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, BCRYPT_COST);

// Legacy `salt:hash` scrypt format, written by earlier Bond builds.
const checkScrypt = (password: string, stored: string): Promise<boolean> =>
  new Promise((resolve) => {
    const [salt, hash] = stored.split(':');
    if (!salt || !hash) return resolve(false);
    scrypt(password, Buffer.from(salt, 'hex'), 64, (error, key) => {
      const expected = Buffer.from(hash, 'hex');
      resolve(!error && key.length === expected.length && timingSafeEqual(key, expected));
    });
  });

const checkPassword = async (password: string, stored: string): Promise<boolean> =>
  /^\$2[aby]\$/.test(stored) ? bcrypt.compare(password, stored).catch(() => false) : checkScrypt(password, stored);

const publicUser = (user: { _id: unknown; email: string; name: string }) => ({
  id: String(user._id),
  email: user.email,
  name: user.name,
});

const parseCredentials = (body: unknown): { email: string; password: string; name: string } | string => {
  if (typeof body !== 'object' || body === null) return 'Invalid payload';
  const { email, password, name } = body as Record<string, unknown>;
  if (typeof email !== 'string' || !EMAIL.test(email.trim()) || email.length > 254) return 'Enter a valid email address.';
  if (typeof password !== 'string' || password.length === 0) return 'Enter your password.';
  if (password.length > MAX_PASSWORD) return 'Password is too long.';
  const cleanName = typeof name === 'string' ? name.trim().slice(0, 40) : '';
  return { email: email.trim().toLowerCase(), password, name: cleanName };
};

const parseBody = (body: unknown): { checked: string[]; updatedAt: number } | null => {
  if (typeof body !== 'object' || body === null) return null;
  const { checked, updatedAt } = body as Record<string, unknown>;
  if (!Array.isArray(checked) || checked.length > MAX_IDS) return null;
  if (!checked.every((id) => typeof id === 'string' && id.length <= 80)) return null;
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return null;
  return { checked: [...new Set(checked as string[])], updatedAt };
};

export const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true }));
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post(
  '/api/auth/signup',
  asyncRoute(async (req, res) => {
    const creds = parseCredentials(req.body);
    if (typeof creds === 'string') {
      res.status(400).json({ error: creds });
      return;
    }
    if (creds.password.length < MIN_PASSWORD) {
      res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD} characters.` });
      return;
    }
    await connectDb();
    try {
      const user = await User.create({
        email: creds.email,
        name: creds.name || creds.email.split('@')[0],
        passwordHash: await hashPassword(creds.password),
      });
      res.status(201).json({ token: sign(String(user._id)), user: publicUser(user) });
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      res.status(409).json({ error: 'An account with this email already exists.' });
    }
  }),
);

app.post(
  '/api/auth/login',
  asyncRoute(async (req, res) => {
    const creds = parseCredentials(req.body);
    if (typeof creds === 'string') {
      res.status(400).json({ error: creds });
      return;
    }
    await connectDb();
    const user = await User.findOne({ email: creds.email }).lean();
    if (!user || !(await checkPassword(creds.password, user.passwordHash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    res.json({ token: sign(String(user._id)), user: publicUser(user) });
  }),
);

const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization ?? '';
  const userId = header.startsWith('Bearer ') ? verify(header.slice(7)) : null;
  if (!userId) {
    res.status(401).json({ error: 'Not signed in' });
    return;
  }
  res.locals.userId = userId;
  next();
};

app.get(
  '/api/auth/me',
  requireAuth,
  asyncRoute(async (_req, res) => {
    await connectDb();
    const user = mongoose.isValidObjectId(res.locals.userId) ? await User.findById(res.locals.userId).lean() : null;
    if (!user) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }
    res.json({ user: publicUser(user) });
  }),
);

const loadProgress = async (key: string) => {
  await connectDb();
  const doc = await Progress.findOne({ syncKey: key }).lean();
  return { checked: doc?.checked ?? [], updatedAt: doc?.updatedAt ?? 0 };
};

const saveProgress = async (key: string, payload: { checked: string[]; updatedAt: number }) => {
  await connectDb();
  try {
    await Progress.findOneAndUpdate(
      { syncKey: key, updatedAt: { $lte: payload.updatedAt } },
      { $set: payload },
      { upsert: true },
    );
  } catch (error) {
    // Duplicate key on upsert = server already holds a newer doc; return it below.
    if ((error as { code?: number }).code !== 11000) throw error;
  }
  return loadProgress(key);
};

// Account progress lives beside key-based progress, under a reserved key derived from the user id.
const accountKey = (res: Response) => `acct-${String(res.locals.userId)}`;

app.get(
  '/api/progress/me',
  requireAuth,
  asyncRoute(async (_req, res) => {
    res.json(await loadProgress(accountKey(res)));
  }),
);

app.put(
  '/api/progress/me',
  requireAuth,
  asyncRoute(async (req, res) => {
    const payload = parseBody(req.body);
    if (!payload) {
      res.status(400).json({ error: 'Invalid payload' });
      return;
    }
    res.json(await saveProgress(accountKey(res), payload));
  }),
);

app.use('/api/progress/:syncKey', (req, res, next) => {
  if (!SYNC_KEY.test(req.params.syncKey ?? '')) {
    res.status(400).json({ error: 'Invalid sync key' });
    return;
  }
  next();
});

app.get(
  '/api/progress/:syncKey',
  asyncRoute(async (req, res) => {
    res.json(await loadProgress(String(req.params.syncKey)));
  }),
);

app.put(
  '/api/progress/:syncKey',
  asyncRoute(async (req, res) => {
    const payload = parseBody(req.body);
    if (!payload) {
      res.status(400).json({ error: 'Invalid payload' });
      return;
    }
    res.json(await saveProgress(String(req.params.syncKey), payload));
  }),
);

app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: 'Internal server error' });
});
