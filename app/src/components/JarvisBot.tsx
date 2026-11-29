/**
 * JarvisBot — Minimalist illustrative companion bot inspired by Jenny Wen's "Bot Animation States":
 * - Pure flat warm terracotta (#D97757) cloud-bot silhouette — zero mouth/nose/cheek clutter
 * - Two pure white (#FFFFFF) expressive eyes + twin radial sparkle/motion ticks
 * - Expressive states:
 *   - idle: tall white pill eyes gliding softly to peek around + subtle dot-blink micro-contraction
 *   - thinking: curious rocking tilt + eyes shifting high + alternating asymmetric dot eyes (big/small)
 *   - happy: joyful white `^ ^` crescent arch eyes + popping twin radial sparkle ticks
 *   - listening: alert upright pill eyes + lively squash-and-stretch + rhythmic motion ticks
 *   - entrance: bouncy pop-up with curious side-to-side peek and happy sparkle flash
 */
import React, { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

export type BotMood = 'idle' | 'thinking' | 'happy' | 'listening' | 'entrance';

type EyeFrame =
  | { kind: 'pill'; dx: number; dy: number; h?: number }
  | { kind: 'dots'; dx: number; dy: number; rL: number; rR: number }
  | { kind: 'arch'; dx: number; dy: number };

const IDLE_FRAMES: EyeFrame[] = [
  { kind: 'pill', dx: 0, dy: 0, h: 12 },
  { kind: 'pill', dx: 3.2, dy: -2.2, h: 11 },
  { kind: 'dots', dx: 2.5, dy: -1.5, rL: 2.7, rR: 2.7 },
  { kind: 'pill', dx: 0, dy: 0, h: 12 },
  { kind: 'pill', dx: -3.2, dy: -1.8, h: 11 },
  { kind: 'dots', dx: 0, dy: 0, rL: 2.6, rR: 2.6 },
];

const THINKING_FRAMES: EyeFrame[] = [
  { kind: 'pill', dx: -3.5, dy: -3.5, h: 10 },
  { kind: 'dots', dx: 3.0, dy: -4.0, rL: 3.6, rR: 2.4 },
  { kind: 'pill', dx: 3.8, dy: -3.0, h: 10 },
  { kind: 'dots', dx: -2.8, dy: -3.8, rL: 2.4, rR: 3.6 },
];

const LISTENING_FRAMES: EyeFrame[] = [
  { kind: 'pill', dx: 0, dy: -1.5, h: 13.5 },
  { kind: 'pill', dx: 2.2, dy: -2.2, h: 12.5 },
  { kind: 'pill', dx: -2.2, dy: -2.2, h: 12.5 },
  { kind: 'dots', dx: 0, dy: -1.0, rL: 3.3, rR: 3.3 },
];

const ENTRANCE_FRAMES: EyeFrame[] = [
  { kind: 'pill', dx: -3.0, dy: -1.5, h: 12 },
  { kind: 'pill', dx: 3.0, dy: -1.5, h: 12 },
  { kind: 'arch', dx: 0, dy: -0.5 },
  { kind: 'pill', dx: 0, dy: 0, h: 12 },
];

type Props = {
  size?: number;
  mood?: BotMood;
  active?: boolean;
  reduceMotion?: boolean;
  pulse?: SharedValue<number>;
};

export const JarvisBot = memo(function JarvisBot({
  size = 56,
  mood = 'idle',
  active = true,
  reduceMotion = false,
  pulse,
}: Props) {
  const floatY = useSharedValue(mood === 'entrance' && !reduceMotion ? 20 : 0);
  const tilt = useSharedValue(0);
  const squashX = useSharedValue(1);
  const squashY = useSharedValue(1);
  const tickOp = useSharedValue(mood === 'happy' ? 1 : 0);
  const [frameIdx, setFrameIdx] = useState(0);

  // Cycle pure-white eye micro-expressions
  useEffect(() => {
    if (!active || reduceMotion || mood === 'happy') return;
    const ms = mood === 'thinking' ? 720 : mood === 'listening' ? 680 : mood === 'entrance' ? 850 : 1450;
    const id = setInterval(() => setFrameIdx((i) => (i + 1) % 120), ms);
    return () => clearInterval(id);
  }, [active, mood, reduceMotion]);

  // Body rocking, squash-and-stretch, and radial sparkle ticks
  useEffect(() => {
    cancelAnimation(floatY);
    cancelAnimation(tilt);
    cancelAnimation(squashX);
    cancelAnimation(squashY);
    cancelAnimation(tickOp);

    if (!active || reduceMotion) {
      floatY.set(0);
      tilt.set(0);
      squashX.set(1);
      squashY.set(1);
      tickOp.set(mood === 'happy' ? 1 : 0);
      return;
    }

    const sine = Easing.inOut(Easing.sin);

    if (mood === 'entrance') {
      floatY.set(20);
      floatY.set(
        withSequence(
          withSpring(-5, { damping: 11, stiffness: 165 }),
          withRepeat(withSequence(withTiming(-3, { duration: 1150, easing: sine }), withTiming(2.5, { duration: 1150, easing: sine })), -1, true),
        ),
      );
      tilt.set(
        withSequence(
          withTiming(-9, { duration: 220, easing: sine }),
          withTiming(9, { duration: 260, easing: sine }),
          withRepeat(withSequence(withTiming(-5, { duration: 1300, easing: sine }), withTiming(5, { duration: 1300, easing: sine })), -1, true),
        ),
      );
      tickOp.set(
        withRepeat(
          withSequence(withTiming(0, { duration: 1200 }), withTiming(1, { duration: 180 }), withTiming(1, { duration: 520 }), withTiming(0, { duration: 220 })),
          -1,
          false,
        ),
      );
    } else if (mood === 'thinking') {
      tilt.set(
        withRepeat(
          withSequence(withTiming(-9, { duration: 850, easing: sine }), withTiming(9, { duration: 850, easing: sine })),
          -1,
          true,
        ),
      );
      squashX.set(
        withRepeat(
          withSequence(withTiming(1.05, { duration: 850, easing: sine }), withTiming(0.96, { duration: 850, easing: sine })),
          -1,
          true,
        ),
      );
      squashY.set(
        withRepeat(
          withSequence(withTiming(0.95, { duration: 850, easing: sine }), withTiming(1.05, { duration: 850, easing: sine })),
          -1,
          true,
        ),
      );
      tickOp.set(
        withRepeat(
          withSequence(withTiming(1, { duration: 360 }), withTiming(0.15, { duration: 480 })),
          -1,
          true,
        ),
      );
    } else if (mood === 'happy') {
      floatY.set(
        withRepeat(
          withSequence(withSpring(-5, { damping: 10, stiffness: 190 }), withTiming(1, { duration: 480, easing: sine })),
          -1,
          true,
        ),
      );
      tilt.set(
        withRepeat(
          withSequence(withTiming(-6, { duration: 580, easing: sine }), withTiming(6, { duration: 580, easing: sine })),
          -1,
          true,
        ),
      );
      tickOp.set(
        withRepeat(
          withSequence(withTiming(1, { duration: 220 }), withTiming(0.3, { duration: 380 })),
          -1,
          true,
        ),
      );
    } else if (mood === 'listening') {
      squashX.set(
        withRepeat(
          withSequence(withTiming(1.06, { duration: 520, easing: sine }), withTiming(0.95, { duration: 520, easing: sine })),
          -1,
          true,
        ),
      );
      squashY.set(
        withRepeat(
          withSequence(withTiming(0.94, { duration: 520, easing: sine }), withTiming(1.06, { duration: 520, easing: sine })),
          -1,
          true,
        ),
      );
      tickOp.set(
        withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0, { duration: 420 })), -1, true),
      );
    } else {
      // Calm idle sway
      floatY.set(
        withRepeat(
          withSequence(withTiming(-2.8, { duration: 1600, easing: sine }), withTiming(2.2, { duration: 1600, easing: sine })),
          -1,
          true,
        ),
      );
      tilt.set(
        withRepeat(
          withSequence(withTiming(4.5, { duration: 2100, easing: sine }), withTiming(-4.5, { duration: 2100, easing: sine })),
          -1,
          true,
        ),
      );
      tickOp.set(0);
    }

    return () => {
      cancelAnimation(floatY);
      cancelAnimation(tilt);
      cancelAnimation(squashX);
      cancelAnimation(squashY);
      cancelAnimation(tickOp);
    };
  }, [active, mood, reduceMotion, floatY, tilt, squashX, squashY, tickOp]);

  const bodyStyle = useAnimatedStyle(() => {
    const p = pulse ? pulse.get() * 0.08 : 0;
    return {
      transform: [
        { translateY: floatY.get() },
        { rotate: `${tilt.get()}deg` },
        { scaleX: squashX.get() + p },
        { scaleY: squashY.get() + p },
      ],
    };
  });

  const ticksStyle = useAnimatedStyle(() => ({
    opacity: tickOp.get(),
    transform: [{ scale: 0.85 + tickOp.get() * 0.18 }],
  }));

  let eye: EyeFrame;
  if (mood === 'happy') {
    eye = { kind: 'arch', dx: 0, dy: 0 };
  } else if (mood === 'thinking') {
    eye = THINKING_FRAMES[frameIdx % THINKING_FRAMES.length];
  } else if (mood === 'listening') {
    eye = LISTENING_FRAMES[frameIdx % LISTENING_FRAMES.length];
  } else if (mood === 'entrance') {
    eye = ENTRANCE_FRAMES[frameIdx % ENTRANCE_FRAMES.length];
  } else {
    eye = IDLE_FRAMES[frameIdx % IDLE_FRAMES.length];
  }

  return (
    <View
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="agent-orb-body"
    >
      {/* Twin radial motion/sparkle ticks popping out on the upper-right (Jenny Wen signature) */}
      <Animated.View style={[{ position: 'absolute', width: size, height: size }, ticksStyle]}>
        <Svg width={size} height={size} viewBox="0 0 72 72">
          <G stroke="#D97757" strokeWidth="3.2" strokeLinecap="round">
            <Line x1="59" y1="15" x2="66" y2="10" />
            <Line x1="62" y1="24" x2="69" y2="23" />
          </G>
        </Svg>
      </Animated.View>

      <Animated.View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, bodyStyle]}>
        <Svg width={size} height={size} viewBox="0 0 72 72">
          {/* Pure Flat Warm Terracotta Cloud-Bot Silhouette */}
          <Path
            d="M36 11 C21.5 11 13 21.5 13 35.5 L13 54.5 C13 57.5 16.5 58.8 18.8 56.8 C21.2 54.6 24.4 54.6 26.8 56.8 C29.2 59.0 32.4 59.0 34.8 56.8 C35.5 56.2 36.5 56.2 37.2 56.8 C39.6 59.0 42.8 59.0 45.2 56.8 C47.6 54.6 50.8 54.6 53.2 56.8 C55.5 58.8 59 57.5 59 54.5 L59 35.5 C59 21.5 50.5 11 36 11 Z"
            fill="#D97757"
          />

          {/* Pure White Expressive Eyes (No mouth, no nose, no cheeks) */}
          <G transform={`translate(${eye.dx}, ${eye.dy})`}>
            {eye.kind === 'arch' ? (
              <>
                <Path d="M23 36 Q27.5 29.5 32 36" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
                <Path d="M40 36 Q44.5 29.5 49 36" fill="none" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
              </>
            ) : eye.kind === 'dots' ? (
              <>
                <Circle cx="27.5" cy="34" r={eye.rL} fill="#FFFFFF" />
                <Circle cx="44.5" cy="34" r={eye.rR} fill="#FFFFFF" />
              </>
            ) : (
              <>
                <Rect x="24.5" y={34 - (eye.h ?? 12) / 2} width="6" height={eye.h ?? 12} rx="3" fill="#FFFFFF" />
                <Rect x="41.5" y={34 - (eye.h ?? 12) / 2} width="6" height={eye.h ?? 12} rx="3" fill="#FFFFFF" />
              </>
            )}
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
});
