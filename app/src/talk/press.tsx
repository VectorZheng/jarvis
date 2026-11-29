import React from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { hap } from './haptics';

type HapKind = 'light' | 'soft' | 'medium' | 'selection' | 'success' | 'warning' | false;

/** Minimalist Apple press & hover visual: subtle scale + opacity transition, no harsh flashes. */
export function pressVisual(pressed: boolean, hovered: boolean, opts?: { opacity?: number; scale?: number }): ViewStyle {
  const base: ViewStyle = Platform.OS === 'web'
    ? ({ transitionProperty: 'transform, opacity, background-color, border-color', transitionDuration: '150ms', transitionTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)', cursor: 'pointer' } as unknown as ViewStyle)
    : {};
  if (pressed) {
    return {
      ...base,
      opacity: opts?.opacity ?? 0.65,
      transform: [{ scale: opts?.scale ?? 0.97 }],
    };
  }
  if (hovered) {
    return {
      ...base,
      opacity: 0.92,
      transform: [{ scale: 1.01 }],
    };
  }
  return base;
}

function fire(kind: HapKind) {
  if (!kind) return;
  if (kind === 'light') hap.light();
  else if (kind === 'soft') hap.soft();
  else if (kind === 'medium') hap.medium();
  else if (kind === 'selection') hap.selection();
  else if (kind === 'success') hap.success();
  else if (kind === 'warning') hap.warning();
}

type TapProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  /** Haptic on press-in (feels immediate). Default selection for toolbar taps. */
  feedback?: HapKind;
  /** Opacity when pressed (default 0.55). Set 1 to disable fade. */
  pressOpacity?: number;
  /** Scale when pressed (default 0.96). Set 1 to disable. */
  pressScale?: number;
};

/**
 * Pressable with Apple-minimal press visual + optional haptic.
 * Use for chips, rows, send/mic, sheet actions.
 */
export function Tap({
  feedback = 'selection',
  pressOpacity = 0.55,
  pressScale = 0.96,
  onPress,
  onPressIn,
  style,
  children,
  disabled,
  ...rest
}: TapProps) {
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled && feedback) fire(feedback);
        onPressIn?.(e);
      }}
      onPress={onPress}
      style={(state) => {
        const hovered = Boolean((state as { hovered?: boolean }).hovered);
        const user = typeof style === 'function' ? style(state) : style;
        return [
          user,
          !disabled && pressVisual(state.pressed, hovered, { opacity: pressOpacity, scale: pressScale }),
        ];
      }}
    >
      {children}
    </Pressable>
  );
}
