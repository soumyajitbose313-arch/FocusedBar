/* ==========================================================================
   FocusedBar — Preference Storage
   Typed localStorage adapter for user preferences
   ========================================================================== */

import { DEFAULT_THEME } from './themePresets';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** All user-configurable preferences persisted to localStorage. */
export interface UserPreferences {
  /** Active theme id (matches ThemePreset['id']). */
  theme: string;

  /** Focus phase duration in minutes. */
  focusDuration: number;

  /** Short break duration in minutes. */
  shortBreakDuration: number;

  /** Long break duration in minutes. */
  longBreakDuration: number;

  /** Number of focus cycles before a long break. */
  cyclesBeforeLongBreak: number;

  /** Automatically start the next phase when the current one ends. */
  autoStartNextPhase: boolean;

  /** Show breathing guidance overlay during focus phases. */
  breathingGuidance: boolean;

  /** Keep ambient sound playing continuously across phases. */
  continuousAmbience: boolean;

  /** Respect prefers-reduced-motion or force reduced motion. */
  reducedMotion: boolean;

  /** Optional custom accent hex color (overrides theme primary). */
  customAccent: string | null;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'focusedbar-preferences' as const;

/** Sensible defaults matching a standard Pomodoro configuration. */
export const DEFAULT_PREFERENCES: Readonly<UserPreferences> = {
  theme: DEFAULT_THEME,
  focusDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  cyclesBeforeLongBreak: 4,
  autoStartNextPhase: false,
  breathingGuidance: true,
  continuousAmbience: false,
  reducedMotion: false,
  customAccent: null,
} as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Type-guard that validates a raw parsed object against the
 * UserPreferences shape. Returns true only when every expected key
 * exists with the correct type.
 */
function isValidPreferences(value: unknown): value is UserPreferences {
  if (typeof value !== 'object' || value === null) return false;

  const obj = value as Record<string, unknown>;

  return (
    typeof obj.theme === 'string' &&
    typeof obj.focusDuration === 'number' &&
    typeof obj.shortBreakDuration === 'number' &&
    typeof obj.longBreakDuration === 'number' &&
    typeof obj.cyclesBeforeLongBreak === 'number' &&
    typeof obj.autoStartNextPhase === 'boolean' &&
    typeof obj.breathingGuidance === 'boolean' &&
    typeof obj.continuousAmbience === 'boolean' &&
    typeof obj.reducedMotion === 'boolean' &&
    (obj.customAccent === null || typeof obj.customAccent === 'string')
  );
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Load saved preferences from localStorage.
 * Missing or corrupt data falls back to defaults gracefully — individual
 * known keys are merged over defaults so new preference fields added in
 * future versions don't break existing users.
 */
export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };

    const parsed: unknown = JSON.parse(raw);

    if (isValidPreferences(parsed)) {
      return parsed;
    }

    // Partial recovery: merge any valid keys over defaults
    if (typeof parsed === 'object' && parsed !== null) {
      const partial = parsed as Record<string, unknown>;
      const merged = { ...DEFAULT_PREFERENCES };

      for (const key of Object.keys(DEFAULT_PREFERENCES) as (keyof UserPreferences)[]) {
        const val = partial[key];
        if (val !== undefined && typeof val === typeof DEFAULT_PREFERENCES[key]) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (merged as any)[key] = val;
        }
      }

      // Special handling for nullable customAccent
      if (partial.customAccent === null || typeof partial.customAccent === 'string') {
        merged.customAccent = partial.customAccent as string | null;
      }

      return merged;
    }

    return { ...DEFAULT_PREFERENCES };
  } catch {
    // localStorage unavailable or JSON corrupt
    return { ...DEFAULT_PREFERENCES };
  }
}

/**
 * Persist the full preferences object to localStorage.
 * Silently fails if storage is unavailable (e.g. private browsing quota).
 */
export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or unavailable — fail silently
    console.warn('[FocusedBar] Could not save preferences to localStorage.');
  }
}

/**
 * Reset all preferences to factory defaults and persist them.
 * Returns the default preferences for convenience.
 */
export function resetPreferences(): UserPreferences {
  const defaults = { ...DEFAULT_PREFERENCES };
  savePreferences(defaults);
  return defaults;
}

/**
 * Update a single preference key and persist the result.
 * Returns the updated full preferences object.
 */
export function updatePreference<K extends keyof UserPreferences>(
  key: K,
  value: UserPreferences[K],
): UserPreferences {
  const current = loadPreferences();
  const updated: UserPreferences = { ...current, [key]: value };
  savePreferences(updated);
  return updated;
}

/**
 * Apply the given theme id to the document root element so CSS
 * custom properties resolve to the correct palette.
 */
export function applyThemeToDocument(themeId: string): void {
  document.documentElement.setAttribute('data-theme', themeId);
}

/**
 * Apply a custom accent color as a CSS variable override on :root.
 * Pass `null` to remove the override and revert to the theme default.
 */
export function applyCustomAccent(hex: string | null): void {
  const style = document.documentElement.style;
  const accent = typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex) ? hex : null;
  if (!accent) {
    style.removeProperty('--custom-accent');
    style.removeProperty('--custom-accent-ink');
    return;
  }

  const [red, green, blue] = [1, 3, 5].map((offset) => {
    const value = parseInt(accent.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  style.setProperty('--custom-accent', accent);
  style.setProperty('--custom-accent-ink', luminance > 0.179 ? '#000' : '#fff');
}
