import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { Season } from './SeasonBackground';

const PALETTE: Record<Season, { primary: string; soft: string }> = {
  spring: { primary: '#34C759', soft: 'rgba(52, 199, 89, 0.16)' },
  summer: { primary: '#32ADE6', soft: 'rgba(50, 173, 230, 0.16)' },
  autumn: { primary: '#FF9500', soft: 'rgba(255, 149, 0, 0.16)' },
  winter: { primary: '#5856D6', soft: 'rgba(88, 86, 214, 0.15)' },
};

/** Subtle Apple Weather-inspired minimal emblem beside the greeting. */
export function SeasonIllustration({ season, size = 44 }: { season: Season; size?: number }) {
  const { primary, soft } = PALETTE[season];
  const d = Math.min(size, 48);
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="home-season-illustration"
      style={{ width: d, height: d, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={d} height={d} viewBox="0 0 48 48">
        <Circle cx="24" cy="24" r="22" fill={soft} />
        {season === 'spring' ? (
          <Path
            d="M24 33 V19 M24 25 C18 25 16 19 21 16 C24 14.5 24 20 24 25 Z M24 23 C30 23 32 17 27 14 C24 12.5 24 18 24 23 Z"
            fill="none"
            stroke={primary}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : season === 'summer' ? (
          <>
            <Circle cx="24" cy="24" r="6" fill="none" stroke={primary} strokeWidth="1.8" />
            <Path
              d="M24 13 V15.5 M24 32.5 V35 M13 24 H15.5 M32.5 24 H35 M16.3 16.3 L18.1 18.1 M29.9 29.9 L31.7 31.7 M31.7 16.3 L29.9 18.1 M18.1 29.9 L16.3 31.7"
              stroke={primary}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </>
        ) : season === 'autumn' ? (
          <Path
            d="M17 31 C19 22 25 16 32 16 C32 23 26 29 17 31 Z M16 32 L27 21"
            fill="none"
            stroke={primary}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <Path
            d="M24 14 V34 M15.3 19 L32.7 29 M32.7 19 L15.3 29"
            fill="none"
            stroke={primary}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        )}
      </Svg>
    </View>
  );
}
