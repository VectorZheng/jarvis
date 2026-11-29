/**
 * Unified Apple HIG Theme System (iOS 18 Pro Dark & Light)
 * Defaults to sleek Obsidian Black ('dark') to match the Start screen, while supporting
 * live OS appearance following ('system') and 'light' mode across every tab and modal.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

export type AppearancePreference = 'dark' | 'system' | 'light';

const APPEARANCE_KEY = 'jarvis_appearance_mode_v1';

/** Casual handwritten / sketch font for greetings & titles (Patrick Hand + macOS Hannotate SC / HanziPen SC) */
export const FONT_SERIF = Platform.select({
  web: '"Patrick Hand", "Hannotate SC", "HanziPen SC", "ZCOOL KuaiLe", "Kaiti SC", cursive, sans-serif',
  ios: 'MarkerFelt-Thin',
  default: 'serif',
});

/** Relaxed everyday handwritten-feel body font (Patrick Hand + Hannotate SC / Yuanti SC) */
export const FONT_BODY = Platform.select({
  web: '"Patrick Hand", "Hannotate SC", "HanziPen SC", "Yuanti SC", "PingFang SC", cursive, sans-serif',
  default: undefined,
});

export type ThemeColors = {
  isDark: boolean;
  outerShell: string;
  canvas: string;
  bg: string;
  surface: string;
  surfaceSoft: string;
  navBg: string;
  ctaBg: string;
  hairline: string;
  text: string;
  text2: string;
  text3: string;
  accent: string;
  onAccent: string;
  chipBg: string;
  chipActiveBg: string;
  chipActiveText: string;
  segmentTrack: string;
  segmentThumb: string;
  blue: string;
  indigo: string;
  teal: string;
  green: string;
  orange: string;
  coral: string;
  pink: string;
  danger: string;
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  outerShell: '#141312',
  canvas: '#1A1918',
  bg: '#23221F',
  surface: '#2C2A26',
  surfaceSoft: '#272521',
  navBg: 'rgba(26, 25, 24, 0.90)',
  ctaBg: 'rgba(26, 25, 24, 0.92)',
  hairline: 'rgba(243, 239, 232, 0.09)',
  text: '#F3EFE8',
  text2: '#ABA59B',
  text3: '#7C776E',
  accent: '#D97757',
  onAccent: '#FFFFFF',
  chipBg: '#2C2A26',
  chipActiveBg: '#D97757',
  chipActiveText: '#FFFFFF',
  segmentTrack: '#23221F',
  segmentThumb: '#34322D',
  blue: '#C98B63',
  indigo: '#D97757',
  teal: '#7BA3B8',
  green: '#6FA37A',
  orange: '#DF9B52',
  coral: '#D97757',
  pink: '#D97A82',
  danger: '#DC6B5A',
};

export const LIGHT_COLORS: ThemeColors = {
  isDark: false,
  outerShell: '#EFECE6',
  canvas: '#FAF8F4',
  bg: '#FFFFFF',
  surface: '#F2EEE6',
  surfaceSoft: '#F6F3EC',
  navBg: 'rgba(250, 248, 244, 0.90)',
  ctaBg: 'rgba(250, 248, 244, 0.92)',
  hairline: 'rgba(62, 54, 46, 0.10)',
  text: '#26231F',
  text2: '#6B655D',
  text3: '#968F86',
  accent: '#C96442',
  onAccent: '#FFFFFF',
  chipBg: '#FFFFFF',
  chipActiveBg: '#C96442',
  chipActiveText: '#FFFFFF',
  segmentTrack: '#EFEAE1',
  segmentThumb: '#FFFFFF',
  blue: '#B85D3B',
  indigo: '#C96442',
  teal: '#4E829C',
  green: '#4E865B',
  orange: '#C7823B',
  coral: '#C96442',
  pink: '#C4646E',
  danger: '#C95447',
};

/** Static default export (warm charcoal) kept for legacy callers (`TalkScreen`, etc.). */
export const colors = DARK_COLORS;

export const ROLE_PALETTE_LIGHT: Record<string, { fg: string; bg: string }> = {
  fitness: { fg: '#C96442', bg: 'rgba(201, 100, 66, 0.12)' },
  diet: { fg: '#4E865B', bg: 'rgba(78, 134, 91, 0.12)' },
  recovery: { fg: '#7A6B9E', bg: 'rgba(122, 107, 158, 0.12)' },
  ledger: { fg: '#C7823B', bg: 'rgba(199, 130, 59, 0.13)' },
  hydration: { fg: '#4E829C', bg: 'rgba(78, 130, 156, 0.12)' },
  schedule: { fg: '#B85D3B', bg: 'rgba(184, 93, 59, 0.12)' },
  focus: { fg: '#8E6B88', bg: 'rgba(142, 107, 136, 0.12)' },
};

