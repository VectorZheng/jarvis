import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { HomeThemeMode } from '../theme/homeTheme';
import { useAppTheme } from '../theme/tokens';
import type { GreetPeriod } from './home.mjs';
import { demoHour } from './nudgeClient';

const FADE_MS = 380;
const KEY = 'home_season_background';
const STYLE_KEY = 'home_background_style_v2';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
type DayScene = 'morning' | 'afternoon' | 'evening';
export type SeasonPreset = Season | DayScene | 'auto' | 'time';
export type BackdropStyleMode = 'ambient' | 'classic';

export const SEASONS: Record<Season, { label: string; note: string }> = {
  spring: { label: '春晓', note: '新芽初醒' },
  summer: { label: '夏风', note: '晴空澄澈' },
  autumn: { label: '秋岚', note: '暖杏微光' },
  winter: { label: '冬雪', note: '冰川静谧' },
};

const PERIOD_LABELS: Record<GreetPeriod, string> = {
  morning: '晨光',
  afternoon: '晴昼',
  evening: '柔暮',
  late: '静夜',
};

type AmbientMeshSpec = {
  label: string;
  subtitle: string;
  base: readonly [string, string, string];
  darkBase: readonly [string, string, string];
  orbA: { cx: string; cy: string; r: string; color: string; opacity: number; darkOpacity: number };
  orbB: { cx: string; cy: string; r: string; color: string; opacity: number; darkOpacity: number };
  orbC: { cx: string; cy: string; r: string; color: string; opacity: number; darkOpacity: number };
  dark: boolean;
  classicSource: ImageSourcePropType;
};

