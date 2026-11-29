import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { useReduceMotion } from '../talk/Drops';
import { hap } from '../talk/haptics';
import type { HomeTheme } from '../theme/homeTheme';
import { useAppTheme } from '../theme/tokens';
import { SketchIcon, type SketchIconName } from './SketchIcons';

export type TabKey = 'talk' | 'today' | 'team' | 'habits' | 'me';
const TABS: { key: TabKey; label: string; sketch: SketchIconName }[] = [
  { key: 'talk', label: '开始', sketch: 'talk' },
  { key: 'today', label: '今日', sketch: 'today' },
  { key: 'team', label: '秘书团', sketch: 'team' },
  { key: 'habits', label: '习惯', sketch: 'habits' },
  { key: 'me', label: '我的', sketch: 'me' },
];

const HEIGHT = 60;
const GAP = 10;
export const tabBarInset = (bottom: number) => HEIGHT + GAP + Math.max(bottom, GAP);

/** Keep this at the screen owner so navigation surfaces share one spring position. */
export function useTabIndicator(value: TabKey): SharedValue<number> {
  const position = useSharedValue(TABS.findIndex((tab) => tab.key === value));
  const reduceMotion = useReduceMotion();
  useEffect(() => {
    const next = TABS.findIndex((tab) => tab.key === value);
    position.set(reduceMotion ? next : withSpring(next, { damping: 26, stiffness: 320, mass: 0.72, overshootClamping: true }));
  }, [position, reduceMotion, value]);
  return position;
}

type Props = {
  value: TabKey;
  onChange: (tab: TabKey) => void;
  bottom: number;
  indicator: SharedValue<number>;
  blurTarget: React.RefObject<View | null>;
  glass?: boolean;
  active?: boolean;
  chrome?: HomeTheme;
};

export function TabBar({ value, onChange, bottom, indicator, blurTarget, glass = false, active = true, chrome }: Props) {
  const { isDark } = useAppTheme();
  const [width, setWidth] = useState(0);
  const highlightStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicator.get() * (width / TABS.length) }],
  }), [width]);

  const dark = chrome ? chrome.mode !== 'light' : isDark;
  const selectedColor = dark ? '#FFFFFF' : '#1C1C1E';
  const idleColor = dark ? 'rgba(235, 235, 245, 0.52)' : '#8E8E93';

  return (
    <View pointerEvents="box-none" style={[st.dock, glass && st.sheetDock, { paddingBottom: Math.max(bottom, GAP) }]} testID="glass-tab-dock">
      <View style={[st.shadow, dark && st.shadowDark]}>
        <View
          style={[
            st.capsule,
            dark && { backgroundColor: 'rgba(24, 24, 28, 0.84)', borderColor: 'rgba(255, 255, 255, 0.13)' },
          ]}
          testID="glass-tabbar"
          accessibilityRole="tablist"
          accessibilityLabel="主导航"
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {active ? (
              <BlurView
                blurTarget={blurTarget}
                blurMethod="dimezisBlurViewSdk31Plus"
                intensity={64}
                tint={dark ? 'dark' : 'light'}
                style={StyleSheet.absoluteFill}
                testID="glass-tab-blur"
              />
            ) : null}
            <LinearGradient
              colors={
                dark
                  ? ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.02)', 'rgba(0,0,0,0.30)']
                  : ['rgba(255,255,255,0.84)', 'rgba(255,255,255,0.62)', 'rgba(244,245,250,0.74)']
              }
              locations={[0, 0.5, 1]}
              style={StyleSheet.absoluteFill}
            />
          </View>
          <View style={st.track} onLayout={(event) => { if (event.nativeEvent.layout.width > 0) setWidth(event.nativeEvent.layout.width); }}>
            {width > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  st.highlight,
                  { width: width / TABS.length - 4 },
                  dark && { backgroundColor: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.16)' },
                  highlightStyle,
                ]}
                testID="glass-tab-highlight"
              >
                <LinearGradient
                  colors={dark ? ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.08)'] : ['#FFFFFF', 'rgba(255,255,255,0.92)']}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            ) : null}
            {TABS.map((tab) => {
              const selected = tab.key === value;
              const color = selected ? selectedColor : idleColor;
              return (
                <Pressable
                  key={tab.key}
                  testID={`tab-${tab.key}`}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected }}
                  aria-selected={selected}
                  onPress={() => { if (!selected) { void hap.selection(); onChange(tab.key); } }}
                  style={({ pressed }) => [st.tab, pressed && st.pressed]}
                >
                  <SketchIcon name={tab.sketch} size={21} color={color} strokeWidth={selected ? 2.3 : 1.95} />
                  <Text numberOfLines={1} style={[st.label, { color }, selected && st.selectedLabel]}>{tab.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: GAP, zIndex: 10 },
  sheetDock: { paddingHorizontal: 14 },
  shadow: {
    borderRadius: 32,
    boxShadow: '0 8px 30px rgba(15, 23, 42, 0.09), 0 1px 4px rgba(15, 23, 42, 0.04)',
  },
  shadowDark: {
    boxShadow: '0 10px 34px rgba(0, 0, 0, 0.55), 0 1px 4px rgba(0, 0, 0, 0.30)',
  },
  capsule: {
    height: HEIGHT,
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    padding: 4,
    overflow: 'hidden',
    backgroundColor: 'rgba(250, 250, 253, 0.78)',
  },
  track: { flex: 1, flexDirection: 'row' },
  highlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 2,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.12)',
  },
  tab: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 26 },
  pressed: { opacity: 0.65 },
  label: { fontSize: 10.5, lineHeight: 13, fontWeight: '500', letterSpacing: -0.1 },
  selectedLabel: { fontWeight: '600' },
});
