// ─── Reduced-motion preference hook ──────────────────────────────────────────
//
// Returns `true` when either the OS-level `prefers-reduced-motion: reduce`
// media query matches **or** the user has toggled the in-app preference.

import { useEffect, useState } from 'react';

const MEDIA_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Detect whether animations should be disabled.
 *
 * @param appPreference  The `reducedMotion` flag from the user's stored
 *                       Preferences object (passed in so this hook has no
 *                       direct dependency on a context that may not exist yet).
 * @returns `true` if either the OS *or* the app preference wants reduced motion.
 */
export function useReducedMotion(appPreference = false): boolean {
  const [osPrefers, setOsPrefers] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(MEDIA_QUERY).matches;
  });

  useEffect(() => {
    const mql = window.matchMedia(MEDIA_QUERY);

    const handler = (e: MediaQueryListEvent) => {
      setOsPrefers(e.matches);
    };

    // Modern browsers
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  return osPrefers || appPreference;
}
