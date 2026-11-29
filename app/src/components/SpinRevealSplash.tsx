/**
 * SpinRevealSplash — Zero-tap, 100% GPU-interpolated 60/120fps cinematic entrance:
 * Single master timeline (`t: 0 -> 1`, 3.6s) with ZERO mid-animation React re-renders:
 *   0.00 - 0.30 (Act 1): Crisp minimalist B&W ghost-bot glides in smoothly, tilts & blinks,
 *                        then expands as a pure black circle outward across the canvas.
 *   0.26 - 0.68 (Act 2): Right as the black circle expands outward, 24 Beside-style hand-drawn
 *                        monoline white icons pop in concentrically from center outward while
 *                        the camera zooms out, then tighten & converge smoothly to the left slot.
 *   0.66 - 0.92 (Act 3): Resolves into the crisp monochrome horizontal lockup:
 *                        LEFT = pure B&W Jarvis icon, RIGHT = "Jarvis" wordmark.
 *   0.92 - 1.00 (Exit) : Silky fade straight into the main app.
 */
import React, { memo, useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useReduceMotion } from '../talk/Drops';
import { Tap } from '../talk/press';
import { FONT_BODY, FONT_SERIF } from '../theme/tokens';
import { SketchIcon, type SketchIconName } from './SketchIcons';

const TOTAL_MS = 3900;

type MosaicIconSpec = {
  icon: SketchIconName;
  x: number;
  y: number;
  tIn: number;
  size: number;
};

// 24 hand-drawn Beside-style outline icons arranged in a concentric organic cloud silhouette
const MOSAIC_ICONS: MosaicIconSpec[] = [
  { icon: 'sparkles', x: 0, y: 0, tIn: 0.36, size: 30 },
  { icon: 'sleep', x: -38, y: -18, tIn: 0.39, size: 24 },
  { icon: 'coffee', x: 38, y: -18, tIn: 0.40, size: 24 },
  { icon: 'heart', x: -36, y: 24, tIn: 0.41, size: 24 },
  { icon: 'clock', x: 36, y: 24, tIn: 0.42, size: 24 },
  { icon: 'diet', x: 0, y: -44, tIn: 0.43, size: 23 },
  { icon: 'fitness', x: 0, y: 46, tIn: 0.44, size: 23 },
  { icon: 'talk', x: -76, y: 2, tIn: 0.45, size: 22 },
  { icon: 'today', x: 76, y: 2, tIn: 0.46, size: 22 },
  { icon: 'hydration', x: -68, y: -42, tIn: 0.47, size: 21 },
  { icon: 'bell', x: 68, y: -42, tIn: 0.48, size: 21 },
  { icon: 'habits', x: -66, y: 48, tIn: 0.49, size: 21 },
  { icon: 'ledger', x: 66, y: 48, tIn: 0.50, size: 21 },
  { icon: 'sun', x: -34, y: -72, tIn: 0.51, size: 20 },
  { icon: 'cloud', x: 34, y: -72, tIn: 0.52, size: 20 },
  { icon: 'walk', x: -34, y: 74, tIn: 0.53, size: 20 },
  { icon: 'mic', x: 34, y: 74, tIn: 0.54, size: 20 },
  { icon: 'team', x: 0, y: -88, tIn: 0.545, size: 19 },
  { icon: 'me', x: 0, y: 88, tIn: 0.55, size: 19 },
  { icon: 'key', x: -104, y: -22, tIn: 0.555, size: 19 },
  { icon: 'window', x: 104, y: -22, tIn: 0.56, size: 19 },
  { icon: 'eye', x: -102, y: 28, tIn: 0.565, size: 19 },
  { icon: 'refresh', x: 102, y: 28, tIn: 0.57, size: 19 },
  { icon: 'check', x: -74, y: -74, tIn: 0.575, size: 18 },
];

