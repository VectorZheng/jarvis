/**
 * CouncilCapsule — Inspired by Sasha's "Stock Gift Capsule" choreography,
 * adapted to Jarvis's warm Claude editorial style:
 *   1) Open glass capsule dome + floating status pill ("正在召集秘书团… | 0/N")
 *   2) Specialist role coins drop sequentially & stack with slight organic tilt (1/N -> N/N)
 *   3) Upper glass dome lowers & seals onto the warm terracotta rim
 *   4) Sealed capsule settles as the centerpiece above a perforated ticket-stub summary card
 */
import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';
import { VoiceBubble } from '../agent/VoiceBubble';
import { useReduceMotion } from '../talk/Drops';
import { FONT_BODY, FONT_SERIF, rolePalette, useAppTheme } from '../theme/tokens';
import { roleIcon } from '../types';

export type CapsuleRole = {
  id: string;
  label: string;
  note: string;
};

function Coin({
  role,
  index,
  total,
  dropped,
  reduceMotion,
  isDark,
}: {
  role: CapsuleRole;
  index: number;
  total: number;
  dropped: boolean;
  reduceMotion: boolean;
  isDark: boolean;
}) {
  const pal = rolePalette(role.id, false, isDark);
  const y = useSharedValue(reduceMotion ? 0 : -110);
  const op = useSharedValue(reduceMotion ? 1 : 0);
  const rot = useSharedValue(reduceMotion ? 0 : (index % 2 === 0 ? -18 : 18));

  const targetTilt = (index % 2 === 0 ? -1 : 1) * (3 + (index % 3) * 2);
  const targetOffsetX = (index % 2 === 0 ? -1 : 1) * (index === 0 ? 0 : 4);
  // Stack from bottom upward inside the cup
  const bottomPos = 12 + index * 19;

  useEffect(() => {
    if (!dropped) return;
    if (reduceMotion) {
      y.value = 0;
      op.value = 1;
      rot.value = targetTilt;
      return;
    }
    op.value = withTiming(1, { duration: 180 });
    y.value = withSpring(0, { damping: 14, stiffness: 170, mass: 0.85 });
    rot.value = withSpring(targetTilt, { damping: 15, stiffness: 140 });
  }, [dropped, reduceMotion, y, op, rot, targetTilt]);

  const anim = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [
      { translateX: targetOffsetX },
      { translateY: y.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        s.coin,
        {
          bottom: bottomPos,
          zIndex: index + 2,
          backgroundColor: pal.fg,
          borderColor: isDark ? 'rgba(243, 239, 232, 0.45)' : 'rgba(255, 255, 255, 0.88)',
        },
        anim,
      ]}
      accessibilityLabel={`${role.label} (${index + 1}/${total})`}
    >
      <MaterialCommunityIcons name={roleIcon(role.id) as never} size={15} color="#FFFFFF" />
      <Text style={s.coinLabel} numberOfLines={1}>{role.label.replace(/秘书$/, '')}</Text>
    </Animated.View>
  );
}

