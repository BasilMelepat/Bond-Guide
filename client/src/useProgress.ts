import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, fetchProgress, pushProgress, syncAvailable, type SyncTarget } from './api';

export type SyncStatus = 'local' | 'loading' | 'synced' | 'saving' | 'error';

interface Stored {
  readonly checked: string[];
  readonly updatedAt: number;
}

const STORE = 'fl-progress-v1';
const KEY = 'fl-sync-key-v1';
const SAVE_DELAY_MS = 800;

const safeStorage = {
  get: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string): void => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage unavailable: in-memory only */
    }
  },
};

const readStored = (): Stored => {
  try {
    const parsed = JSON.parse(safeStorage.get(STORE) ?? 'null') as Stored | null;
    if (parsed && Array.isArray(parsed.checked) && typeof parsed.updatedAt === 'number') return parsed;
  } catch {
    /* corrupted: fall through */
  }
  return { checked: [], updatedAt: 0 };
};

const readSyncKey = (): string => {
  const existing = safeStorage.get(KEY);
  if (existing) return existing;
  const created = crypto.randomUUID();
  safeStorage.set(KEY, created);
  return created;
};

/** `token` switches syncing from the anonymous sync key to the signed-in account; `onUnauthorized` fires on an expired token. */
export const useProgress = (token: string | null = null, onUnauthorized?: () => void) => {
  const [syncKey, setSyncKeyState] = useState(readSyncKey);
  const target = useMemo<SyncTarget>(() => (token ? { token } : { key: syncKey }), [token, syncKey]);
  const unauthorized = useRef(onUnauthorized);
  unauthorized.current = onUnauthorized;
  const [state, setState] = useState<Stored>(readStored);
  const [status, setStatus] = useState<SyncStatus>(syncAvailable ? 'loading' : 'local');
  const latest = useRef(state);
  latest.current = state;
  const timer = useRef<number>(undefined);

  const persist = useCallback((next: Stored) => {
    latest.current = next;
    setState(next);
    safeStorage.set(STORE, JSON.stringify(next));
  }, []);

  const push = useCallback(
    async (to: SyncTarget) => {
      setStatus('saving');
      try {
        const remote = await pushProgress(to, latest.current);
        if (remote.updatedAt > latest.current.updatedAt) persist(remote);
        setStatus('synced');
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) unauthorized.current?.();
        setStatus('error');
      }
    },
    [persist],
  );

  // Initial pull + conflict resolution (last write wins by updatedAt).
  useEffect(() => {
    if (!syncAvailable) return;
    let cancelled = false;
    setStatus('loading');
    fetchProgress(target)
      .then((remote) => {
        if (cancelled) return;
        if (remote.updatedAt > latest.current.updatedAt) {
          persist(remote);
          setStatus('synced');
        } else if (latest.current.updatedAt > remote.updatedAt) {
          void push(target);
        } else {
          setStatus('synced');
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) unauthorized.current?.();
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [target, persist, push]);

  const checked = useMemo(() => new Set(state.checked), [state.checked]);

  const setMany = useCallback(
    (ids: readonly string[], value: boolean) => {
      const next = new Set(latest.current.checked);
      ids.forEach((id) => (value ? next.add(id) : next.delete(id)));
      persist({ checked: [...next], updatedAt: Date.now() });
      if (!syncAvailable) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void push(target), SAVE_DELAY_MS);
    },
    [persist, push, target],
  );

  /** Replaces the whole progress set (restore / reset) and schedules a sync. */
  const replaceAll = useCallback(
    (ids: readonly string[]) => {
      persist({ checked: [...new Set(ids)], updatedAt: Date.now() });
      if (!syncAvailable) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void push(target), SAVE_DELAY_MS);
    },
    [persist, push, target],
  );

  const toggle = useCallback((id: string) => setMany([id], !latest.current.checked.includes(id)), [setMany]);

  const adoptSyncKey = useCallback((key: string) => {
    safeStorage.set(KEY, key);
    setSyncKeyState(key);
  }, []);

  return { checked, toggle, setMany, replaceAll, status, syncKey, adoptSyncKey };
};
