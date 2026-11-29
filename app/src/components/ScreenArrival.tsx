import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useReduceMotion } from '../talk/Drops';
import { ArrivalContext } from './ContentArrival';

/**
 * Zero-flash native-iOS-style tab container.
 * Keeps persistent screens mounted via absoluteFill and switches visibility
 * synchronously with zero opacity-0 gap frames (preventing gray flashes when returning to Home).
 */
export function ScreenArrival({ active, children }: { active: boolean; children: React.ReactNode }) {
  const reduced = useReduceMotion();

  return (
    <ArrivalContext.Provider value={{ active, reduceMotion: reduced }}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { opacity: active ? 1 : 0, zIndex: active ? 2 : 0 },
        ]}
        pointerEvents={active ? 'auto' : 'none'}
        accessibilityElementsHidden={!active}
        importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      >
        {children}
      </View>
    </ArrivalContext.Provider>
  );
}
