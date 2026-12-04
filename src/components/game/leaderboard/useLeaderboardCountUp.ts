import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './leaderboardUtils';

interface CountUpOptions {
  readonly delay?: number;
  readonly duration?: number;
}

export function useLeaderboardCountUp(
  target: number,
  { delay = 0, duration = 1200 }: CountUpOptions = {},
): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (
      prefersReducedMotion()
      || typeof window.requestAnimationFrame !== 'function'
      || typeof window.cancelAnimationFrame !== 'function'
    ) {
      setValue(target);
      return undefined;
    }

    let frame = 0;
    const start = window.performance.now() + delay;
    const tick = (now: number) => {
      const progress = Math.min(Math.max((now - start) / duration, 0), 1);
      setValue(Math.round(target * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    };

    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [delay, duration, target]);

  return value;
}
