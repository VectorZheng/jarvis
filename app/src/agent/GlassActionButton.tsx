/**
 * Clean Apple-style tactile action card with semantic squircle badge.
 * Uses Pressable/Tap scale feedback without Pan drag so cards never overlap or hijack ScrollView.
 */
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tap } from '../talk/press';
import { AFTERNOON_HOME_THEME, themeHairline, type HomeTheme } from '../theme/homeTheme';
import type { HomeAction } from './home.mjs';

const ACTION_ACCENT: Record<string, { fg: string; bg: string; darkBg: string }> = {
  train: { fg: '#FF6B35', bg: 'rgba(255, 107, 53, 0.13)', darkBg: 'rgba(255, 107, 53, 0.22)' },
  dinner: { fg: '#30B350', bg: 'rgba(52, 199, 89, 0.13)', darkBg: 'rgba(52, 199, 89, 0.22)' },
  sleep: { fg: '#8E8CFF', bg: 'rgba(88, 86, 214, 0.13)', darkBg: 'rgba(125, 122, 255, 0.24)' },
  walk: { fg: '#38BDF8', bg: 'rgba(14, 165, 233, 0.13)', darkBg: 'rgba(56, 189, 248, 0.22)' },
  budget: { fg: '#F59E0B', bg: 'rgba(245, 158, 11, 0.14)', darkBg: 'rgba(251, 191, 36, 0.22)' },
};

type Props = {
  action: HomeAction;
  reduceMotion: boolean;
  onPress: () => void;
  testID?: string;
  theme?: HomeTheme;
};

export function GlassActionButton({ action, onPress, testID, theme = AFTERNOON_HOME_THEME }: Props) {
  const dark = theme.mode !== 'light';
  const accent = ACTION_ACCENT[action.id] ?? { fg: '#0A84FF', bg: 'rgba(0, 122, 255, 0.12)', darkBg: 'rgba(10, 132, 255, 0.22)' };

  return (
    <Tap
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      feedback="light"
      pressScale={0.985}
      pressOpacity={0.85}
      onPress={onPress}
      style={[
        st.row,
        {
          backgroundColor: dark ? '#18181D' : '#FFFFFF',
          borderColor: themeHairline(theme),
        },
      ]}
    >
      <View style={[st.iconBadge, { backgroundColor: dark ? accent.darkBg : accent.bg }]}>
        <Ionicons name={`${action.icon}-outline` as never} size={18} color={accent.fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.label, { color: dark ? '#F5F5F7' : '#1C1C1E' }]} numberOfLines={1}>
          {action.label}
        </Text>
        {action.why ? (
          <Text style={[st.sub, { color: dark ? '#8E8E93' : '#636366' }]} numberOfLines={1}>
            {action.why}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={dark ? 'rgba(235,235,245,0.34)' : 'rgba(60,60,67,0.30)'} />
    </Tap>
  );
}

const st = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconBadge: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  sub: { fontSize: 12, marginTop: 2 },
});