/** Exact Nicolas Jesenberger-inspired 4-prong minimalist B&W ghost silhouette */
const MonoGhostGlyph = memo(function MonoGhostGlyph({
  size,
  fill,
  eyeFill,
  smile = false,
}: {
  size: number;
  fill: string;
  eyeFill: string;
  smile?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72">
      <Path
        d="M36 9 C21.5 9 13 20 13 34.5 L13 57.5 C13 60.2 16.4 61.2 18.4 59.0 C20.4 56.8 23.2 55.4 25.6 57.8 C27.8 60.0 30.8 60.0 33.0 57.6 C34.6 55.8 37.4 55.8 39.0 57.6 C41.2 60.0 44.2 60.0 46.4 57.8 C48.8 55.4 51.6 56.8 53.6 59.0 C55.6 61.2 59 60.2 59 57.5 L59 34.5 C59 20 50.5 9 36 9 Z"
        fill={fill}
      />
      <Circle cx="27.5" cy="31.5" r="4.1" fill={eyeFill} />
      <Circle cx="44.5" cy="31.5" r="4.1" fill={eyeFill} />
      {smile ? (
        <Path d="M30.5 39.5 C31 44.8 41 44.8 41.5 39.5 Z" fill={eyeFill} />
      ) : null}
    </Svg>
  );
});

/** Single icon in the Beside mosaic — animated purely on UI thread from master `t` */
const MosaicIcon = memo(function MosaicIcon({
  spec,
  t,
}: {
  spec: MosaicIconSpec;
  t: SharedValue<number>;
}) {
  const anim = useAnimatedStyle(() => {
    const v = t.get();
    const fadeInEnd = spec.tIn + 0.05;
    const opacity = interpolate(
      v,
      [spec.tIn, fadeInEnd, 0.65, 0.73],
      [0, 0.94, 0.94, 0],
      Extrapolation.CLAMP,
    );
    const scale = interpolate(
      v,
      [spec.tIn, fadeInEnd, 0.62, 0.73],
      [0.35, 1, 0.94, 0.25],
      Extrapolation.CLAMP,
    );
    const tx = interpolate(
      v,
      [spec.tIn, fadeInEnd, 0.62, 0.73],
      [spec.x * 0.72, spec.x, spec.x * 0.90, -64],
      Extrapolation.CLAMP,
    );
    const ty = interpolate(
      v,
      [spec.tIn, fadeInEnd, 0.62, 0.73],
      [spec.y * 0.72, spec.y, spec.y * 0.90, 0],
      Extrapolation.CLAMP,
    );
    return {
      opacity,
      transform: [{ translateX: tx }, { translateY: ty }, { scale }],
    };
  });

  return (
    <Animated.View style={[s.mosaicNode, anim]} pointerEvents="none">
      <SketchIcon name={spec.icon} size={spec.size} color="#FFFFFF" strokeWidth={2.05} />
    </Animated.View>
  );
});

