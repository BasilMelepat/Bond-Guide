import { useCallback, useRef, type TouchEvent } from 'react';

const MIN_DISTANCE = 60;
const DIRECTION_RATIO = 1.6;
const MAX_DURATION_MS = 700;
const IGNORED = 'input, textarea, select, [role="listbox"]';

type Start = { x: number; y: number; at: number; ignored: boolean };

const scrollsHorizontally = (el: Element | null): boolean => {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth && getComputedStyle(node).overflowX !== 'visible') return true;
  }
  return false;
};

/** Horizontal swipe detector. Calls onSwipe(1) for a swipe left (next) and onSwipe(-1) for a swipe right (previous). */
export const useSwipe = (onSwipe: (direction: 1 | -1) => void) => {
  const start = useRef<Start | null>(null);

  const onTouchStart = useCallback((event: TouchEvent) => {
    if (event.touches.length !== 1) {
      start.current = null;
      return;
    }
    const touch = event.touches[0];
    const target = event.target as Element;
    start.current = {
      x: touch.clientX,
      y: touch.clientY,
      at: Date.now(),
      ignored: target.closest(IGNORED) !== null || scrollsHorizontally(target),
    };
  }, []);

  const onTouchEnd = useCallback(
    (event: TouchEvent) => {
      const origin = start.current;
      start.current = null;
      if (!origin || origin.ignored || Date.now() - origin.at > MAX_DURATION_MS) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * DIRECTION_RATIO) return;
      onSwipe(dx < 0 ? 1 : -1);
    },
    [onSwipe],
  );

  return { onTouchStart, onTouchEnd };
};
