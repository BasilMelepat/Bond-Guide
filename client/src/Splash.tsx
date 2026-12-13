import { useEffect, useState } from 'react';

const SHOW_MS = 1500;
const FADE_MS = 400;

type Phase = 'visible' | 'leaving' | 'gone';

export const Splash = () => {
  const [phase, setPhase] = useState<Phase>('visible');

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const leave = window.setTimeout(() => setPhase('leaving'), reduced ? 600 : SHOW_MS);
    const done = window.setTimeout(() => setPhase('gone'), (reduced ? 600 : SHOW_MS) + FADE_MS);
    return () => {
      window.clearTimeout(leave);
      window.clearTimeout(done);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'visible') document.documentElement.classList.add('entered');
  }, [phase]);

  if (phase === 'gone') return null;

  return (
    <div
      className={`splash${phase === 'leaving' ? ' leaving' : ''}`}
      role="status"
      aria-label="Loading Bond Ledger"
      onClick={() => setPhase('gone')}
    >
      <div className="splash-mark">
        <svg viewBox="0 0 512 512" width="96" height="96" fill="none" stroke="currentColor" strokeWidth="14" aria-hidden="true">
          <circle cx="256" cy="256" r="150" />
          <circle cx="256" cy="256" r="26" fill="currentColor" stroke="none" />
          <path d="M256 106v70M256 336v70M106 256h70M336 256h70" />
        </svg>
        <p className="eyebrow">007 First Light</p>
        <h2>Bond Ledger</h2>
      </div>
      <p className="splash-version">
        v{__APP_VERSION__} · build {__APP_BUILD__}
      </p>
    </div>
  );
};
