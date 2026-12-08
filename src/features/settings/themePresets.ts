/* ==========================================================================
   FocusedBar — Stitch Theme Presets
   ========================================================================== */

export interface ThemePreset {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  colors: {
    roomBg: string;
    primary: string;
    deep: string;
    glow: string;
  };
  dots: [string, string, string];
  darkDots: [string, string, string];
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'matcha',
    name: '1. Matcha Mist',
    subtitle: 'Lavender Calm · Lilac & Indigo',
    description: 'Soft lavender lighting and an amethyst focus ring.',
    colors: {
      roomBg: '#F2ECF7',
      primary: '#8661C1',
      deep: '#2E294E',
      glow: 'rgba(134, 97, 193, 0.28)',
    },
    dots: ['#F2ECF7', '#8661C1', '#2E294E'],
    darkDots: ['#1A1524', '#C5A6F4', '#F7EEFB'],
  },
  {
    id: 'sunrise',
    name: '2. Sunrise Dew',
    subtitle: 'Warm Daylight · Apricot & Terracotta',
    description: 'Golden morning warmth, amber focus ring, and terracotta accents.',
    colors: {
      roomBg: '#FFF2EA',
      primary: '#FB923C',
      deep: '#9A3412',
      glow: 'rgba(251, 146, 60, 0.32)',
    },
    dots: ['#FFF2EA', '#FB923C', '#9A3412'],
    darkDots: ['#251917', '#FFC59E', '#FFF3E8'],
  },
  {
    id: 'nordic',
    name: '3. Nordic Ice',
    subtitle: 'Clean Tech Flow · Glacial Blue & Slate',
    description: 'Frosted glass, glacial blue clarity, and crisp cerulean highlights.',
    colors: {
      roomBg: '#EAF3FB',
      primary: '#0284C7',
      deep: '#1E40AF',
      glow: 'rgba(56, 189, 248, 0.35)',
    },
    dots: ['#EAF3FB', '#38BDF8', '#1E40AF'],
    darkDots: ['#141E2B', '#9CD0FB', '#EDF7FF'],
  },
] as const;

export const DEFAULT_THEME = 'matcha';

export function normalizeThemeId(theme: string): string {
  switch (theme) {
    case 'matcha-mist': return 'matcha';
    case 'sunrise-dew': return 'sunrise';
    case 'nordic-ice': return 'nordic';
    default: return theme;
  }
}

export const ACCENT_SWATCHES: readonly string[] = [
  '#2E294E', // Deep Indigo
  '#EFBCD5', // Blush Pink
  '#BE97C6', // Soft Lavender
  '#8661C1', // Amethyst
  '#4B5267', // Slate
  '#7DCFB6', // Seafoam
  '#33CA7F', // Emerald
  '#BFACC8', // Lilac Haze
  '#4F1271', // Royal Purple
  '#00798C', // Teal
  '#7FB069', // Fern Green
] as const;
