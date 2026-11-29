import { themeForPeriod, type GreetPeriod, type HomeTheme, type HomeThemeMode } from '../agent/home.mjs';

export type { HomeTheme, HomeThemeMode };

/** Afternoon light preset. Used when `/v1/home` omits or sends an unusable `theme`. */
export const AFTERNOON_HOME_THEME: HomeTheme = themeForPeriod('afternoon');

const PERIODS = new Set<GreetPeriod>(['morning', 'afternoon', 'evening', 'late']);
const MODES = new Set<HomeThemeMode>(['light', 'dim', 'dark']);
const COLOR_KEYS = ['background', 'surface', 'text', 'muted', 'accent'] as const;

export function isHomeTheme(raw: unknown): raw is HomeTheme {
  if (!raw || typeof raw !== 'object') return false;
  const row = raw as Record<string, unknown>;
  if (!PERIODS.has(row.period as GreetPeriod) || !MODES.has(row.mode as HomeThemeMode)) return false;
  return COLOR_KEYS.every((key) => typeof row[key] === 'string' && (row[key] as string).length > 0);
}

/**
 * Keep a complete server theme. Anything empty, partial, or mistyped becomes
 * the afternoon light preset. Does not read the clock.
 */
export function coerceHomeTheme(raw: unknown): HomeTheme {
  if (!isHomeTheme(raw)) return { ...AFTERNOON_HOME_THEME };
  return {
    period: raw.period,
    mode: raw.mode,
    background: raw.background,
    surface: raw.surface,
    text: raw.text,
    muted: raw.muted,
    accent: raw.accent,
  };
}

/** Label/icon ink drawn on top of `theme.accent`. */
export function inkOnAccent(theme: HomeTheme): string {
  return theme.mode === 'light' ? '#FFFFFF' : '#1C1C1E';
}

export function themeHairline(theme: HomeTheme): string {
  return theme.mode === 'light' ? 'rgba(60, 60, 67, 0.09)' : 'rgba(255, 255, 255, 0.14)';
}

/** Translucent Apple-glass card fill adaptive to light / dim / dark modes. */
export function themeGlassFill(theme: HomeTheme): string {
  if (theme.mode === 'light') return 'rgba(255, 255, 255, 0.78)';
  if (theme.mode === 'dim') return 'rgba(44, 46, 56, 0.72)';
  return 'rgba(24, 26, 34, 0.78)';
}

export function themeSubtleFill(theme: HomeTheme): string {
  if (theme.mode === 'light') return 'rgba(118, 118, 128, 0.10)';
  return 'rgba(255, 255, 255, 0.12)';
}
