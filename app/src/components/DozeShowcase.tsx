/**
 * DozeShowcase — Inspired by Shlok Negi's "Doze Feature Section":
 * Interactive auto-cycling showcase where a vibrant color-matched backdrop card
 * frames a single minimal UI snippet (instead of cluttered screenshots), paired
 * with a clean progress-bar accordion highlighting what Jarvis quietly handles for you.
 */
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useReduceMotion } from '../talk/Drops';
import { FONT_BODY, FONT_SERIF, useAppTheme } from '../theme/tokens';

type FeatureSpec = {
  id: string;
  label: string;
  desc: string;
  backdrop: string;
  badgeBg: string;
  badgeFg: string;
  badgeText: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  cardTitle: string;
  cardSub: string;
  cardValue: string;
};

const FEATURES: FeatureSpec[] = [
  {
    id: 'sleep',
    label: '睡少护航',
    desc: '昨晚睡不到 6 小时时，自动否决高强度训练，改轻为低冲击拉伸，不让你硬撑。',
    backdrop: '#D97757',
    badgeBg: '#6FA37A',
    badgeFg: '#FFFFFF',
    badgeText: '自动保护精力',
    icon: 'moon',
    cardTitle: '恢复秘书 · 否决触发',
    cardSub: '昨晚睡眠 5.2h · 已降强度',
    cardValue: '15 min',
  },
  {
    id: 'fridge',
    label: '冰箱配餐',
    desc: '只用你冰箱里真有的食材出方案，不编造清单外的菜，省去下班点外卖的纠结。',
    backdrop: '#5A966A',
    badgeBg: '#E2A052',
    badgeFg: '#FFFFFF',
    badgeText: '15 分钟出锅',
    icon: 'nutrition',
    cardTitle: '饮食秘书 · 现成食材',
    cardSub: '鸡蛋 + 米饭 · 零额外采购',
    cardValue: '蛋炒饭',
  },
  {
    id: 'cascade',
    label: '插单重排',
    desc: '临时加会议或想顺延 15 分钟？后续弹性事项自动错峰顺移，时间轴始终零重叠。',
    backdrop: '#7A6B9E',
    badgeBg: '#D97757',
    badgeFg: '#FFFFFF',
    badgeText: '0 处时间冲突',
    icon: 'calendar',
    cardTitle: '实时日程 · 自动级联',
    cardSub: '16:00 临时会议已锁定',
    cardValue: '+15m',
  },
  {
    id: 'habit',
    label: '透明记忆',
    desc: '点一次「不合适」就透明记住原因，下次自动避开；每一条偏好随时可看、可撤销。',
    backdrop: '#4E829C',
    badgeBg: '#5A966A',
    badgeFg: '#FFFFFF',
    badgeText: '随时可撤销',
    icon: 'sparkles',
    cardTitle: '习惯记忆 · 可溯源',
    cardSub: '膝盖不适 → 避开跳跃动作',
    cardValue: '已生效',
  },
];

const CYCLE_MS = 4200;

export function DozeShowcase() {
  const { isDark, colors } = useAppTheme();
  const rm = useReduceMotion();
  const [activeIdx, setActiveIdx] = useState(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (rm) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: CYCLE_MS, easing: Easing.linear }));
    const t = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % FEATURES.length);
    }, CYCLE_MS);
    return () => clearInterval(t);
  }, [activeIdx, rm, progress]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.get() * 100)}%`,
  }));

  const current = FEATURES[activeIdx];

  return (
    <View style={s.wrap} testID="doze-showcase">
      <Text style={[s.headline, { color: colors.text }]}>
        很多小事，在你没注意时就已经理顺了。
      </Text>

      {/* Vibrant Color-Matched Backdrop Stage with Minimal Floating UI Snippet */}
      <View style={[s.stage, { backgroundColor: current.backdrop }]}>
        {/* Decorative Doze pixel sparkle dots around outer corners */}
        <View style={[s.sparkDot, { top: 14, left: 18, opacity: 0.45 }]} />
        <View style={[s.sparkDot, { top: 24, left: 30, opacity: 0.25 }]} />
        <View style={[s.sparkDot, { bottom: 16, right: 20, opacity: 0.45 }]} />
        <View style={[s.sparkDot, { bottom: 26, right: 34, opacity: 0.25 }]} />

        {/* Floating Pill Badge above Snippet */}
        <View style={[s.floatBadge, { backgroundColor: current.badgeBg }]}>
          <Ionicons name="checkmark-circle" size={13} color={current.badgeFg} />
          <Text style={[s.floatBadgeTxt, { color: current.badgeFg }]}>{current.badgeText}</Text>
        </View>

        {/* Crisp Centered Minimal UI Snippet Card */}
        <View style={s.snippetCard}>
          <View style={[s.snippetIcon, { backgroundColor: `${current.backdrop}1F` }]}>
            <Ionicons name={current.icon} size={18} color={current.backdrop} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.snippetTitle} numberOfLines={1}>{current.cardTitle}</Text>
            <Text style={s.snippetSub} numberOfLines={1}>{current.cardSub}</Text>
          </View>
          <Text style={[s.snippetVal, { color: current.backdrop }]}>{current.cardValue}</Text>
        </View>
      </View>

      {/* Interactive Accordion List with Color-Matched Top Progress Bar */}
      <View style={[s.accordion, { borderColor: colors.hairline }]}>
        {FEATURES.map((f, idx) => {
          const active = idx === activeIdx;
          return (
            <Pressable
              key={f.id}
              onPress={() => setActiveIdx(idx)}
              style={[
                s.accItem,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
                active && {
                  backgroundColor: isDark ? '#272521' : '#F3EFE7',
                  borderRadius: 14,
                  borderTopWidth: 0,
                },
              ]}
            >
              {active && !rm ? (
                <View style={s.progressTrack}>
                  <Animated.View style={[s.progressFill, { backgroundColor: f.backdrop }, barStyle]} />
                </View>
              ) : null}
              <View style={s.accHeader}>
                <View style={[s.accDot, { backgroundColor: active ? f.backdrop : colors.text3 }]} />
                <Text style={[s.accTitle, { color: active ? colors.text : colors.text2 }]}>{f.label}</Text>
              </View>
              {active ? (
                <Text style={[s.accDesc, { color: colors.text2 }]}>{f.desc}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14 },
  headline: {
    fontFamily: FONT_SERIF,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
  },
  stage: {
    borderRadius: 22,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    position: 'relative',
    overflow: 'hidden',
  },
  sparkDot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  floatBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.16)',
  },
  floatBadgeTxt: {
    fontFamily: FONT_BODY,
    fontSize: 12,
    fontWeight: '600',
  },
  snippetCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.16)',
  },
  snippetIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  snippetTitle: {
    fontFamily: FONT_BODY,
    fontSize: 14,
    fontWeight: '700',
    color: '#26231F',
  },
  snippetSub: {
    fontFamily: FONT_BODY,
    fontSize: 12,
    color: '#6B655D',
    marginTop: 2,
  },
  snippetVal: {
    fontFamily: FONT_BODY,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  accordion: { gap: 4 },
  accItem: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 6,
    overflow: 'hidden',
    position: 'relative',
  },
  progressTrack: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: 'rgba(128,128,128,0.12)',
  },
  progressFill: { height: 2.5, borderRadius: 2 },
  accHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accDot: { width: 7, height: 7, borderRadius: 4 },
  accTitle: { fontFamily: FONT_BODY, fontSize: 14.5, fontWeight: '600' },
  accDesc: { fontFamily: FONT_BODY, fontSize: 13, lineHeight: 20, paddingLeft: 15 },
});
