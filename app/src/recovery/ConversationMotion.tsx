import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { VoiceBubble } from '../agent/VoiceBubble';
import { useReduceMotion } from '../talk/Drops';

export type GlassTarget = React.RefObject<View | null>;
export const ConversationGlassContext = createContext<GlassTarget | undefined>(undefined);

/**
 * Smooth Apple-glass surface for bubbles, cards, and floating controls.
 * Avoids heavy Web CSS backdrop-filter thrashing on animated list items.
 */
export function FlowSurface({
  children,
  style,
  delay = 0,
  testID,
  blurTarget,
  animate = true,
  blurIntensity = 40,
  tone = 'dark',
}: {
  children: React.ReactNode;
  style?: React.ComponentProps<typeof View>['style'];
  delay?: number;
  testID?: string;
  blurTarget?: GlassTarget;
  animate?: boolean;
  blurIntensity?: number;
  tone?: 'light' | 'dark';
}) {
  const reduced = useReduceMotion();
  const inheritedTarget = useContext(ConversationGlassContext);
  const target = blurTarget || inheritedTarget;
  const dark = tone === 'dark';
  // On Web, nested expo-blur BlurView inside rounded/overflow-hidden surfaces causes
  // browser compositors to blur sibling TextInput layers and leak rectangular blur halos.
  const useNativeBlur = Platform.OS !== 'web';

  return (
    <Animated.View
      testID={testID}
      style={[s.surface, dark && s.darkSurface, style]}
      entering={reduced || !animate ? undefined : FadeIn.duration(200).delay(Math.min(delay, 120))}
    >
      {useNativeBlur ? (
        <BlurView
          pointerEvents="none"
          blurTarget={target}
          blurMethod={target ? 'dimezisBlurViewSdk31Plus' : 'none'}
          intensity={blurIntensity}
          tint={dark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <LinearGradient
        pointerEvents="none"
        colors={
          dark
            ? ['rgba(255,255,255,0.05)', 'rgba(255,255,255,0.00)', 'rgba(0,0,0,0.12)']
            : ['rgba(255,255,255,0.65)', 'rgba(255,255,255,0.35)', 'rgba(244,246,252,0.50)']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </Animated.View>
  );
}

/** Smooth actual arriving chunks; never fabricate text while waiting for the model. */
export function FlowText({ text, streaming, style }: { text: string; streaming?: boolean; style?: React.ComponentProps<typeof Text>['style'] }) {
  const reduced = useReduceMotion();
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (!streaming || reduced) return;
    const timer = setInterval(() => setShown((previous) => {
      if (!text.startsWith(previous)) return text;
      const old = Array.from(previous);
      const goal = Array.from(text);
      return goal.slice(0, old.length + Math.max(2, Math.ceil((goal.length - old.length) / 4))).join('');
    }), 32);
    return () => clearInterval(timer);
  }, [text, streaming, reduced]);
  return <Text style={style}>{streaming && !reduced ? shown : text}</Text>;
}

export function ConversationOrb({ active }: { active: boolean; input?: string }) {
  const reduced = useReduceMotion();
  return (
    <View
      style={s.orbSpace}
      testID={active ? 'conversation-orb-active' : 'conversation-orb'}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <VoiceBubble size={30} mood={active ? 'thinking' : 'idle'} active={active} reduceMotion={reduced} />
    </View>
  );
}

const s = StyleSheet.create({
  surface: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: Platform.OS === 'android' ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.78)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(60, 60, 67, 0.10)',
  },
  darkSurface: {
    backgroundColor: 'rgba(28, 28, 32, 0.86)',
    borderColor: 'rgba(255, 255, 255, 0.11)',
  },
  orbSpace: { width: 42, height: 42, justifyContent: 'center', alignItems: 'center' },
  orb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.85)',
  },
  halo: { position: 'absolute', width: 38, height: 38, borderRadius: 19, backgroundColor: '#818CF8' },
  glint: {
    position: 'absolute',
    top: 3,
    left: 5,
    width: 10,
    height: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.72)',
    transform: [{ rotate: '-25deg' }],
  },
});