export const ROLE_PALETTE_DARK: Record<string, { fg: string; bg: string }> = {
  fitness: { fg: '#E28B6B', bg: 'rgba(217, 119, 87, 0.18)' },
  diet: { fg: '#7DB589', bg: 'rgba(111, 163, 122, 0.18)' },
  recovery: { fg: '#B0A0D4', bg: 'rgba(176, 160, 212, 0.18)' },
  ledger: { fg: '#E5AE6A', bg: 'rgba(223, 155, 82, 0.18)' },
  hydration: { fg: '#86B4CA', bg: 'rgba(123, 163, 184, 0.18)' },
  schedule: { fg: '#D97757', bg: 'rgba(217, 119, 87, 0.18)' },
  focus: { fg: '#C49BB8', bg: 'rgba(196, 155, 184, 0.18)' },
};

export function rolePalette(id: string, muted?: boolean, isDark = true): { fg: string; bg: string } {
  if (muted) {
    return isDark
      ? { fg: '#6E6E73', bg: 'rgba(142, 142, 147, 0.14)' }
      : { fg: '#8E8E93', bg: 'rgba(142, 142, 147, 0.12)' };
  }
  const map = isDark ? ROLE_PALETTE_DARK : ROLE_PALETTE_LIGHT;
  return map[id] ?? (isDark ? { fg: '#0A84FF', bg: 'rgba(10, 132, 255, 0.20)' } : { fg: '#007AFF', bg: 'rgba(0, 122, 255, 0.11)' });
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 22, xxl: 32 } as const;
export const radius = { sm: 10, ctl: 14, card: 20, sheet: 28, pill: 999 } as const;

export function cardShadowFor(isDark: boolean) {
  return isDark
    ? { boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)' }
    : { boxShadow: '0 2px 14px rgba(15, 23, 42, 0.045), 0 1px 2px rgba(15, 23, 42, 0.025)' };
}

export const cardShadow = cardShadowFor(true);

export function typographyFor(c: ThemeColors) {
  return {
    largeTitle: { fontFamily: FONT_SERIF, fontSize: 30, fontWeight: '600' as const, letterSpacing: -0.3, lineHeight: 38, color: c.text },
    headline: { fontFamily: FONT_SERIF, fontSize: 19, fontWeight: '600' as const, letterSpacing: -0.1, lineHeight: 27, color: c.text },
    number: { fontSize: 30, fontWeight: '600' as const, letterSpacing: -0.5, fontVariant: ['tabular-nums' as const], color: c.text },
    body: { fontFamily: FONT_BODY, fontSize: 15, fontWeight: '400' as const, lineHeight: 23, color: c.text },
    subhead: { fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: '500' as const, lineHeight: 19, color: c.text },
    caption: { fontFamily: FONT_BODY, fontSize: 12, fontWeight: '400' as const, lineHeight: 18, color: c.text3 },
  };
}

export const type = typographyFor(DARK_COLORS);

type AppThemeContextValue = {
  preference: AppearancePreference;
  setPreference: (next: AppearancePreference) => void;
  isDark: boolean;
  colors: ThemeColors;
  type: ReturnType<typeof typographyFor>;
};

const AppThemeContext = createContext<AppThemeContextValue>({
  preference: 'dark',
  setPreference: () => {},
  isDark: true,
  colors: DARK_COLORS,
  type: typographyFor(DARK_COLORS),
});

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<AppearancePreference>('dark');

  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(APPEARANCE_KEY).then((saved) => {
      if (!mounted) return;
      if (saved === 'dark' || saved === 'system' || saved === 'light') {
        setPreferenceState(saved);
      }
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const setPreference = useCallback((next: AppearancePreference) => {
    setPreferenceState(next);
    void AsyncStorage.setItem(APPEARANCE_KEY, next).catch(() => {});
  }, []);

  const isDark = preference === 'dark' ? true : preference === 'light' ? false : systemScheme !== 'light';
  const activeColors = isDark ? DARK_COLORS : LIGHT_COLORS;
  const activeType = useMemo(() => typographyFor(activeColors), [activeColors]);

  const value = useMemo<AppThemeContextValue>(() => ({
    preference,
    setPreference,
    isDark,
    colors: activeColors,
    type: activeType,
  }), [preference, setPreference, isDark, activeColors, activeType]);

  return React.createElement(AppThemeContext.Provider, { value }, children);
}

export function useAppTheme(): AppThemeContextValue {
  return useContext(AppThemeContext);
}