const SCENES: Record<Season | DayScene, AmbientMeshSpec> = {
  spring: {
    label: '春晓',
    subtitle: '嫩叶暖纸',
    base: ['#FAF8F4', '#F4F2EA', '#F8F5EE'],
    darkBase: ['#1A1918', '#1F1E1B', '#181715'],
    orbA: { cx: '20%', cy: '18%', r: '60%', color: '#7DB589', opacity: 0.14, darkOpacity: 0.10 },
    orbB: { cx: '84%', cy: '28%', r: '56%', color: '#E2A052', opacity: 0.14, darkOpacity: 0.08 },
    orbC: { cx: '50%', cy: '84%', r: '64%', color: '#D97757', opacity: 0.10, darkOpacity: 0.09 },
    dark: false,
    classicSource: require('../../assets/backgrounds/spring.jpg'),
  },
  summer: {
    label: '夏风',
    subtitle: '微风米白',
    base: ['#FAF8F4', '#F3F1EC', '#F8F5EE'],
    darkBase: ['#1A1918', '#1E1D1B', '#181716'],
    orbA: { cx: '82%', cy: '16%', r: '62%', color: '#D97757', opacity: 0.12, darkOpacity: 0.10 },
    orbB: { cx: '16%', cy: '34%', r: '58%', color: '#7DB589', opacity: 0.12, darkOpacity: 0.08 },
    orbC: { cx: '56%', cy: '85%', r: '60%', color: '#E2A052', opacity: 0.12, darkOpacity: 0.09 },
    dark: false,
    classicSource: require('../../assets/backgrounds/summer.jpg'),
  },
  autumn: {
    label: '秋岚',
    subtitle: '暖杏书房',
    base: ['#FAF8F4', '#F6F0E6', '#FAF7F0'],
    darkBase: ['#1A1918', '#211E1B', '#181715'],
    orbA: { cx: '80%', cy: '18%', r: '60%', color: '#D97757', opacity: 0.15, darkOpacity: 0.11 },
    orbB: { cx: '18%', cy: '32%', r: '56%', color: '#E2A052', opacity: 0.14, darkOpacity: 0.09 },
    orbC: { cx: '50%', cy: '84%', r: '62%', color: '#C98B63', opacity: 0.12, darkOpacity: 0.08 },
    dark: false,
    classicSource: require('../../assets/backgrounds/autumn.jpg'),
  },
  winter: {
    label: '冬雪',
    subtitle: '炭火温茶',
    base: ['#FAF8F4', '#F4F1EC', '#F9F7F2'],
    darkBase: ['#1A1918', '#1F1E1D', '#171615'],
    orbA: { cx: '22%', cy: '18%', r: '60%', color: '#C98B63', opacity: 0.12, darkOpacity: 0.09 },
    orbB: { cx: '84%', cy: '30%', r: '54%', color: '#D97757', opacity: 0.12, darkOpacity: 0.10 },
    orbC: { cx: '48%', cy: '84%', r: '64%', color: '#B0A0D4', opacity: 0.10, darkOpacity: 0.08 },
    dark: false,
    classicSource: require('../../assets/backgrounds/winter.jpg'),
  },
  morning: {
    label: '晨光',
    subtitle: '破晓微芒',
    base: ['#FAF8F5', '#F2F5FA', '#EEF3F8'],
    darkBase: ['#050609', '#0B0E17', '#05060A'],
    orbA: { cx: '78%', cy: '14%', r: '58%', color: '#FFB340', opacity: 0.28, darkOpacity: 0.15 },
    orbB: { cx: '18%', cy: '30%', r: '58%', color: '#64D2FF', opacity: 0.24, darkOpacity: 0.16 },
    orbC: { cx: '52%', cy: '86%', r: '62%', color: '#5E5CE6', opacity: 0.16, darkOpacity: 0.14 },
    dark: false,
    classicSource: require('../../assets/backgrounds/morning.jpg'),
  },
  afternoon: {
    label: '晴昼',
    subtitle: '通透云白',
    base: ['#F5F6FA', '#EEF2F8', '#F4F5F9'],
    darkBase: ['#040508', '#090D16', '#040508'],
    orbA: { cx: '80%', cy: '18%', r: '60%', color: '#0A84FF', opacity: 0.22, darkOpacity: 0.18 },
    orbB: { cx: '16%', cy: '36%', r: '56%', color: '#7D7AFF', opacity: 0.20, darkOpacity: 0.16 },
    orbC: { cx: '54%', cy: '85%', r: '60%', color: '#30D158', opacity: 0.16, darkOpacity: 0.12 },
    dark: false,
    classicSource: require('../../assets/backgrounds/afternoon.jpg'),
  },
  evening: {
    label: '柔暮',
    subtitle: '曜石暮色',
    base: ['#06070B', '#0D0E18', '#050609'],
    darkBase: ['#050609', '#0C0D16', '#040508'],
    orbA: { cx: '78%', cy: '18%', r: '60%', color: '#5E5CE6', opacity: 0.26, darkOpacity: 0.24 },
    orbB: { cx: '20%', cy: '32%', r: '56%', color: '#FF9F0A', opacity: 0.14, darkOpacity: 0.12 },
    orbC: { cx: '50%', cy: '86%', r: '64%', color: '#0A84FF', opacity: 0.20, darkOpacity: 0.18 },
    dark: true,
    classicSource: require('../../assets/backgrounds/evening.jpg'),
  },
};

const DUSK_CLASSIC = require('../../assets/bg/jarvis-bg-dusk.png');
const LATE_CLASSIC = require('../../assets/bg/jarvis-bg-late.png');

function validPreset(value: string | null): value is SeasonPreset {
  return value === 'auto' || value === 'time' || (value !== null && Object.hasOwn(SCENES, value));
}

export function seasonForMonth(month: number): Season {
  return month >= 2 && month <= 4 ? 'spring' : month >= 5 && month <= 7 ? 'summer' : month >= 8 && month <= 10 ? 'autumn' : 'winter';
}

function clockScene() {
  const date = new Date();
  const hour = demoHour() ?? date.getHours();
  const period: GreetPeriod = hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 17 ? 'afternoon' : hour >= 17 && hour < 22 ? 'evening' : 'late';
  return { season: seasonForMonth(date.getMonth()), period };
}

