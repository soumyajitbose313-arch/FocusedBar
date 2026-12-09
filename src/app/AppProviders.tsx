// ─── AppProviders — Contexts for theme and preferences ───────────────────────

import React, { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ColorMode } from './appearanceContext';
import { PreferencesContext, ThemeContext } from './appearanceContext';
import { useAccountWorkspace } from '../features/account/accountWorkspace';
import { applyCustomAccent, applyThemeToDocument, DEFAULT_PREFERENCES as defaultPreferences, loadPreferences, savePreferences } from '../features/settings/preferenceStorage';
import type { Preferences } from '../types/shared';
import { normalizeThemeId } from '../features/settings/themePresets';
import { useReducedMotion } from '../hooks/useReducedMotion';

const THEMES = ['matcha', 'sunrise', 'nordic'] as const;
const COLOR_MODE_KEY = 'focusedbar-color-mode';

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const account = useAccountWorkspace();
  const [colorMode, setColorMode] = useState<ColorMode>(() =>
    document.documentElement.dataset.colorMode === 'dark' ? 'dark' : 'light');
  const requestedMode = useRef(colorMode);
  const modeTransition = useRef<ViewTransition | null>(null);
  const [guestPreferences, setGuestPreferences] = useState<Preferences>(() => {
    const loaded = loadPreferences();
    return { ...loaded, theme: normalizeThemeId(loaded.theme) };
  });

  const preferences = account ? account.snapshot?.preferences ?? defaultPreferences : guestPreferences;
  const reducedMotion = useReducedMotion(preferences.reducedMotion);

  // Apply theme to document element
  useLayoutEffect(() => {
    applyThemeToDocument(preferences.theme);
    applyCustomAccent(preferences.customAccent);
    document.documentElement.toggleAttribute('data-reduced-motion', preferences.reducedMotion);
  }, [preferences.customAccent, preferences.reducedMotion, preferences.theme]);

  useLayoutEffect(() => {
    document.documentElement.dataset.colorMode = colorMode;
  }, [colorMode]);

  const toggleColorMode = () => {
    const root = document.documentElement;
    const nextMode = requestedMode.current === 'dark' ? 'light' : 'dark';
    requestedMode.current = nextMode;

    function applyMode() {
      setColorMode(nextMode);
      try {
        localStorage.setItem(COLOR_MODE_KEY, nextMode);
      } catch {
        // Apply the choice for this visit when browser storage is unavailable.
      }
    }

    modeTransition.current?.skipTransition();
    delete root.dataset.colorModeCapture;

    if (reducedMotion || !document.startViewTransition || document.visibilityState !== 'visible') {
      modeTransition.current = null;
      applyMode();
      return;
    }

    const transition = document.startViewTransition(() => {
      if (modeTransition.current !== transition) return;
      // Capture the fully updated palette, including controls with their own transitions.
      root.dataset.colorModeCapture = '';
      flushSync(applyMode);
    });
    modeTransition.current = transition;

    function clearCapture() {
      if (modeTransition.current === transition) delete root.dataset.colorModeCapture;
    }
    function finishTransition() {
      if (modeTransition.current !== transition) return;
      clearCapture();
      modeTransition.current = null;
    }

    void transition.ready.then(clearCapture, clearCapture);
    void transition.finished.then(finishTransition, finishTransition);
  };

  // Update and persist preferences
  const updatePreferences = async (updates: Partial<Preferences>, expectedVersion?: number) => {
    if (account) return account.savePreferences(updates, expectedVersion);
    setGuestPreferences((prev) => {
      const next = { ...prev, ...updates };
      savePreferences(next);
      return next;
    });
    return true;
  };

  const resetPreferences = () => {
    void updatePreferences(defaultPreferences);
  };

  const setTheme = (theme: string) => {
    void updatePreferences({ theme: normalizeThemeId(theme) });
  };

  const cycleTheme = () => {
    const currentIndex = THEMES.indexOf(preferences.theme as typeof THEMES[number]);
    const nextIndex = (currentIndex + 1) % THEMES.length;
    setTheme(THEMES[nextIndex]);
  };

  return (
    <PreferencesContext.Provider
      value={{ preferences, updatePreferences, resetPreferences }}
    >
      <ThemeContext.Provider value={{ theme: preferences.theme, colorMode, toggleColorMode, setTheme, cycleTheme }}>
        {children}
      </ThemeContext.Provider>
    </PreferencesContext.Provider>
  );
};
