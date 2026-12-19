'use client';

import { useEffect, useRef } from 'react';

/**
 * Runs a silent background refresh on an interval while the tab is visible,
 * and immediately refreshes when the user returns to the tab.
 */
export function useAutoRefresh(
  callback: () => void,
  intervalMs = 10000,
  enabled = true,
  allowBackground = false
) {
  const savedCallback = useRef(callback);
  const lastRunAtRef = useRef(0);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;

    const runIfReady = (minGapMs = 2500) => {
      const now = Date.now();
      if (now - lastRunAtRef.current < minGapMs) return;
      lastRunAtRef.current = now;
      savedCallback.current();
    };

    const tick = () => {
      if (allowBackground || typeof document === 'undefined' || document.visibilityState === 'visible') {
        runIfReady(Math.min(2500, Math.floor(intervalMs / 2)));
      }
    };

    const timer = setInterval(tick, intervalMs);

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        runIfReady(2500);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [intervalMs, enabled, allowBackground]);
}
