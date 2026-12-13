import { useCallback, useEffect, useState } from 'react';
import { ApiError, fetchMe, logIn, signUp, syncAvailable, type Credentials, type User } from './api';

export type AuthMode = 'signin' | 'signup';

const TOKEN_KEY = 'fl-token-v1';
const USER_KEY = 'fl-user-v1';
const SKIPPED_KEY = 'fl-auth-skipped-v1';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage unavailable: session-only */
  }
};

const readUser = (): User | null => {
  try {
    const parsed = JSON.parse(read(USER_KEY) ?? 'null') as User | null;
    return parsed && typeof parsed.email === 'string' ? parsed : null;
  } catch {
    return null;
  }
};

export const useAuth = () => {
  const [token, setToken] = useState<string | null>(() => read(TOKEN_KEY));
  const [user, setUser] = useState<User | null>(readUser);
  const [gateOpen, setGateOpen] = useState(() => syncAvailable && !read(TOKEN_KEY) && read(SKIPPED_KEY) !== '1');

  const clear = useCallback(() => {
    write(TOKEN_KEY, null);
    write(USER_KEY, null);
    setToken(null);
    setUser(null);
  }, []);

  // Validate a stored session once; an expired or revoked token signs the user out.
  useEffect(() => {
    if (!token || !syncAvailable) return;
    let cancelled = false;
    fetchMe(token)
      .then((fresh) => {
        if (cancelled) return;
        write(USER_KEY, JSON.stringify(fresh));
        setUser(fresh);
      })
      .catch((error: unknown) => {
        if (!cancelled && error instanceof ApiError && error.status === 401) clear();
      });
    return () => {
      cancelled = true;
    };
    // Runs once per stored token.
  }, [token, clear]);

  /** Resolves to an error message, or null on success. */
  const submit = useCallback(async (mode: AuthMode, credentials: Credentials): Promise<string | null> => {
    try {
      const result = await (mode === 'signup' ? signUp(credentials) : logIn(credentials));
      write(TOKEN_KEY, result.token);
      write(USER_KEY, JSON.stringify(result.user));
      write(SKIPPED_KEY, null);
      setToken(result.token);
      setUser(result.user);
      setGateOpen(false);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Something went wrong.';
    }
  }, []);

  const skip = useCallback(() => {
    write(SKIPPED_KEY, '1');
    setGateOpen(false);
  }, []);

  const openGate = useCallback(() => setGateOpen(true), []);

  return { token, user, gateOpen, submit, skip, openGate, signOut: clear };
};
