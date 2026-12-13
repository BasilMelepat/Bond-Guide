export interface RemoteProgress {
  readonly checked: string[];
  readonly updatedAt: number;
}

export interface User {
  readonly id: string;
  readonly email: string;
  readonly name: string;
}

export interface Credentials {
  readonly email: string;
  readonly password: string;
  readonly name?: string;
}

interface AuthResult {
  readonly token: string;
  readonly user: User;
}

/** Where progress is stored remotely: a signed-in account or an anonymous sync key. */
export type SyncTarget = { readonly token: string } | { readonly key: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export const syncAvailable = import.meta.env.PROD ? BASE !== '' : true;

const call = async <T>(path: string, init: RequestInit = {}, token?: string): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
  } catch {
    throw new ApiError(0, 'Network unavailable');
  }
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    const fallback = response.status >= 500 ? 'Server unavailable. Try again later.' : `Request failed (${response.status}).`;
    throw new ApiError(response.status, body?.error ?? fallback);
  }
  return body as T;
};

const progressPath = (target: SyncTarget) =>
  'token' in target ? '/api/progress/me' : `/api/progress/${encodeURIComponent(target.key)}`;
const tokenOf = (target: SyncTarget) => ('token' in target ? target.token : undefined);

export const fetchProgress = (target: SyncTarget) =>
  call<RemoteProgress>(progressPath(target), {}, tokenOf(target));

export const pushProgress = (target: SyncTarget, payload: RemoteProgress) =>
  call<RemoteProgress>(progressPath(target), { method: 'PUT', body: JSON.stringify(payload) }, tokenOf(target));

export const signUp = (credentials: Credentials) =>
  call<AuthResult>('/api/auth/signup', { method: 'POST', body: JSON.stringify(credentials) });

export const logIn = (credentials: Credentials) =>
  call<AuthResult>('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) });

export const fetchMe = (token: string) => call<{ user: User }>('/api/auth/me', {}, token).then((r) => r.user);
