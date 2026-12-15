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

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return;

    const tick = () => {
      if (allowBackground || typeof document === 'undefined' || document.visibilityState === 'visible') {
        savedCallback.current();
      }
    };

    const timer = setInterval(tick, intervalMs);

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        savedCallback.current();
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
