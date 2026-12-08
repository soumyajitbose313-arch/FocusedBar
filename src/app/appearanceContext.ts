import { createContext, useContext } from 'react';
import type { Preferences } from '../types/shared';

export type ColorMode = 'light' | 'dark';

export const ThemeContext = createContext<{
  theme: string;
  colorMode: ColorMode;
  toggleColorMode: () => void;
  setTheme: (theme: string) => void;
  cycleTheme: () => void;
} | undefined>(undefined);

export const PreferencesContext = createContext<{
  preferences: Preferences;
  updatePreferences: (updates: Partial<Preferences>, expectedVersion?: number) => Promise<boolean>;
  resetPreferences: () => void;
} | undefined>(undefined);

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within AppProviders');
  return context;
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used within AppProviders');
  return context;
}
