import { useEffect, useState, type CSSProperties } from 'react';

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/%';
const TICK_MS = 45;
const LOCK_STEP_MS = 55;
const FIRST_LOCK_MS = 180;
const SPLASH_WAIT_MS = 1700;

const randomGlyph = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];

/** Decode effect: characters flicker through random glyphs, then lock in left to right. */
export const ScrambleTitle = ({ text }: { text: string }) => {
  const [locked, setLocked] = useState(0);
  const [noise, setNoise] = useState<string[]>([]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setLocked(text.length);
      return;
    }
    setLocked(0);
    setNoise([...text].map(randomGlyph));
    let ticker = 0;
    const begin = window.setTimeout(
      () => {
        const startedAt = performance.now();
        ticker = window.setInterval(() => {
          const elapsed = performance.now() - startedAt;
          const count = Math.min(text.length, Math.max(0, Math.floor((elapsed - FIRST_LOCK_MS) / LOCK_STEP_MS) + 1));
          setLocked(count);
          setNoise([...text].map(randomGlyph));
          if (count >= text.length) window.clearInterval(ticker);
        }, TICK_MS);
      },
      document.documentElement.classList.contains('entered') ? 0 : SPLASH_WAIT_MS,
    );
    return () => {
      window.clearTimeout(begin);
      window.clearInterval(ticker);
    };
  }, [text]);

  return (
    <h1 className="title" aria-label={text} style={{ '--n': text.length } as CSSProperties}>
      {[...text].map((char, index) => {
        const done = index < locked;
        const shown = done || char === ' ' ? char : (noise[index] ?? randomGlyph());
        return (
          <span key={index} aria-hidden="true" className={done ? undefined : 'scr'}>
            {shown === ' ' ? ' ' : shown}
          </span>
        );
      })}
    </h1>
  );
};
