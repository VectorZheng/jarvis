import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { VoiceBubble } from '../agent/VoiceBubble';
import { radius, useAppTheme } from '../theme/tokens';
import { isDesktopPiPSupported } from './desktopPiP';
import { getNextActionableItem, type DayPlan, type PlanItem, type PlanItemAction } from './plannerClient';

const PRESETS = [
  '帮我排好今天',
  '16:00加个30分钟会',
  '太累了，今晚改拉伸',
];

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function FloatingJarvis({
  plan,
  busy,
  lastReply,
  focusRunning,
  secondsLeft,
  expanded,
  onExpandedChange,
  desktopPiPOpen,
  pipNotice,
  bottomInset,
  onOrchestrate,
  onPlanAction,
  onToggleFocus,
  onResetFocus,
  onLaunchDesktopPiP,
  onGoSchedule,
}: {
  plan: DayPlan | null;
  busy: boolean;
  lastReply: string | null;
  focusRunning: boolean;
  secondsLeft: number;
  expanded: boolean;
  onExpandedChange: (open: boolean) => void;
  desktopPiPOpen: boolean;
  pipNotice: string | null;
  bottomInset: number;
  onOrchestrate: (utterance: string) => Promise<unknown>;
  onPlanAction: (id: string, action: PlanItemAction, minutes?: number) => Promise<void>;
  onToggleFocus: () => void;
  onResetFocus: () => void;
  onLaunchDesktopPiP: () => void;
  onGoSchedule: () => void;
}) {
  const { isDark, colors, type } = useAppTheme();
  const { width: winW, height: winH } = useWindowDimensions();
  const [input, setInput] = useState('');

  // Clamp within phone column width (max 440)
  const containerW = Math.min(winW, 440);
  const pillW = 148;
  const pillH = 44;
  const margin = 12;
  const maxX = Math.max(margin, containerW - pillW - margin);
  const minY = 66;
  const maxY = Math.max(minY + 40, winH - bottomInset - pillH - 22);

  const tx = useSharedValue(maxX);
  const ty = useSharedValue(Math.max(minY, maxY - 84));
  const startX = useSharedValue(maxX);
  const startY = useSharedValue(Math.max(minY, maxY - 84));
  const dragging = useSharedValue(0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (focusRunning) {
      pulse.value = withRepeat(
        withSequence(
          withTiming(1.18, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      );
    } else {
      pulse.value = withTiming(1, { duration: 220 });
    }
  }, [focusRunning, pulse]);

  const openHud = () => onExpandedChange(true);

  const pan = Gesture.Pan()
    .minDistance(5)
    .onStart(() => {
      'worklet';
      startX.value = tx.value;
      startY.value = ty.value;
      dragging.value = 1;
    })
    .onUpdate((e) => {
      'worklet';
      tx.value = Math.max(margin, Math.min(maxX, startX.value + e.translationX));
      ty.value = Math.max(minY, Math.min(maxY, startY.value + e.translationY));
    })
    .onEnd(() => {
      'worklet';
      dragging.value = 0;
      const snapLeft = tx.value + pillW / 2 < containerW / 2;
      tx.value = withSpring(snapLeft ? margin : maxX, { damping: 20, stiffness: 260, mass: 0.8 });
    });

  const tap = Gesture.Tap().onEnd((_e, success) => {
    'worklet';
    if (success) {
      runOnJS(openHud)();
    }
  });

  const composed = Gesture.Exclusive(pan, tap);

  const pillAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value },
      { scale: dragging.value ? 1.04 : 1 },
    ],
  }));

  const orbAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  const currentItem = getNextActionableItem(plan);
  const upcoming = (plan?.items ?? []).filter((it) => it.status === 'pending' || it.status === 'active').slice(0, 3);
  const pipSupported = isDesktopPiPSupported();

  const submitUtterance = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    setInput('');
    await onOrchestrate(q);
  };

  const pillLabel = focusRunning
    ? fmtClock(secondsLeft)
    : currentItem
      ? `${currentItem.start} ${currentItem.title}`
      : 'J.A.R.V.I.S.';

  const pillSub = focusRunning
    ? (currentItem?.title ?? '专注陪伴中')
    : currentItem
      ? '轻点展开 HUD'
      : '随时吩咐安排';

  return (
    <>
      {!expanded ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <GestureDetector gesture={composed}>
            <Animated.View
              testID="floating-jarvis-pill"
              accessibilityRole="button"
              accessibilityLabel="打开 Jarvis 实时悬浮窗"
              style={[
                s.pill,
                {
                  width: pillW,
                  height: pillH,
                  backgroundColor: isDark ? 'rgba(20, 20, 24, 0.92)' : 'rgba(255, 255, 255, 0.94)',
                  borderColor: focusRunning
                    ? (isDark ? 'rgba(125, 122, 255, 0.55)' : 'rgba(88, 86, 214, 0.40)')
                    : (isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.10)'),
                },
                pillAnimStyle,
              ]}
            >
              <Animated.View style={orbAnimStyle}>
                <VoiceBubble size={20} active={focusRunning} reduceMotion={false} />
              </Animated.View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  style={[
                    s.pillTitle,
                    { color: colors.text },
                    focusRunning && { fontVariant: ['tabular-nums'], color: colors.green },
                  ]}
                  numberOfLines={1}
                >
                  {pillLabel}
                </Text>
                <Text style={[s.pillSub, { color: colors.text3 }]} numberOfLines={1}>
                  {pillSub}
                </Text>
              </View>
            </Animated.View>
          </GestureDetector>
        </View>
      ) : null}

      <Modal visible={expanded} transparent animationType="fade" onRequestClose={() => onExpandedChange(false)}>
        <KeyboardAvoidingView
          style={s.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => onExpandedChange(false)} />
          <View
            testID="floating-jarvis-hud"
            style={[
              s.hudCard,
              {
                backgroundColor: isDark ? '#141417' : '#FFFFFF',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.10)',
              },
            ]}
          >
            {/* Header */}
            <View style={s.hudHeader}>
              <View style={s.hudBrandRow}>
                <VoiceBubble size={22} active={focusRunning} reduceMotion={false} />
                <View>
                  <Text style={[s.hudEyebrow, { color: colors.text3 }]}>Jarvis 随身小窗</Text>
                  <Text style={[type.subhead, { fontWeight: '600' }]}>随时陪你把今天理顺</Text>
                </View>
              </View>
              <View style={s.hudHeaderRight}>
                <Pressable
                  onPress={onLaunchDesktopPiP}
                  testID="btn-desktop-pip"
                  style={({ pressed }) => [
                    s.pipBtn,
                    {
                      backgroundColor: desktopPiPOpen
                        ? (isDark ? 'rgba(48,209,88,0.18)' : 'rgba(52,199,89,0.14)')
                        : colors.surface,
                    },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Ionicons
                    name={desktopPiPOpen ? 'browsers' : 'open-outline'}
                    size={13}
                    color={desktopPiPOpen ? colors.green : colors.text}
                  />
                  <Text style={[s.pipBtnTxt, { color: desktopPiPOpen ? colors.green : colors.text }]}>
                    {desktopPiPOpen ? '已置顶' : pipSupported ? '桌面悬浮窗' : '桌面置顶'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => onExpandedChange(false)}
                  accessibilityLabel="收起悬浮窗"
                  style={({ pressed }) => [s.closeBtn, { backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
                >
                  <Ionicons name="close" size={16} color={colors.text2} />
                </Pressable>
              </View>
            </View>

            {pipNotice ? (
              <Text style={[type.caption, { color: colors.orange, paddingHorizontal: 16, paddingBottom: 8 }]}>
                {pipNotice}
              </Text>
            ) : null}

            <ScrollView
              style={{ maxHeight: Math.min(540, winH * 0.72) }}
              contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 14 }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Active Focus Card */}
              <View style={[s.focusCard, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                <View style={s.focusTopRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[type.caption, { color: focusRunning ? colors.green : colors.indigo, fontWeight: '600' }]}>
                      {focusRunning ? '● 正在专注陪伴' : currentItem ? `下一项 · ${currentItem.start} – ${currentItem.end}` : '今日安排已清空'}
                    </Text>
                    <Text style={[type.headline, { fontSize: 17, marginTop: 2 }]} numberOfLines={1}>
                      {currentItem ? currentItem.title : '告诉我接下来要办的事'}
                    </Text>
                  </View>
                  <Text style={[s.timerText, { color: colors.text }]}>{fmtClock(secondsLeft)}</Text>
                </View>

                {currentItem?.why ? (
                  <Text style={[type.caption, { color: colors.text2 }]} numberOfLines={2}>
                    {currentItem.why}
                  </Text>
                ) : null}

                <View style={s.focusActions}>
                  <Pressable
                    testID="hud-toggle-focus"
                    onPress={onToggleFocus}
                    style={({ pressed }) => [
                      s.actionBtnPrimary,
                      { backgroundColor: colors.accent },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Ionicons name={focusRunning ? 'pause' : 'play'} size={14} color={colors.onAccent} />
                    <Text style={[s.actionBtnPrimaryTxt, { color: colors.onAccent }]}>
                      {focusRunning ? '暂停' : '开始专注'}
                    </Text>
                  </Pressable>
                  {currentItem ? (
                    <>
                      <Pressable
                        testID="hud-done"
                        onPress={() => { void onPlanAction(currentItem.id, 'done'); }}
                        style={({ pressed }) => [
                          s.actionBtn,
                          { backgroundColor: isDark ? 'rgba(48,209,88,0.18)' : 'rgba(52,199,89,0.14)' },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <Ionicons name="checkmark" size={14} color={colors.green} />
                        <Text style={[s.actionBtnTxt, { color: colors.green }]}>完成</Text>
                      </Pressable>
                      <Pressable
                        testID="hud-snooze"
                        onPress={() => { void onPlanAction(currentItem.id, 'snooze', 15); }}
                        style={({ pressed }) => [
                          s.actionBtn,
                          { backgroundColor: colors.surface },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <Text style={[s.actionBtnTxt, { color: colors.text }]}>+15m</Text>
                      </Pressable>
                    </>
                  ) : null}
                  <Pressable
                    onPress={onResetFocus}
                    accessibilityLabel="重置计时"
                    style={({ pressed }) => [s.iconOnlyBtn, { backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
                  >
                    <Ionicons name="refresh" size={14} color={colors.text2} />
                  </Pressable>
                </View>
              </View>

              {/* Quick Natural-Language Orchestrator */}
              <View style={{ gap: 8 }}>
                <View style={[s.inputRow, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
                  <Ionicons name="sparkles" size={15} color={colors.indigo} />
                  <TextInput
                    testID="hud-orchestrate-input"
                    value={input}
                    onChangeText={setInput}
                    onSubmitEditing={() => { void submitUtterance(); }}
                    placeholder="随时吩咐：如「16:00加个30分钟会」"
                    placeholderTextColor={colors.text3}
                    style={[s.textInput, { color: colors.text }]}
                    returnKeyType="send"
                  />
                  <Pressable
                    testID="hud-orchestrate-send"
                    disabled={busy || !input.trim()}
                    onPress={() => { void submitUtterance(); }}
                    style={({ pressed }) => [
                      s.sendBtn,
                      { backgroundColor: input.trim() ? colors.accent : colors.surfaceSoft },
                      pressed && { opacity: 0.75 },
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.onAccent} />
                    ) : (
                      <Ionicons name="arrow-up" size={15} color={input.trim() ? colors.onAccent : colors.text3} />
                    )}
                  </Pressable>
                </View>

                <View style={s.presetWrap}>
                  {PRESETS.map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => { void submitUtterance(p); }}
                      style={({ pressed }) => [
                        s.presetChip,
                        { backgroundColor: colors.surface },
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Text style={[s.presetTxt, { color: colors.text2 }]}>{p}</Text>
                    </Pressable>
                  ))}
                </View>

                {lastReply || plan?.summary ? (
                  <View style={[s.replyBox, { backgroundColor: isDark ? 'rgba(125,122,255,0.12)' : 'rgba(88,86,214,0.08)' }]}>
                    <Ionicons name="chatbubble-ellipses" size={13} color={colors.indigo} style={{ marginTop: 2 }} />
                    <Text style={[type.caption, { color: colors.text, flex: 1 }]}>
                      {lastReply || plan?.summary}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Upcoming Preview */}
              <View style={{ gap: 8 }}>
                <View style={s.sectionRow}>
                  <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>接下来安排</Text>
                  <Pressable
                    onPress={() => { onExpandedChange(false); onGoSchedule(); }}
                    style={({ pressed }) => [pressed && { opacity: 0.6 }]}
                  >
                    <Text style={[type.caption, { color: colors.blue, fontWeight: '600' }]}>完整时间轴 ›</Text>
                  </Pressable>
                </View>
                {upcoming.length === 0 ? (
                  <Text style={[type.caption, { color: colors.text3 }]}>今日待办已全部完成。</Text>
                ) : (
                  upcoming.map((item: PlanItem) => (
                    <View
                      key={item.id}
                      style={[
                        s.upRow,
                        {
                          backgroundColor: colors.bg,
                          borderColor: item.status === 'active' ? colors.indigo : colors.hairline,
                        },
                      ]}
                    >
                      <Text style={[s.upTime, { color: colors.text2 }]}>{item.start}</Text>
                      <Text style={[type.subhead, { flex: 1, fontWeight: '600' }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Pressable
                        onPress={() => { void onPlanAction(item.id, 'start'); }}
                        style={({ pressed }) => [s.miniChip, { backgroundColor: colors.surface }, pressed && { opacity: 0.7 }]}
                      >
                        <Text style={[s.miniChipTxt, { color: colors.text }]}>专注</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => { void onPlanAction(item.id, 'done'); }}
                        style={({ pressed }) => [
                          s.miniChip,
                          { backgroundColor: isDark ? 'rgba(48,209,88,0.16)' : 'rgba(52,199,89,0.12)' },
                          pressed && { opacity: 0.7 },
                        ]}
                      >
                        <Ionicons name="checkmark" size={13} color={colors.green} />
                      </Pressable>
                    </View>
                  ))
                )}
              </View>

              {/* Honest Reserved Vision Perception Slot */}
              <View style={[s.visionSlot, { backgroundColor: colors.surfaceSoft, borderColor: colors.hairline }]}>
                <Ionicons name="eye-outline" size={15} color={colors.text3} />
                <Text style={[type.caption, { color: colors.text3, flex: 1 }]}>
                  视觉识别（识餐 / 识日程）：预留接口，当前版本暂未接入摄像头与视觉模型
                </Text>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  pill: {
    position: 'absolute',
    top: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.36)',
    zIndex: 40,
  },
  miniOrb: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniOrbCore: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  pillTitle: { fontSize: 12, fontWeight: '700', letterSpacing: -0.2 },
  pillSub: { fontSize: 10, fontWeight: '500', marginTop: 1 },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.56)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  hudCard: {
    width: '100%',
    maxWidth: 408,
    borderRadius: radius.sheet,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0 20px 60px rgba(0, 0, 0, 0.55)',
  },
  hudHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  hudBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hudOrb: {
    width: 12,
    height: 12,
    borderRadius: 6,
    boxShadow: '0 0 10px rgba(125, 122, 255, 0.65)',
  },
  hudEyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  hudHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 999,
  },
  pipBtnTxt: { fontSize: 11.5, fontWeight: '600' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  focusTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  timerText: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  focusActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionBtnPrimary: {
    flex: 1.3,
    height: 36,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  actionBtnPrimaryTxt: { fontSize: 13, fontWeight: '600' },
  actionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionBtnTxt: { fontSize: 12.5, fontWeight: '600' },
  iconOnlyBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 6,
    height: 44,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  textInput: { flex: 1, fontSize: 14, paddingVertical: 6 },
  sendBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  presetTxt: { fontSize: 12, fontWeight: '500' },
  replyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 10,
    borderRadius: 12,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  upRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  upTime: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'], width: 42 },
  miniChip: { paddingHorizontal: 9, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  miniChipTxt: { fontSize: 11.5, fontWeight: '600' },
  visionSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