export function useSeasonScene() {
  const [preset, setPreset] = useState<SeasonPreset>('auto');
  const [styleMode, setStyleMode] = useState<BackdropStyleMode>('ambient');
  const [clock, setClock] = useState(clockScene);
  const selected = useRef(false);
  const writeQueue = useRef(Promise.resolve());

  useEffect(() => {
    let mounted = true;
    void Promise.all([AsyncStorage.getItem(KEY), AsyncStorage.getItem(STYLE_KEY)]).then(([savedPreset, savedStyle]) => {
      if (!mounted) return;
      if (!selected.current && validPreset(savedPreset)) setPreset(savedPreset);
      if (savedStyle === 'ambient' || savedStyle === 'classic') setStyleMode(savedStyle);
    }).catch(() => {});
    const refresh = () => {
      const next = clockScene();
      setClock((previous) => (previous.season === next.season && previous.period === next.period ? previous : next));
    };
    const timer = setInterval(refresh, 60000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    return () => { mounted = false; clearInterval(timer); sub.remove(); };
  }, []);

  const select = useCallback((next: SeasonPreset) => {
    selected.current = true;
    setPreset(next);
    writeQueue.current = writeQueue.current.then(() => AsyncStorage.setItem(KEY, next)).catch(() => {});
  }, []);

  const selectStyleMode = useCallback((next: BackdropStyleMode) => {
    setStyleMode(next);
    writeQueue.current = writeQueue.current.then(() => AsyncStorage.setItem(STYLE_KEY, next)).catch(() => {});
  }, []);

  const scene = preset === 'auto' ? clock.season : preset === 'time' ? (clock.period === 'late' ? 'evening' : clock.period) : preset;
  const palette = SCENES[scene];

  return {
    preset,
    scene,
    styleMode,
    selectStyleMode,
    period: clock.period,
    select,
    label: preset === 'auto'
      ? `${SEASONS[clock.season].label} · ${PERIOD_LABELS[clock.period]}`
      : preset === 'time'
        ? PERIOD_LABELS[clock.period]
        : palette.label,
    foreground: '#F5F5F7',
    secondary: 'rgba(235,235,245,0.68)',
  };
}

function fadePlate(value: SharedValue<number>, to: number, reduceMotion: boolean) {
  cancelAnimation(value);
  value.set(reduceMotion ? to : withTiming(to, { duration: FADE_MS, easing: Easing.out(Easing.cubic) }));
}

function AmbientMeshPlate({
  idPrefix,
  spec,
  dark,
}: {
  idPrefix: string;
  spec: AmbientMeshSpec;
  dark: boolean;
}) {
  const base = dark ? spec.darkBase : spec.base;
  const opA = dark ? spec.orbA.darkOpacity : spec.orbA.opacity;
  const opB = dark ? spec.orbB.darkOpacity : spec.orbB.opacity;
  const opC = dark ? spec.orbC.darkOpacity : spec.orbC.opacity;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[...base]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`${idPrefix}-a`} cx={spec.orbA.cx} cy={spec.orbA.cy} r={spec.orbA.r}>
            <Stop offset="0%" stopColor={spec.orbA.color} stopOpacity={opA} />
            <Stop offset="100%" stopColor={spec.orbA.color} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${idPrefix}-b`} cx={spec.orbB.cx} cy={spec.orbB.cy} r={spec.orbB.r}>
            <Stop offset="0%" stopColor={spec.orbB.color} stopOpacity={opB} />
            <Stop offset="100%" stopColor={spec.orbB.color} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${idPrefix}-c`} cx={spec.orbC.cx} cy={spec.orbC.cy} r={spec.orbC.r}>
            <Stop offset="0%" stopColor={spec.orbC.color} stopOpacity={opC} />
            <Stop offset="100%" stopColor={spec.orbC.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${idPrefix}-a)`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${idPrefix}-b)`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${idPrefix}-c)`} />
      </Svg>
    </View>
  );
}

/**
 * Apple Obsidian Ambient Mesh backdrop (black-primary in dark/dim modes, airy pearl in light mode).
 */
export const ThemeBackdrop = memo(function ThemeBackdrop({
  scene,
  mode,
  reduceMotion,
  styleMode = 'ambient',
}: {
  scene: Season | DayScene;
  mode: HomeThemeMode;
  reduceMotion: boolean;
  styleMode?: BackdropStyleMode;
}) {
  const seasonOpacity = useSharedValue(mode === 'light' ? 1 : 0);
  const duskOpacity = useSharedValue(mode === 'dim' ? 1 : 0);
  const lateOpacity = useSharedValue(mode === 'dark' ? 1 : 0);

  useEffect(() => {
    fadePlate(seasonOpacity, mode === 'light' ? 1 : 0, reduceMotion);
    fadePlate(duskOpacity, mode === 'dim' ? 1 : 0, reduceMotion);
    fadePlate(lateOpacity, mode === 'dark' ? 1 : 0, reduceMotion);
  }, [duskOpacity, lateOpacity, mode, reduceMotion, seasonOpacity]);

  const seasonStyle = useAnimatedStyle(() => ({ opacity: seasonOpacity.get() }));
  const duskStyle = useAnimatedStyle(() => ({ opacity: duskOpacity.get() }));
  const lateStyle = useAnimatedStyle(() => ({ opacity: lateOpacity.get() }));
  const currentSpec = SCENES[scene];

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="home-backdrop" accessibilityLabel={`home-backdrop-${mode}`}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, seasonStyle]} testID={`season-background-${scene}`}>
        {styleMode === 'classic' ? (
          <Image source={currentSpec.classicSource} resizeMode="cover" fadeDuration={0} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
        ) : (
          <AmbientMeshPlate idPrefix={`mesh-light-${scene}`} spec={currentSpec} dark={false} />
        )}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, duskStyle]} testID="theme-bg-dusk">
        {styleMode === 'classic' ? (
          <Image source={DUSK_CLASSIC} resizeMode="cover" fadeDuration={0} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} accessibilityLabel="暮色背景" />
        ) : (
          <AmbientMeshPlate idPrefix={`mesh-dusk-${scene}`} spec={currentSpec} dark />
        )}
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, lateStyle]} testID="theme-bg-late">
        {styleMode === 'classic' ? (
          <Image source={LATE_CLASSIC} resizeMode="cover" fadeDuration={0} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} accessibilityLabel="夜深背景" />
        ) : (
          <AmbientMeshPlate idPrefix={`mesh-late-${scene}`} spec={currentSpec} dark />
        )}
      </Animated.View>
    </View>
  );
});

export function SeasonPicker({
  visible,
  current,
  styleMode = 'ambient',
  onStyleModeChange,
  reduceMotion,
  onClose,
  onSelect,
}: {
  visible: boolean;
  current: SeasonPreset;
  styleMode?: BackdropStyleMode;
  onStyleModeChange?: (mode: BackdropStyleMode) => void;
  reduceMotion: boolean;
  onClose: () => void;
  onSelect: (preset: SeasonPreset) => void;
}) {
  const { isDark, colors } = useAppTheme();

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="关闭背景选择" testID="season-picker-backdrop">
        <Pressable
          style={[s.panel, { backgroundColor: colors.bg, borderColor: colors.hairline }]}
          onPress={(event) => event.stopPropagation()}
          testID="season-picker"
        >
          <View style={[s.grabber, { backgroundColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(60,60,67,0.18)' }]} />
          <View style={s.heading}>
            <View>
              <Text style={[s.title, { color: colors.text }]}>氛围与光影</Text>
              <Text style={[s.subtitle, { color: colors.text3 }]}>随季节色温微调的 Apple 曜石柔光画布</Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[s.close, { backgroundColor: colors.surface }]}
              accessibilityRole="button"
              accessibilityLabel="完成背景选择"
            >
              <Ionicons name="close" size={18} color={colors.text2} />
            </Pressable>
          </View>

          {onStyleModeChange ? (
            <View style={[s.styleSegment, { backgroundColor: colors.surface }]}>
              {([
                { id: 'ambient', label: 'Apple 柔光氛围' },
                { id: 'classic', label: '经典水墨画卷' },
              ] as const).map((item) => {
                const active = styleMode === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => onStyleModeChange(item.id)}
                    style={[s.styleTab, active && [s.styleTabActive, { backgroundColor: isDark ? '#3A3A3E' : '#FFFFFF' }]]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[s.styleTabText, { color: active ? colors.text : colors.text2 }, active && { fontWeight: '600' }]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={s.modes}>
              {(['auto', 'time'] as const).map((preset) => {
                const checked = current === preset;
                return (
                  <Pressable
                    key={preset}
                    testID={`season-preset-${preset}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    style={[
                      s.mode,
                      { backgroundColor: colors.surface },
                      checked && { backgroundColor: isDark ? 'rgba(10,132,255,0.20)' : 'rgba(0,122,255,0.10)', borderWidth: 1, borderColor: colors.blue },
                    ]}
                    onPress={() => { onSelect(preset); onClose(); }}
                  >
                    <Ionicons name={preset === 'auto' ? 'sparkles-outline' : 'sunny-outline'} size={17} color={checked ? colors.blue : colors.text2} />
                    <Text style={[s.modeTitle, { color: checked ? colors.text : colors.text2 }, checked && { fontWeight: '600' }]}>
                      {preset === 'auto' ? '自动随季节' : '自动随昼夜'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[s.section, { color: colors.text3 }]}>四时色温</Text>
            <View style={s.grid}>
              {(['spring', 'summer', 'autumn', 'winter'] as const).map((preset) => (
                <SceneChoice key={preset} preset={preset} styleMode={styleMode} isDark={isDark} current={current} onSelect={(value) => { onSelect(value); onClose(); }} />
              ))}
            </View>

            <Text style={[s.section, { color: colors.text3 }]}>晨 · 昼 · 暮</Text>
            <View style={s.grid}>
              {(['morning', 'afternoon', 'evening'] as const).map((preset) => (
                <SceneChoice key={preset} preset={preset} styleMode={styleMode} isDark={isDark} current={current} onSelect={(value) => { onSelect(value); onClose(); }} />
              ))}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function SceneChoice({
  preset,
  styleMode,
  isDark,
  current,
  onSelect,
}: {
  preset: Season | DayScene;
  styleMode: BackdropStyleMode;
  isDark: boolean;
  current: SeasonPreset;
  onSelect: (preset: SeasonPreset) => void;
}) {
  const { colors } = useAppTheme();
  const scene = SCENES[preset];
  const checked = current === preset;
  const previewBase = isDark ? scene.darkBase : scene.base;

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${scene.label}背景`}
      accessibilityState={{ checked }}
      testID={`season-preset-${preset}`}
      style={s.choice}
      onPress={() => onSelect(preset)}
    >
      <View style={[s.previewWrap, checked && { borderColor: colors.blue }]}>
        {styleMode === 'classic' ? (
          <Image source={scene.classicSource} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <LinearGradient colors={[...previewBase]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill}>
            <Svg width="100%" height="100%" viewBox="0 0 80 80">
              <Circle cx="24" cy="24" r="30" fill={scene.orbA.color} opacity={isDark ? 0.36 : 0.48} />
              <Circle cx="62" cy="54" r="28" fill={scene.orbB.color} opacity={isDark ? 0.32 : 0.42} />
            </Svg>
          </LinearGradient>
        )}
      </View>
      <View style={s.caption}>
        <Text style={[s.choiceTitle, { color: checked ? colors.text : colors.text2 }, checked && { fontWeight: '600' }]}>{scene.label}</Text>
        {checked ? <Ionicons name="checkmark-circle" size={14} color={colors.blue} /> : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.55)', justifyContent: 'flex-end', padding: 14, paddingBottom: 28 },
  panel: {
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 22,
    maxWidth: 430,
    width: '100%',
    maxHeight: '86%',
    alignSelf: 'center',
    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.45)',
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
  subtitle: { fontSize: 12.5, marginTop: 3 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  styleSegment: { flexDirection: 'row', borderRadius: 11, padding: 3, marginBottom: 14 },
  styleTab: { flex: 1, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  styleTabActive: { boxShadow: '0 1px 4px rgba(0,0,0,0.16)' },
  styleTabText: { fontSize: 12.5, fontWeight: '500' },
  modes: { flexDirection: 'row', gap: 10 },
  mode: { flex: 1, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 6, flexDirection: 'row' },
  modeTitle: { fontSize: 13, fontWeight: '500' },
  section: { fontSize: 12, fontWeight: '600', marginTop: 18, marginBottom: 10, letterSpacing: 0.4 },
  grid: { flexDirection: 'row', gap: 10 },
  choice: { flex: 1 },
  previewWrap: { width: '100%', height: 78, borderRadius: 16, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 6, paddingBottom: 2 },
  choiceTitle: { fontSize: 12, fontWeight: '500' },
});
