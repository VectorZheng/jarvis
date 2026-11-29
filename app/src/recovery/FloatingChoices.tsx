import { Ionicons } from '@expo/vector-icons';
import React, { memo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { Tap } from '../talk/press';
import { type GlassTarget } from './ConversationMotion';

type Props = {
  choices: string[];
  disabled?: boolean;
  onChoose: (value: string) => void;
  testIDPrefix: string;
  blurTarget?: GlassTarget;
  textColor?: string;
  iconColor?: string;
  tone?: 'light' | 'dark';
};

/**
 * Compact horizontal Apple suggestion chips with clear breathing room above the composer.
 * Never stacks full-width cards on top of the input bar.
 */
export const FloatingChoices = memo(function FloatingChoices({
  choices,
  disabled,
  onChoose,
  testIDPrefix,
  textColor,
  iconColor,
  tone = 'dark',
}: Props) {
  if (!choices.length) return null;
  const dark = tone === 'dark';

  return (
    <ScrollView
      horizontal
      style={s.scroll}
      contentContainerStyle={s.row}
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      testID={`${testIDPrefix}-stack`}
    >
      {choices.slice(0, 3).map((choice, index) => (
        <Tap
          key={choice}
          testID={`${testIDPrefix}-${index}`}
          accessibilityRole="button"
          accessibilityLabel={choice}
          disabled={disabled}
          onPress={() => onChoose(choice)}
          pressOpacity={0.78}
          pressScale={0.97}
          style={[
            s.chip,
            dark ? s.surfaceDark : s.surfaceLight,
            disabled && s.disabled,
          ]}
        >
          <Ionicons name="sparkles" size={12} color={dark ? '#8E8CFF' : '#5856D6'} />
          <Text style={[s.text, { color: textColor ?? (dark ? '#F5F5F7' : '#1C1C1E') }]} numberOfLines={1}>
            {choice}
          </Text>
          <Ionicons name="arrow-up" size={12} color={iconColor ?? (dark ? '#A1A1AA' : '#8E8E93')} />
        </Tap>
      ))}
    </ScrollView>
  );
});

const s = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 2 },
  surfaceDark: {
    backgroundColor: '#1C1C21',
    borderColor: 'rgba(255, 255, 255, 0.13)',
  },
  surfaceLight: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(60, 60, 67, 0.12)',
    boxShadow: '0 2px 8px rgba(15, 23, 42, 0.05)',
  },
  chip: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  text: { fontSize: 13, fontWeight: '500', letterSpacing: -0.1 },
  disabled: { opacity: 0.4 },
});
