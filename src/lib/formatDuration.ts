// ─── Duration formatting utilities ────────────────────────────────────────────

/**
 * Pad a number to two digits with a leading zero.
 */
function pad(n: number): string {
  return n.toString().padStart(2, '0');
}

/**
 * Format seconds into `mm:ss` (values < 1 hour) or `h:mm:ss`.
 *
 * Negative values are clamped to `00:00`.
 *
 * @example
 * formatTime(1500) // "25:00"
 * formatTime(3661) // "1:01:01"
 */
export function formatTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));

  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/** Alias for backwards compatibility */
export const formatDuration = formatTime;

/**
 * Format seconds into a compact, human-readable string.
 *
 * @example
 * formatHumanDuration(1500) // "25 min"
 * formatHumanDuration(5400) // "1h 30m"
 * formatHumanDuration(45)   // "45s"
 * formatHumanDuration(3600) // "1h"
 */
export function formatHumanDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));

  if (clamped === 0) return '0s';

  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  // Less than a minute — show seconds only
  if (hours === 0 && minutes === 0) {
    return `${seconds}s`;
  }

  // Less than an hour — show minutes (and optional seconds)
  if (hours === 0) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes} min`;
  }

  // An hour or more — show hours + optional minutes
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}
