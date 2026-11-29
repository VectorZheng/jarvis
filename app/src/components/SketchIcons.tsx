/**
 * SketchIcons — Beside-inspired hand-drawn monoline outline icon set.
 * Pure 2D flat line art, uniform medium-bold rounded strokes, slightly organic playful geometry,
 * zero heavy containers, zero gradients, zero shadows.
 */
import React, { memo } from 'react';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';

export type SketchIconName =
  | 'talk'
  | 'today'
  | 'team'
  | 'habits'
  | 'me'
  | 'sleep'
  | 'fitness'
  | 'diet'
  | 'ledger'
  | 'hydration'
  | 'walk'
  | 'schedule'
  | 'focus'
  | 'heart'
  | 'mic'
  | 'sparkles'
  | 'coffee'
  | 'bell'
  | 'sun'
  | 'cloud'
  | 'check'
  | 'send'
  | 'plus'
  | 'key'
  | 'window'
  | 'eye'
  | 'refresh'
  | 'clock';

type Props = {
  name: SketchIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

export const SketchIcon = memo(function SketchIcon({
  name,
  size = 20,
  color = '#F3EFE8',
  strokeWidth = 2.15,
}: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <G stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {name === 'talk' && (
          <>
            <Path d="M4.5 11.8 C4.5 7.4 8 4.5 12.2 4.5 C16.6 4.5 19.8 7.5 19.8 11.6 C19.8 15.8 16.5 18.6 12.1 18.6 C10.6 18.6 9.3 18.3 8.1 17.7 L4.6 19.4 L5.5 15.8 C4.8 14.6 4.5 13.3 4.5 11.8 Z" />
            <Circle cx="9.6" cy="11.6" r="0.9" fill={color} stroke="none" />
            <Circle cx="12.3" cy="11.6" r="0.9" fill={color} stroke="none" />
            <Circle cx="15.0" cy="11.6" r="0.9" fill={color} stroke="none" />
          </>
        )}

        {(name === 'today' || name === 'schedule') && (
          <>
            <Rect x="4.2" y="5.6" width="15.6" height="14.2" rx="3.4" />
            <Line x1="8.4" y1="3.6" x2="8.4" y2="7.2" />
            <Line x1="15.6" y1="3.6" x2="15.6" y2="7.2" />
            <Line x1="4.6" y1="10.2" x2="19.4" y2="10.2" />
            <Path d="M9 14.8 L11.1 16.8 L15.4 12.9" />
          </>
        )}

        {name === 'team' && (
          <>
            <Circle cx="9.2" cy="8.4" r="2.9" />
            <Path d="M4.2 18.8 C4.5 15.2 6.6 13.8 9.2 13.8 C11.8 13.8 13.9 15.2 14.2 18.8" />
            <Circle cx="16.2" cy="9.4" r="2.2" />
            <Path d="M15.4 14.2 C17.5 14.4 19.2 15.7 19.6 18.6" />
          </>
        )}

        {name === 'habits' && (
          <>
            <Path d="M6.8 4.4 C6.8 4 7.4 3.8 12 3.8 C16.6 3.8 17.2 4 17.2 4.4 L17.2 19.8 L12 16.3 L6.8 19.8 Z" />
            <Path d="M12 8.2 L12 12.2 M10 10.2 L14 10.2" />
          </>
        )}

        {name === 'me' && (
          <>
            <Circle cx="12" cy="8.4" r="3.4" />
            <Path d="M5.4 19.4 C6.2 15.4 8.7 13.9 12 13.9 C15.3 13.9 17.8 15.4 18.6 19.4" />
          </>
        )}

        {name === 'sleep' && (
          <>
            <Path d="M17.8 14.6 C16.7 15.1 15.4 15.3 14.1 15.1 C10.4 14.5 7.9 11.1 8.5 7.4 C8.7 6.1 9.3 5 10.1 4.1 C6.6 4.7 4.1 7.9 4.5 11.6 C5 16 8.9 19.3 13.4 18.9 C15.4 18.7 17 17.7 18.2 16.3" />
            <Path d="M15.6 5.4 L18.4 5.4 L15.8 8.6 L18.6 8.6" />
          </>
        )}

        {name === 'fitness' && (
          <>
            <Line x1="6.8" y1="12" x2="17.2" y2="12" />
            <Rect x="4.2" y="8.2" width="2.8" height="7.6" rx="1.2" />
            <Rect x="17" y="8.2" width="2.8" height="7.6" rx="1.2" />
            <Line x1="2.8" y1="10.2" x2="2.8" y2="13.8" />
            <Line x1="21.2" y1="10.2" x2="21.2" y2="13.8" />
          </>
        )}

        {name === 'diet' && (
          <>
            <Path d="M4.2 12.2 L19.8 12.2 C19.4 16.5 16.2 19.2 12 19.2 C7.8 19.2 4.6 16.5 4.2 12.2 Z" />
            <Path d="M8.6 8.6 C8.4 7.2 9.4 6.6 9.2 5.2" />
            <Path d="M12.2 8.4 C12 7 13 6.4 12.8 4.8" />
            <Path d="M15.6 8.6 C15.4 7.2 16.4 6.6 16.2 5.2" />
          </>
        )}

        {name === 'ledger' && (
          <>
            <Path d="M4.4 7.8 C4.4 6.3 5.6 5.4 7 5.4 L17.6 5.4 C18.8 5.4 19.6 6.2 19.6 7.4 L19.6 17 C19.6 18.2 18.7 19 17.4 19 L7 19 C5.4 19 4.4 18 4.4 16.5 Z" />
            <Path d="M14.8 11.4 L19.6 11.4 L19.6 14.8 L14.8 14.8 C13.9 14.8 13.2 14.1 13.2 13.1 C13.2 12.1 13.9 11.4 14.8 11.4 Z" />
            <Circle cx="15.4" cy="13.1" r="0.7" fill={color} stroke="none" />
          </>
        )}

        {name === 'hydration' && (
          <>
            <Path d="M12 4.2 C12 4.2 6.2 10.6 6.2 14.4 C6.2 17.6 8.8 19.8 12 19.8 C15.2 19.8 17.8 17.6 17.8 14.4 C17.8 10.6 12 4.2 12 4.2 Z" />
            <Path d="M9.4 14.8 C9.5 16.1 10.4 16.9 11.6 17.1" />
          </>
        )}

        {name === 'walk' && (
          <>
            <Circle cx="13.4" cy="5.4" r="1.9" />
            <Path d="M12.2 9.4 L10.2 14.2 L7.6 18.8" />
            <Path d="M12.2 10.4 L15.2 13.6 L15.6 18.8" />
            <Path d="M8.6 10.8 L12.4 9.6 L16.2 10.6" />
          </>
        )}

        {(name === 'focus' || name === 'clock') && (
          <>
            <Circle cx="12" cy="12.2" r="7.8" />
            <Path d="M12 8.2 L12 12.4 L15.2 14.2" />
          </>
        )}

        {name === 'heart' && (
          <Path d="M12 19.2 C12 19.2 4.6 14.4 4.6 9.3 C4.6 6.8 6.5 5 8.8 5 C10.3 5 11.4 5.8 12 6.9 C12.6 5.8 13.7 5 15.2 5 C17.5 5 19.4 6.8 19.4 9.3 C19.4 14.4 12 19.2 12 19.2 Z" />
        )}

        {name === 'mic' && (
          <>
            <Rect x="9" y="4.2" width="6" height="9.6" rx="3" />
            <Path d="M6.2 11.6 C6.2 14.9 8.8 17.2 12 17.2 C15.2 17.2 17.8 14.9 17.8 11.6" />
            <Line x1="12" y1="17.2" x2="12" y2="20" />
            <Line x1="9.2" y1="20" x2="14.8" y2="20" />
          </>
        )}

        {name === 'sparkles' && (
          <>
            <Path d="M12 4.2 C12.4 8.6 14 10.2 18.6 10.8 C14 11.4 12.4 13 12 17.4 C11.6 13 10 11.4 5.4 10.8 C10 10.2 11.6 8.6 12 4.2 Z" />
            <Path d="M17.8 15.8 L17.8 19.4 M16 17.6 L19.6 17.6" />
          </>
        )}

        {name === 'coffee' && (
          <>
            <Path d="M5 9.6 L15.4 9.6 L14.6 17.2 C14.4 18.4 13.4 19.2 12.2 19.2 L8.2 19.2 C7 19.2 6 18.4 5.8 17.2 Z" />
            <Path d="M15.4 11.2 L17.4 11.2 C18.6 11.2 19.4 12.1 19.4 13.2 C19.4 14.4 18.5 15.3 17.3 15.3 L15" />
            <Path d="M8.4 6.6 C8.4 5.6 9.2 5.2 9 4.4 M11.8 6.6 C11.8 5.6 12.6 5.2 12.4 4.4" />
          </>
        )}

        {name === 'bell' && (
          <>
            <Path d="M6.4 15.6 L17.6 15.6 C16.8 14.2 16.5 12.8 16.5 10.2 C16.5 7.4 14.6 5.4 12 5.4 C9.4 5.4 7.5 7.4 7.5 10.2 C7.5 12.8 7.2 14.2 6.4 15.6 Z" />
            <Path d="M10.2 18.4 C10.7 19.2 11.3 19.6 12 19.6 C12.7 19.6 13.3 19.2 13.8 18.4" />
          </>
        )}

        {name === 'sun' && (
          <>
            <Circle cx="12" cy="12" r="4.1" />
            <Path d="M12 4.2 L12 5.6 M12 18.4 L12 19.8 M4.2 12 L5.6 12 M18.4 12 L19.8 12 M6.6 6.6 L7.6 7.6 M16.4 16.4 L17.4 17.4 M17.4 6.6 L16.4 7.6 M7.6 16.4 L6.6 17.4" />
          </>
        )}

        {name === 'cloud' && (
          <Path d="M7.6 17.6 L16.6 17.6 C18.7 17.6 20 16.2 20 14.3 C20 12.6 18.8 11.3 17.1 11.1 C16.6 8.3 14.3 6.4 11.5 6.4 C8.8 6.4 6.7 8.3 6.3 10.9 C4.8 11.4 3.8 12.7 3.8 14.3 C3.8 16.2 5.3 17.6 7.6 17.6 Z" />
        )}

        {name === 'check' && <Path d="M5.4 12.6 L10 17.2 L18.8 7.4" />}
        {name === 'send' && <Path d="M12 18.6 L12 5.6 M7 10.4 L12 5.4 L17 10.4" />}
        {name === 'plus' && <Path d="M12 5.6 L12 18.4 M5.6 12 L18.4 12" />}
        {name === 'key' && (
          <>
            <Circle cx="8.6" cy="12" r="3.6" />
            <Path d="M12.2 12 L19.6 12 M16.6 12 L16.6 15 M19.2 12 L19.2 14.4" />
          </>
        )}
        {name === 'window' && (
          <>
            <Rect x="4.2" y="5.2" width="15.6" height="13.6" rx="3" />
            <Line x1="4.5" y1="9.6" x2="19.5" y2="9.6" />
            <Circle cx="7.4" cy="7.4" r="0.6" fill={color} stroke="none" />
            <Circle cx="9.8" cy="7.4" r="0.6" fill={color} stroke="none" />
          </>
        )}
        {name === 'eye' && (
          <>
            <Path d="M3.8 12 C5.6 8.4 8.6 6.8 12 6.8 C15.4 6.8 18.4 8.4 20.2 12 C18.4 15.6 15.4 17.2 12 17.2 C8.6 17.2 5.6 15.6 3.8 12 Z" />
            <Circle cx="12" cy="12" r="2.4" />
          </>
        )}
        {name === 'refresh' && (
          <>
            <Path d="M18.6 11.4 C18.2 7.8 15.2 5.2 11.6 5.4 C8.2 5.6 5.6 8.3 5.4 11.8 C5.2 15.6 8.3 18.8 12.1 18.8 C14.5 18.8 16.6 17.6 17.8 15.8" />
            <Path d="M16 7.8 L18.8 11.6 L20.4 7.6" />
          </>
        )}
      </G>
    </Svg>
  );
});

export function roleToSketchName(id: string): SketchIconName {
  switch (id) {
    case 'fitness':
    case 'train':
      return 'fitness';
    case 'diet':
    case 'dinner':
      return 'diet';
    case 'recovery':
    case 'sleep':
      return 'sleep';
    case 'ledger':
    case 'budget':
      return 'ledger';
    case 'hydration':
      return 'hydration';
    case 'walk':
      return 'walk';
    case 'schedule':
      return 'schedule';
    case 'focus':
      return 'focus';
    default:
      return 'sparkles';
  }
}
