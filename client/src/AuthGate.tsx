import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AuthMode } from './auth';

const MIN_PASSWORD = 8;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (mode: AuthMode, email: string, password: string): string | null => {
  if (!EMAIL.test(email.trim())) return 'Enter a valid email address.';
  if (!password) return 'Enter your password.';
  if (mode === 'signup' && password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`;
  return null;
};

export const AuthGate = ({
  onSubmit,
  onSkip,
}: {
  onSubmit: (mode: AuthMode, credentials: { email: string; password: string; name?: string }) => Promise<string | null>;
  onSkip: () => void;
}) => {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    emailRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onSkip();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = validate(mode, email, password);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const failure = await onSubmit(mode, {
      email: email.trim(),
      password,
      ...(mode === 'signup' && name.trim() ? { name: name.trim() } : {}),
    });
    setBusy(false);
    if (failure) setError(failure);
  };

  return (
    <div className="gate" role="dialog" aria-modal="true" aria-labelledby="gate-title">
      <div className="gate-card">
        <p className="eyebrow">Bond Ledger</p>
        <h2 id="gate-title">{mode === 'signup' ? 'Create account' : 'Sign in'}</h2>
        <p className="gate-sub">One account syncs your progress across devices.</p>
        <div className="auth-tabs" role="tablist">
          {(['signin', 'signup'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError(null);
              }}
            >
              {m === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>
        <form className="auth" onSubmit={submit} noValidate>
          {mode === 'signup' && (
            <label>
              <span>
                Name <small>(optional)</small>
              </span>
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" maxLength={40} />
            </label>
          )}
          <label>
            Email
            <input
              ref={emailRef}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="unlock" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
          </button>
        </form>
        <button type="button" className="skip" onClick={onSkip}>
          Skip for now
        </button>
      </div>
    </div>
  );
};