export function SpinRevealSplash({
  visible,
  onEnter,
}: {
  visible: boolean;
  sleepHours?: number;
  taskCount?: number;
  nextTaskTitle?: string;
  onEnter: () => void;
}) {
  const rm = useReduceMotion();
  const t = useSharedValue(0);

  const finish = useCallback(() => {
    onEnter();
  }, [onEnter]);

  useEffect(() => {
    if (!visible) return;
    cancelAnimation(t);
    if (rm) {
      t.set(0.78);
      const timer = setTimeout(finish, 700);
      return () => clearTimeout(timer);
    }
    t.set(0);
    t.set(
      withTiming(
        1,
        { duration: TOTAL_MS, easing: Easing.linear },
        (done) => {
          if (done) runOnJS(finish)();
        },
      ),
    );
    return () => cancelAnimation(t);
  }, [visible, rm, t, finish]);

  // Overall overlay fade-out at the very end [0.92 -> 1.0]
  const rootStyle = useAnimatedStyle(() => ({
    opacity: interpolate(t.get(), [0, 0.92, 1], [1, 1, 0], Extrapolation.CLAMP),
  }));

  // Phase 1a (0.00 -> 0.14): Baseline-masked black arch rises vertically with crisp spring overshoot
  const archStyle = useAnimatedStyle(() => {
    const v = t.get();
    const ty = interpolate(v, [0.01, 0.08, 0.12, 0.16], [76, -8, 0, 0], Extrapolation.CLAMP);
    const opacity = interpolate(v, [0, 0.01, 0.22, 0.25], [0, 1, 1, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY: ty }] };
  });

  // Phase 1b (0.05 -> 0.16): Two black circular eyes peek up right after arch from same baseline
  const eyesStyle = useAnimatedStyle(() => {
    const v = t.get();
    const ty = interpolate(v, [0.05, 0.11, 0.14, 0.17], [46, -6, 0, 0], Extrapolation.CLAMP);
    const opacity = interpolate(v, [0.04, 0.06, 0.22, 0.25], [0, 1, 1, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateY: ty }] };
  });

  // Phase 2a (0.14 -> 0.24): Ghost silhouette drops cleanly in from upper-right with gentle tilt -> lands upright
  const dropGhostStyle = useAnimatedStyle(() => {
    const v = t.get();
    const tx = interpolate(v, [0.13, 0.20, 0.23], [88, 0, 0], Extrapolation.CLAMP);
    const ty = interpolate(v, [0.13, 0.20, 0.23], [-54, -22, 0], Extrapolation.CLAMP);
    const rot = interpolate(v, [0.13, 0.20, 0.23], [-24, -4, 0], Extrapolation.CLAMP);
    const opacity = interpolate(v, [0.13, 0.15, 0.24, 0.26], [0, 1, 1, 0], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateX: tx }, { translateY: ty }, { rotate: `${rot}deg` }],
    };
  });

  // Phase 2b (0.23 -> 0.36): Pinpoint black circle expands rapidly outward to flip canvas to pure black
  const darkWipeStyle = useAnimatedStyle(() => {
    const v = t.get();
    const opacity = interpolate(v, [0.22, 0.235, 1], [0, 1, 1], Extrapolation.CLAMP);
    const scale = interpolate(v, [0.23, 0.31, 0.38], [0.05, 4.5, 16], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  // Phase 2c (0.25 -> 0.37): Inverted off-white ghost flashes brief blink + smile on black canvas, then hands off to Beside icons
  const invertedGhostStyle = useAnimatedStyle(() => {
    const v = t.get();
    const opacity = interpolate(v, [0.24, 0.26, 0.33, 0.37], [0, 1, 1, 0], Extrapolation.CLAMP);
    const scaleY = interpolate(v, [0.27, 0.29, 0.31], [1, 0.96, 1], Extrapolation.CLAMP);
    return { opacity, transform: [{ scaleY }] };
  });

  // Phase 3 (0.36 -> 0.73): Whole Beside mosaic camera smoothly zooms out as 24 icons populate, then tightens
  const mosaicCameraStyle = useAnimatedStyle(() => {
    const v = t.get();
    const scale = interpolate(v, [0.36, 0.56, 0.65, 0.73], [1.45, 0.94, 0.85, 0.60], Extrapolation.CLAMP);
    return { transform: [{ scale }] };
  });

  // Phase 4 (0.70 -> 0.92): Final Monochrome Horizontal Lockup — LEFT: B&W Icon, RIGHT: Jarvis Wordmark
  const lockupIconStyle = useAnimatedStyle(() => {
    const v = t.get();
    const opacity = interpolate(v, [0.70, 0.75, 0.92], [0, 1, 1], Extrapolation.CLAMP);
    const scale = interpolate(v, [0.70, 0.76, 0.80], [0.62, 1.05, 1], Extrapolation.CLAMP);
    return { opacity, transform: [{ scale }] };
  });

  const lockupWordmarkStyle = useAnimatedStyle(() => {
    const v = t.get();
    const opacity = interpolate(v, [0.73, 0.79, 0.92], [0, 1, 1], Extrapolation.CLAMP);
    const tx = interpolate(v, [0.73, 0.80], [22, 0], Extrapolation.CLAMP);
    return { opacity, transform: [{ translateX: tx }] };
  });

  if (!visible) return null;

  return (
    <Animated.View
      testID="spin-reveal-splash"
      style={[StyleSheet.absoluteFill, s.overlay, rootStyle]}
    >
      {/* Subtle Skip Button */}
      <View style={s.topBar} pointerEvents="box-none">
        <View />
        <Tap testID="splash-skip" onPress={finish} style={s.skipPill}>
          <Text style={s.skipTxt}>跳过</Text>
        </Tap>
      </View>

      {/* Phase 1: Baseline-Masked Black Arch + Eyes Peek on Crisp White Canvas */}
      <View style={s.centerAnchor} pointerEvents="none">
        <View style={s.baselineMask}>
          <Animated.View style={[s.baselineLayer, archStyle]}>
            <Svg width={96} height={64} viewBox="0 0 96 64">
              <Path d="M12 62 C12 24 28 10 48 10 C68 10 84 24 84 62" fill="none" stroke="#0C0C0C" strokeWidth="11" strokeLinecap="round" />
            </Svg>
          </Animated.View>
          <Animated.View style={[s.baselineLayer, eyesStyle]}>
            <Svg width={96} height={64} viewBox="0 0 96 64">
              <Circle cx="37" cy="40" r="5.2" fill="#0C0C0C" />
              <Circle cx="59" cy="40" r="5.2" fill="#0C0C0C" />
            </Svg>
          </Animated.View>
        </View>
      </View>

      {/* Phase 2a: Black Ghost Sheet Drops Onto Arch */}
      <View style={s.centerAnchor} pointerEvents="none">
        <Animated.View style={dropGhostStyle}>
          <MonoGhostGlyph size={92} fill="#0C0C0C" eyeFill="#0C0C0C" />
        </Animated.View>
      </View>

      {/* Phase 2b: Radial Black Circle Expansion */}
      <View style={s.centerAnchor} pointerEvents="none">
        <Animated.View style={[s.darkWipeCircle, darkWipeStyle]} />
      </View>

      {/* Phase 2c: Brief Inverted Off-White Smiling Ghost on Black Canvas */}
      <View style={s.centerAnchor} pointerEvents="none">
        <Animated.View style={invertedGhostStyle}>
          <MonoGhostGlyph size={92} fill="#EAEAEA" eyeFill="#0C0C0C" smile />
        </Animated.View>
      </View>

      {/* Phase 3: Beside Multi-Icon Mosaic Assembly + Camera Zoom-Out */}
      <View style={s.centerAnchor} pointerEvents="none">
        <Animated.View style={[s.mosaicCluster, mosaicCameraStyle]}>
          {MOSAIC_ICONS.map((spec, idx) => (
            <MosaicIcon key={`${spec.icon}-${idx}`} spec={spec} t={t} />
          ))}
        </Animated.View>
      </View>

      {/* Phase 4: Final Crisp Monochrome Brand Lockup — LEFT: B&W Icon, RIGHT: Jarvis */}
      <View style={s.centerAnchor} pointerEvents="none" testID="splash-reward-card">
        <View style={s.lockupRow}>
          <Animated.View style={lockupIconStyle}>
            <MonoGhostGlyph size={64} fill="#FFFFFF" eyeFill="#0C0C0C" />
          </Animated.View>
          <Animated.View style={lockupWordmarkStyle}>
            <Text style={s.wordmark}>Jarvis</Text>
          </Animated.View>
        </View>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  overlay: {
    zIndex: 90,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  topBar: {
    position: 'absolute',
    top: 14,
    left: 20,
    right: 20,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  skipPill: {
    paddingHorizontal: 12,
    height: 28,
    borderRadius: 999,
    backgroundColor: 'rgba(128, 128, 128, 0.18)',
    justifyContent: 'center',
  },
  skipTxt: {
    fontFamily: FONT_BODY,
    fontSize: 12,
    fontWeight: '500',
    color: '#A1A1AA',
  },
  centerAnchor: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  baselineMask: {
    width: 112,
    height: 68,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  baselineLayer: {
    position: 'absolute',
    bottom: 0,
  },
  darkWipeCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#0C0C0C',
  },
  mosaicCluster: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  mosaicNode: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  wordmark: {
    fontFamily: FONT_SERIF,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
});