export function CouncilCapsule({
  roles,
  phase,
  headline,
  vetoCount = 0,
  onSealed,
}: {
  roles: CapsuleRole[];
  phase: 'discussing' | 'sealed';
  headline?: string;
  vetoCount?: number;
  onSealed?: () => void;
}) {
  const { isDark, colors } = useAppTheme();
  const rm = useReduceMotion();
  const [step, setStep] = useState(phase === 'sealed' ? roles.length : 0);
  const [isSealed, setIsSealed] = useState(phase === 'sealed');

  const lidY = useSharedValue(phase === 'sealed' ? 0 : -34);
  const capsuleScale = useSharedValue(1);

  useEffect(() => {
    if (phase === 'sealed') {
      lidY.value = rm ? 0 : withSpring(0, { damping: 18, stiffness: 200 });
      return;
    }
    if (rm) {
      lidY.value = 0;
      const t = setTimeout(() => {
        setStep(roles.length);
        setIsSealed(true);
        onSealed?.();
      }, 0);
      return () => clearTimeout(t);
    }

    lidY.value = -34;
    const timers: ReturnType<typeof setTimeout>[] = [
      setTimeout(() => {
        setStep(0);
        setIsSealed(false);
      }, 0),
    ];
    const interval = 380;
    roles.forEach((_, idx) => {
      timers.push(setTimeout(() => setStep(idx + 1), 260 + idx * interval));
    });

    const sealAt = 260 + roles.length * interval + 220;
    timers.push(
      setTimeout(() => {
        setIsSealed(true);
        lidY.value = withSpring(0, { damping: 16, stiffness: 210 });
        capsuleScale.value = withDelay(
          90,
          withSequence(
            withTiming(1.04, { duration: 120, easing: Easing.out(Easing.quad) }),
            withSpring(1, { damping: 16, stiffness: 200 }),
          ),
        );
      }, sealAt),
    );
    timers.push(setTimeout(() => { onSealed?.(); }, sealAt + 420));

    return () => timers.forEach(clearTimeout);
  }, [phase, roles, rm, lidY, capsuleScale, onSealed]);

  const effectiveStep = phase === 'sealed' ? roles.length : step;
  const effectiveSealed = phase === 'sealed' ? true : isSealed;

  const lidStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lidY.value }],
  }));

  const bodyScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: capsuleScale.value }],
  }));

  const activeRole = effectiveStep > 0 ? roles[Math.min(effectiveStep - 1, roles.length - 1)] : null;
  const activePal = activeRole ? rolePalette(activeRole.id, false, isDark) : null;
  const rimColor = isDark ? '#D97757' : '#C96442';
  const glassStroke = isDark ? 'rgba(243, 239, 232, 0.24)' : 'rgba(62, 54, 46, 0.16)';

  return (
    <View style={s.wrap} testID="council-capsule">
      {/* 3D Warm Glass Capsule Stage */}
      <Animated.View style={[s.stage, bodyScaleStyle]}>
        {/* Upper Glass Dome Lid */}
        <Animated.View style={[s.lidWrap, lidStyle]} pointerEvents="none">
          <Svg width={104} height={52} viewBox="0 0 104 52">
            <Defs>
              <SvgGradient id="lidGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor={isDark ? '#F3EFE8' : '#FFFFFF'} stopOpacity={isDark ? '0.20' : '0.85'} />
                <Stop offset="55%" stopColor={isDark ? '#D97757' : '#EFEAE1'} stopOpacity={isDark ? '0.08' : '0.35'} />
                <Stop offset="100%" stopColor={isDark ? '#F3EFE8' : '#FFFFFF'} stopOpacity={isDark ? '0.14' : '0.65'} />
              </SvgGradient>
            </Defs>
            <Path
              d="M8 50 L8 42 C8 18 24 4 52 4 C80 4 96 18 96 42 L96 50 Z"
              fill="url(#lidGrad)"
              stroke={glassStroke}
              strokeWidth="1.5"
            />
            {/* Specular vertical highlight */}
            <Path
              d="M22 44 C22 24 30 14 42 12"
              fill="none"
              stroke={isDark ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.92)'}
              strokeWidth="3"
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>

        {/* Lower Glass Cup + Stacked Role Coins */}
        <View style={s.cupWrap}>
          {/* Metallic Terracotta Sealing Rim */}
          <View style={[s.rim, { backgroundColor: rimColor }]} />

          {/* Coins Drop & Stack Inside */}
          <View style={s.coinChamber}>
            {roles.map((r, idx) => (
              <Coin
                key={r.id}
                role={r}
                index={idx}
                total={roles.length}
                dropped={effectiveStep > idx}
                reduceMotion={rm}
                isDark={isDark}
              />
            ))}
          </View>

          {/* Translucent Glass Cup Overlay */}
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width={104} height={96} viewBox="0 0 104 96">
              <Defs>
                <SvgGradient id="cupGrad" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0%" stopColor={isDark ? '#FFFFFF' : '#FFFFFF'} stopOpacity={isDark ? '0.16' : '0.58'} />
                  <Stop offset="45%" stopColor={isDark ? '#F3EFE8' : '#FAF8F4'} stopOpacity="0.04" />
                  <Stop offset="100%" stopColor={isDark ? '#FFFFFF' : '#FFFFFF'} stopOpacity={isDark ? '0.14' : '0.45'} />
                </SvgGradient>
              </Defs>
              <Path
                d="M8 4 L96 4 L96 54 C96 78 80 92 52 92 C24 92 8 78 8 54 Z"
                fill="url(#cupGrad)"
                stroke={glassStroke}
                strokeWidth="1.5"
              />
              <Rect x="20" y="14" width="3.5" height="44" rx="2" fill={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.75)'} />
            </Svg>
          </View>
        </View>

        {/* Soft Floor Shadow Reflection */}
        <View
          style={[
            s.floorShadow,
            { backgroundColor: isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(62, 54, 46, 0.12)' },
          ]}
        />
      </Animated.View>

      {/* Bottom Floating Status Pill (while discussing) OR Sealed Ticket Header */}
      {phase === 'discussing' ? (
        <View
          style={[
            s.statusPill,
            {
              backgroundColor: isDark ? '#2C2A26' : '#26231F',
              borderColor: isDark ? 'rgba(243,239,232,0.14)' : 'rgba(38,35,31,0.15)',
            },
          ]}
        >
          {activeRole && activePal ? (
            <View style={[s.pillIcon, { backgroundColor: activePal.fg }]}>
              <MaterialCommunityIcons name={roleIcon(activeRole.id) as never} size={13} color="#FFFFFF" />
            </View>
          ) : (
            <VoiceBubble size={18} active reduceMotion={rm} />
          )}
          <Text style={s.pillText} numberOfLines={1}>
            {effectiveSealed
              ? '方案已封存，正在展开交接班卡…'
              : activeRole
                ? `${activeRole.label} · ${activeRole.note}`
                : '正在召集秘书团讨论…'}
          </Text>
          <View style={s.pillDivider} />
          <Text style={s.pillCounter}>
            {Math.min(effectiveStep, roles.length)}/{roles.length}
          </Text>
        </View>
      ) : (
        <View style={s.sealedMeta}>
          <View style={s.avatarStack}>
            {roles.map((r, i) => {
              const pal = rolePalette(r.id, false, isDark);
              return (
                <View
                  key={r.id}
                  style={[
                    s.miniBadge,
                    {
                      backgroundColor: pal.fg,
                      marginLeft: i === 0 ? 0 : -6,
                      borderColor: colors.bg,
                    },
                  ]}
                >
                  <MaterialCommunityIcons name={roleIcon(r.id) as never} size={11} color="#FFFFFF" />
                </View>
              );
            })}
            <Text style={[s.sealedCount, { color: colors.text2 }]}>
              {roles.length} 位秘书达成一致{vetoCount > 0 ? ` · 含 ${vetoCount} 项安全保护` : ''}
            </Text>
          </View>
          {headline ? (
            <Text style={[s.sealedHeadline, { color: colors.text }]}>{headline}</Text>
          ) : null}
          {/* Perforated Ticket-Stub Divider (Stock Gift Capsule signature detail) */}
          <View style={s.ticketRow}>
            <View style={[s.ticketNotchLeft, { backgroundColor: colors.canvas, borderColor: colors.hairline }]} />
            <View style={[s.ticketDash, { borderBottomColor: colors.hairline }]} />
            <View style={[s.ticketNotchRight, { backgroundColor: colors.canvas, borderColor: colors.hairline }]} />
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 14, paddingTop: 18, paddingBottom: 6 },
  stage: { alignItems: 'center', justifyContent: 'center', paddingTop: 22 },
  lidWrap: { width: 104, height: 50, zIndex: 10, marginBottom: -4 },
  cupWrap: { width: 104, height: 96, alignItems: 'center', position: 'relative' },
  rim: {
    position: 'absolute',
    top: 1,
    width: 92,
    height: 6,
    borderRadius: 99,
    zIndex: 12,
    boxShadow: '0 2px 6px rgba(217, 119, 87, 0.35)',
  },
  coinChamber: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 8,
    bottom: 6,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  coin: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 24,
    borderRadius: 999,
    borderWidth: 1.5,
    boxShadow: '0 3px 8px rgba(0, 0, 0, 0.22)',
  },
  coinLabel: {
    fontFamily: FONT_BODY,
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  floorShadow: {
    width: 72,
    height: 10,
    borderRadius: 99,
    marginTop: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '94%',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.24)',
  },
  pillIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    fontFamily: FONT_BODY,
    fontSize: 13,
    fontWeight: '500',
    color: '#F3EFE8',
    flexShrink: 1,
  },
  pillDivider: {
    width: 1,
    height: 14,
    backgroundColor: 'rgba(243, 239, 232, 0.22)',
  },
  pillCounter: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#D97757',
    fontVariant: ['tabular-nums'],
  },
  sealedMeta: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealedCount: {
    fontFamily: FONT_BODY,
    fontSize: 12.5,
    fontWeight: '500',
    marginLeft: 8,
  },
  sealedHeadline: {
    fontFamily: FONT_SERIF,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
    textAlign: 'center',
  },
  ticketRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    marginHorizontal: -16,
    position: 'relative',
    height: 18,
  },
  ticketNotchLeft: {
    position: 'absolute',
    left: -26,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ticketNotchRight: {
    position: 'absolute',
    right: -26,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  ticketDash: {
    flex: 1,
    borderBottomWidth: 1.5,
    borderStyle: 'dashed',
    marginHorizontal: 4,
  },
});
