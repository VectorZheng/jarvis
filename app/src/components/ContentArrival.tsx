import React, { createContext, useContext, useEffect, useRef } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

export const ArrivalContext = createContext({ active: true, reduceMotion: false });

/**
 * Crisp Apple-style entrance animation that plays once when a screen first becomes visible,
 * rather than resetting to 0 and lagging on every subsequent tab switch.
 */
export function ContentArrival({
  children,
  delay = 0,
  active,
  reduceMotion,
  style,
  testID,
}: {
  children: React.ReactNode;
  delay?: number;
  active?: boolean;
  reduceMotion?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const screen = useContext(ArrivalContext);
  const visible = active ?? screen.active;
  const reduced = reduceMotion ?? screen.reduceMotion;
  const hasPlayed = useRef(reduced || false);
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      hasPlayed.current = true;
      progress.set(1);
      return;
    }
    if (!visible) return;
    if (hasPlayed.current) {
      progress.set(1);
      return;
    }
    hasPlayed.current = true;
    progress.set(
      withDelay(
        Math.min(delay, 220),
        withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
      ),
    );
    return () => {
      if (!hasPlayed.current) cancelAnimation(progress);
    };
  }, [visible, reduced, delay, progress]);

  const motion = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: reduced ? 0 : (1 - progress.get()) * 8 }],
  }));

  return (
    <Animated.View testID={testID} style={[style, motion]}>
      {children}
    </Animated.View>
  );
}
