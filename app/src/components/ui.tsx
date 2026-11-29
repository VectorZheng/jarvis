import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { cardShadowFor, radius, rolePalette, space, useAppTheme } from '../theme/tokens';
import { roleToSketchName, SketchIcon } from './SketchIcons';

const WEB_TRANSITION: ViewStyle = Platform.OS === 'web'
  ? ({ transitionProperty: 'transform, opacity, background-color, border-color', transitionDuration: '150ms', cursor: 'pointer' } as unknown as ViewStyle)
  : {};

/** Beside-style clean monoline hand-drawn role icon (no heavy colored boxes) */
export function RoleIcon({ id, size = 20, muted }: { id: string; size?: number; muted?: boolean; badge?: boolean }) {
  const { isDark, colors } = useAppTheme();
  const palette = rolePalette(id, muted, isDark);
  const strokeColor = muted ? colors.text3 : palette.fg;
  return (
    <View style={[g.roleBadge, { width: Math.max(28, size + 8), height: Math.max(28, size + 8) }]}>
      <SketchIcon name={roleToSketchName(id)} size={size} color={strokeColor} strokeWidth={2.1} />
    </View>
  );
}

/** 唯一强调徽章：「否决」「新上岗」 */
export function StrongPill({ text, tone = 'default', testID }: { text: string; tone?: 'default' | 'veto' | 'new'; testID?: string }) {
  const { isDark, colors } = useAppTheme();
  const isVeto = tone === 'veto' || text === '否决';
  const isNew = tone === 'new' || text === '新上岗';
  return (
    <View
      style={[
        g.strong,
        { backgroundColor: colors.accent },
        isVeto && { backgroundColor: isDark ? 'rgba(255, 105, 97, 0.22)' : 'rgba(255, 107, 53, 0.14)' },
        isNew && { backgroundColor: isDark ? 'rgba(10, 132, 255, 0.22)' : 'rgba(0, 122, 255, 0.13)' },
      ]}
      testID={testID}
    >
      <Text
        style={[
          g.strongText,
          { color: colors.onAccent },
          isVeto && { color: isDark ? '#FF8A80' : '#D94E1F' },
          isNew && { color: colors.blue },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

export function Card({ children, style, testID }: { children: React.ReactNode; style?: ViewStyle; testID?: string }) {
  const { isDark, colors } = useAppTheme();
  return (
    <View
      style={[
        g.card,
        { backgroundColor: colors.bg, borderColor: colors.hairline },
        cardShadowFor(isDark),
        style,
      ]}
      testID={testID}
    >
      {children}
    </View>
  );
}

export function Group({ title, footer, children, testID }: { title?: string; footer?: string; children: React.ReactNode; testID?: string }) {
  const { isDark, colors, type } = useAppTheme();
  return (
    <View style={{ gap: space.sm }} testID={testID}>
      {title ? <Text style={[g.groupTitle, { color: colors.text2 }]}>{title}</Text> : null}
      <View style={[g.card, { backgroundColor: colors.bg, borderColor: colors.hairline }, cardShadowFor(isDark)]}>{children}</View>
      {footer ? <Text style={[type.caption, { marginHorizontal: 6 }]}>{footer}</Text> : null}
    </View>
  );
}

export function Row({ children, last, onPress, testID }: { children: React.ReactNode; last?: boolean; onPress?: () => void; testID?: string }) {
  const { isDark, colors } = useAppTheme();
  const inner = <View style={[g.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline }]}>{children}</View>;
  if (!onPress) return inner;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      style={(state) => {
        const hovered = Boolean((state as { hovered?: boolean }).hovered);
        return [
          WEB_TRANSITION,
          hovered && { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(60, 60, 67, 0.03)' },
          state.pressed && { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(60, 60, 67, 0.06)' },
        ];
      }}
    >
      {inner}
    </Pressable>
  );
}

export function TextBtn({ label, onPress, danger, muted, testID }: { label: string; onPress: () => void; danger?: boolean; muted?: boolean; testID?: string }) {
  const { colors, type } = useAppTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      style={(state) => [
        g.textBtn,
        WEB_TRANSITION,
        Boolean((state as { hovered?: boolean }).hovered) && { opacity: 0.78 },
        state.pressed && { opacity: 0.50 },
      ]}
    >
      <Text style={[type.subhead, { fontWeight: '600', color: danger ? colors.danger : muted ? colors.text3 : colors.blue }]}>{label}</Text>
    </Pressable>
  );
}

export function PrimaryButton({ label, onPress, loading, disabled, testID }: { label: string; onPress: () => void; loading?: boolean; disabled?: boolean; testID?: string }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={loading || disabled}
      accessibilityRole="button"
      style={(state) => [
        g.primary,
        WEB_TRANSITION,
        { backgroundColor: colors.accent },
        (loading || disabled) && { opacity: 0.40 },
        Boolean((state as { hovered?: boolean }).hovered) && !loading && !disabled && { opacity: 0.92 },
        state.pressed && !loading && !disabled && { opacity: 0.82, transform: [{ scale: 0.985 }] },
      ]}
    >
      {loading ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[g.primaryText, { color: colors.onAccent }]}>{label}</Text>}
    </Pressable>
  );
}

export function SecondaryButton({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) {
  const { isDark, colors, type } = useAppTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      style={(state) => [
        g.secondary,
        WEB_TRANSITION,
        { backgroundColor: colors.bg, borderColor: colors.hairline },
        cardShadowFor(isDark),
        Boolean((state as { hovered?: boolean }).hovered) && { opacity: 0.88 },
        state.pressed && { opacity: 0.72, transform: [{ scale: 0.985 }] },
      ]}
    >
      <Text style={[type.body, { fontWeight: '600', color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

/** Apple tactile pill chip */
export function Chip({ label, on, onPress, testID }: { label: string; on?: boolean; onPress?: () => void; testID?: string }) {
  const { colors, type } = useAppTheme();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={(state) => [
        g.chip,
        WEB_TRANSITION,
        { backgroundColor: on ? colors.chipActiveBg : colors.chipBg, borderColor: on ? colors.chipActiveBg : colors.hairline },
        Boolean((state as { hovered?: boolean }).hovered) && { opacity: 0.88 },
        state.pressed && { opacity: 0.72, transform: [{ scale: 0.97 }] },
      ]}
    >
      <Text style={[type.subhead, { color: on ? colors.chipActiveText : colors.text2, fontWeight: on ? '600' : '500' }]}>{label}</Text>
    </Pressable>
  );
}

/** Genuine iOS 18 Segmented Control (Dark & Light adaptive) */
export function Segmented<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void }) {
  const { colors, type } = useAppTheme();
  return (
    <View style={[g.segmentedTrack, { backgroundColor: colors.segmentTrack, borderColor: colors.hairline }]} accessibilityRole="tablist">
      {items.map((it) => {
        const selected = it.key === value;
        return (
          <Pressable
            key={it.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(it.key)}
            style={({ pressed }) => [
              g.segmentItem,
              selected && [g.segmentSelected, { backgroundColor: colors.segmentThumb }],
              pressed && !selected && { opacity: 0.65 },
            ]}
          >
            <Text style={[type.subhead, { color: selected ? colors.text : colors.text2, fontWeight: selected ? '600' : '500' }]}>
              {it.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function NavBar({ title, onBack, backLabel = '返回' }: { title: string; onBack: () => void; backLabel?: string }) {
  const { colors, type } = useAppTheme();
  return (
    <View style={[g.nav, { backgroundColor: colors.navBg, borderBottomColor: colors.hairline }]}>
      <Pressable onPress={onBack} hitSlop={10} style={({ pressed }) => [g.hstack, { gap: 2, minWidth: 84 }, pressed && { opacity: 0.55 }]} testID="nav-back" accessibilityRole="button">
        <Ionicons name="chevron-back" size={22} color={colors.blue} />
        <Text style={[type.body, { color: colors.blue, fontWeight: '500' }]}>{backLabel}</Text>
      </Pressable>
      <Text style={[type.body, { fontWeight: '600', letterSpacing: -0.2, color: colors.text }]}>{title}</Text>
      <View style={{ minWidth: 84 }} />
    </View>
  );
}

export { TabBar, type TabKey } from './TabBar';

export const g = StyleSheet.create({
  roleBadge: { alignItems: 'center', justifyContent: 'center' },
  card: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  groupTitle: { fontSize: 13, fontWeight: '600', letterSpacing: 0.1, marginHorizontal: 6, marginBottom: 2 },
  row: { paddingHorizontal: space.lg, paddingVertical: 14, minHeight: 50, justifyContent: 'center', gap: 4 },
  strong: { height: 22, paddingHorizontal: 8, borderRadius: radius.pill, justifyContent: 'center', alignSelf: 'flex-start' },
  strongText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },
  textBtn: { paddingVertical: 2, paddingHorizontal: 2 },
  primary: {
    height: 52,
    borderRadius: radius.ctl + 2,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.28)',
  },
  primaryText: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  secondary: {
    height: 52,
    borderRadius: radius.ctl + 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  segmentedTrack: {
    flexDirection: 'row',
    borderRadius: 11,
    padding: 3,
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segmentItem: {
    flex: 1,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentSelected: {
    boxShadow: '0 1px 5px rgba(0, 0, 0, 0.16)',
  },
  hstack: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  sub: { fontSize: 13, lineHeight: 19, color: '#98989F' },
  input: {
    fontSize: 15,
    lineHeight: 22,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: radius.ctl,
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 48,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
