import React, { memo } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { JarvisBot, type BotMood } from '../components/JarvisBot';

type Props = {
  size: number;
  active: boolean;
  reduceMotion: boolean;
  pulse?: SharedValue<number>;
  mood?: BotMood;
};

/**
 * Unified Jarvis companion character across Home, Floating HUD, Voice, and Splash.
 * Delegates to JarvisBot so every screen shares the same warm, expressive cloud-ghost mascot.
 */
export const VoiceBubble = memo(function VoiceBubble({ size, active, reduceMotion, pulse, mood = 'idle' }: Props) {
  return <JarvisBot size={size} mood={mood} active={active} reduceMotion={reduceMotion} pulse={pulse} />;
});
