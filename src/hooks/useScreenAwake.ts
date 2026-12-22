import { useEffect, useState } from 'react';
// Coordinate all cards: releasing one card must not release another card's lock.
let owners = 0;
let lock: WakeLockSentinel | null = null;
let acquiring = false;
const listeners = new Set<(active: boolean) => void>();
const notify = () => listeners.forEach(fn => fn(Boolean(lock && !lock.released)));
async function acquire() {
  if (!owners || document.visibilityState !== 'visible' || !('wakeLock' in navigator) || lock || acquiring) return;
  acquiring = true;
  try {
    const next = await navigator.wakeLock.request('screen');
    if (!owners || document.visibilityState !== 'visible') { await next.release(); return; }
    lock = next; next.addEventListener('release', () => { if (lock === next) lock = null; notify(); }); notify();
  } catch { notify(); } finally { acquiring = false; }
}
export function useScreenAwake(enabled: boolean) {
  const [active, setActive] = useState(false);
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  useEffect(() => {
    if (!enabled) { setActive(false); return; }
    owners++; listeners.add(setActive); notify(); void acquire();
    const visible = () => { if (document.visibilityState === 'visible') void acquire(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      document.removeEventListener('visibilitychange', visible); listeners.delete(setActive); owners--;
      if (!owners && lock) { const old = lock; lock = null; void old.release(); notify(); }
    };
  }, [enabled]);
  return { active, supported };
}
