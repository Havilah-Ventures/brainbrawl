'use client';

import { useEffect } from 'react';

/**
 * Keeps the screen on while `active`, where the browser supports it (design guide §12). The
 * browser drops the lock when the page is hidden, so it is asked for again on return.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let disposed = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (sentinel) => {
          if (disposed) void sentinel.release();
          else lock = sentinel;
        },
        () => undefined, // refused (battery saver, permissions): the game works without it
      );
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, [active]);
}
