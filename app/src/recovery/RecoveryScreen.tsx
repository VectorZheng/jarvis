import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cancelRecoveryReminder, scheduleRecoveryReminder } from '../agent/notify';
import { useReduceMotion } from '../talk/Drops';
import type { HealthSnapshot } from '../talk/healthSnapshot';
import { Tap } from '../talk/press';
import { useAppTheme } from '../theme/tokens';
import { askRecovery, getRecoveryStatus } from './client';
import { ConversationGlassContext, ConversationOrb, FlowSurface, FlowText } from './ConversationMotion';
import { advanceDemo, seedConversation } from './demo';
import evidenceData from './evidence.json';
import { FloatingChoices } from './FloatingChoices';
import { conversationOpening } from './opening';
import type { Conversation, Evidence, Message, Mode, Period } from './types';

const evidence: Evidence[] = evidenceData;
const STORE = 'jarvis-recovery-conversations-v1';
const PERIODS: { id: Period; name: string }[] = [
  { id: 'morning', name: '早晨规划' },
  { id: 'evening', name: '傍晚调整' },
  { id: 'night', name: '睡前收尾' },
];
const blank = (): Conversation => ({ period: 'morning', step: 0, messages: [], current: undefined });

type Props = {
  visible: boolean;
  snapshot: HealthSnapshot;
  initialText?: string;
  openRealConversation?: boolean;
  initialConversation?: Message[];
  onClose: () => void;
};

export function RecoveryScreen({ visible, snapshot, initialText, openRealConversation, initialConversation, onClose }: Props) {
  const { isDark, colors } = useAppTheme();
  const tone = isDark ? 'dark' : 'light';
  const [mode, setMode] = useState<Mode>('agent');
  const [demo, setDemo] = useState<Conversation>(() => seedConversation('morning'));
  const [agent, setAgent] = useState<Conversation>(blank);
  const [configured, setConfigured] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingText, setPendingText] = useState('');
  const [pendingId, setPendingId] = useState('');
  const reduced = useReduceMotion();
  const request = useRef<AbortController | null>(null);
  const followBottom = useRef(true);
  const seeded = useRef<string | null>(null);
  const blurTarget = useRef<View>(null);
  const backdropTarget = useRef<View>(null);
  const [dockHeight, setDockHeight] = useState(220);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});
  const [showData, setShowData] = useState(false);
  const [reminderTime, setReminderTime] = useState('');
  const [reminder, setReminder] = useState<{ id: string; at: string; title: string } | null>(null);
  const [notice, setNotice] = useState('');
  const scroll = useRef<ScrollView>(null);
  const lock = useRef(false);
  const forwarded = useRef<string | null>(null);

  const state = mode === 'demo' ? demo : agent;
  const current = state.current;
  const opening = conversationOpening(snapshot, 'recovery');
  const choices = busy ? [] : current?.quick_replies || (mode === 'agent' ? opening.choices : []);

  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(STORE).then((raw) => {
      if (!raw || !live) return;
      try {
        const saved = JSON.parse(raw);
        if (saved.demo?.messages) setDemo(saved.demo);
        if (saved.agent?.messages) setAgent(saved.agent);
        if (saved.mode === 'agent' || saved.mode === 'demo') setMode(saved.mode);
        if (saved.reminder?.id) setReminder(saved.reminder);
      } catch { /* ignore */ }
    }).finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (ready) void AsyncStorage.setItem(STORE, JSON.stringify({ demo, agent, reminder, mode })).catch(() => setNotice('这次会话暂时无法保存到本机。'));
  }, [demo, agent, reminder, ready, mode]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    void getRecoveryStatus().then((status) => { if (live) setConfigured(status.configured); }).catch(() => { if (live) setConfigured(false); });
    return () => { live = false; };
  }, [visible, initialText]);

  useEffect(() => {
    if (visible && ready && openRealConversation) requestAnimationFrame(() => setMode('agent'));
  }, [visible, ready, openRealConversation]);

  useEffect(() => {
    if (!visible) request.current?.abort();
    return () => { request.current?.abort(); };
  }, [visible]);

  useEffect(() => {
    const id = initialConversation?.at(-1)?.id;
    if (!visible || !ready || !id || seeded.current === id) return;
    seeded.current = id;
    const frame = requestAnimationFrame(() => {
      setMode('agent');
      setAgent({ period: 'morning', step: 1, messages: initialConversation || [], current: initialConversation?.at(-1)?.result });
      setError('');
      followBottom.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [visible, ready, initialConversation]);

  const send = async (text: string, retry = false, targetMode = mode) => {
    const value = text.trim();
    if ((!value && !retry) || lock.current || !ready) return;
    lock.current = true;
    followBottom.current = true;
    setError(''); setExpandedCards({}); setInput(''); setBusy(true); setPendingText('');
    try {
      if (targetMode === 'demo') { setDemo((previous) => advanceDemo(previous, value)); return; }
      const user: Message = { id: `${Date.now()}-u`, role: 'user', content: value };
      const messages = retry ? agent.messages : [...agent.messages, user];
      if (!retry) setAgent((previous) => ({ ...previous, messages }));
      const controller = new AbortController(); request.current = controller;
      const assistantId = String(Date.now()) + '-a';
      setPendingId(assistantId);
      const response = await askRecovery(messages, snapshot, { signal: controller.signal, onReply: setPendingText });
      if (controller.signal.aborted) return;
      setAgent((previous) => ({
        ...previous,
        messages: [...messages, { id: assistantId, role: 'assistant', content: response.reply, result: response }],
        current: response,
        step: previous.step + 1,
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : '连接暂时中断，请重试。');
    } finally {
      request.current = null;
      lock.current = false;
      setBusy(false);
      setPendingText('');
      setPendingId('');
    }
  };

  useEffect(() => {
    if (!visible) { forwarded.current = null; return; }
    if (initialText && ready && forwarded.current !== initialText) {
      forwarded.current = initialText;
      void send(initialText, false, 'agent');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialText, ready]);

  useEffect(() => {
    if (state.step > 0 && visible && followBottom.current) requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: !reduced }));
  }, [state.step, visible, reduced]);

  const switchMode = (next: Mode) => {
    if (busy) return;
    setMode(next); setError(''); setExpandedCards({}); setShowData(false); setNotice('');
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
  };

  const setPeriod = (period: Period) => {
    if (busy) return;
    setDemo(seedConversation(period)); setExpandedCards({}); setShowData(false); setError(''); setNotice('');
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
  };

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReminderTime(current?.reminder_request?.time || ''));
    return () => cancelAnimationFrame(frame);
  }, [current?.reminder_request]);

  const setRealReminder = async () => {
    if (lock.current || !current?.reminder_request) return;
    const match = reminderTime.trim().match(/^([01]?\d|2[0-3])[:：]([0-5]\d)$/);
    if (!match) { setNotice('请输入明确时间，例如 17:00。'); return; }
    const date = new Date(); date.setHours(Number(match[1]), Number(match[2]), 0, 0);
    if (date.getTime() <= Date.now()) { setNotice('今天这个时间已经过去了，请选一个未来时间。'); return; }
    lock.current = true; setBusy(true);
    try {
      const req = current.reminder_request;
      if (reminder && !(await cancelRecoveryReminder(reminder.id))) { setNotice('原提醒暂时无法取消，保留原提醒，请重试。'); return; }
      if (reminder) setReminder(null);
      const id = await scheduleRecoveryReminder(req.title, date);
      if (!id) { setNotice('没有设置成功。网页预览不支持系统通知，手机上需要通知授权。'); return; }
      setReminder({ id, at: date.toISOString(), title: req.title });
      setNotice(`已设置 ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} 的系统提醒。`);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const cancelReminder = async () => {
    if (!reminder || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      if (await cancelRecoveryReminder(reminder.id)) { setReminder(null); setNotice('系统提醒已取消。'); }
      else setNotice('暂时无法取消提醒，请重试。');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType={reduced ? 'none' : 'slide'} onRequestClose={onClose} testID="recovery-modal">
      <SafeAreaView style={[s.safe, { backgroundColor: colors.canvas }]} edges={['top', 'bottom']}>
        <BlurTargetView ref={backdropTarget} style={StyleSheet.absoluteFill} pointerEvents="none">
          <LinearGradient
            colors={isDark ? ['#040508', '#0A0D18', '#05060A'] : ['#F4F6FB', '#EEF2FA', '#F5F3FA']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={[s.ambientIndigo, { backgroundColor: isDark ? 'rgba(94, 92, 230, 0.14)' : 'rgba(129, 140, 248, 0.16)' }]} />
          <View style={[s.ambientSky, { backgroundColor: isDark ? 'rgba(10, 132, 255, 0.12)' : 'rgba(125, 211, 252, 0.16)' }]} />
        </BlurTargetView>

        <ConversationGlassContext.Provider value={backdropTarget}>
          <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
            <View style={s.nav}>
              <Tap onPress={onClose} style={s.navButton} accessibilityLabel="返回睡眠模块" testID="recovery-back">
                <Ionicons name="chevron-back" size={22} color={colors.blue} />
                <Text style={[s.navText, { color: colors.blue }]}>返回</Text>
              </Tap>
              <Text style={[s.navTitle, { color: colors.text }]}>睡眠与恢复</Text>
              <Tap
                onPress={() => {
                  if (!busy) {
                    if (mode === 'demo') setDemo(seedConversation(demo.period));
                    else setAgent(blank());
                    setError(''); setExpandedCards({}); setShowData(false);
                    requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
                  }
                }}
                disabled={busy}
                style={[s.navButton, { justifyContent: 'flex-end' }]}
                accessibilityLabel="开始新对话"
                testID="recovery-reset"
              >
                <Ionicons name="create-outline" size={21} color={colors.blue} />
              </Tap>
            </View>

            <View style={s.modeRow}>
              <View style={[s.modeSwitch, { backgroundColor: colors.segmentTrack, borderColor: colors.hairline }]}>
                {(['demo', 'agent'] as Mode[]).map((item) => {
                  const active = mode === item;
                  return (
                    <Tap
                      key={item}
                      disabled={busy}
                      onPress={() => switchMode(item)}
                      style={[s.modeButton, active && [s.modeSelected, { backgroundColor: colors.segmentThumb }]]}
                      testID={`recovery-mode-${item}`}
                    >
                      <Text style={[s.modeText, { color: active ? colors.text : colors.text2 }, active && { fontWeight: '600' }]}>
                        {item === 'demo' ? '体验示例' : '陪我调整'}
                      </Text>
                    </Tap>
                  );
                })}
              </View>
              <View style={[s.statusPill, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                <View style={[s.statusDot, { backgroundColor: mode === 'demo' ? colors.indigo : configured ? colors.green : colors.orange }]} />
                <Text style={[s.meta, { color: colors.text2 }]}>{mode === 'demo' ? '示例场景' : configured ? '模型已连接' : '暂未连接'}</Text>
              </View>
            </View>

            {mode === 'demo' ? (
              <View style={s.periods}>
                {PERIODS.map((period) => {
                  const active = demo.period === period.id;
                  return (
                    <Tap
                      key={period.id}
                      disabled={busy}
                      style={[
                        s.period,
                        { backgroundColor: active ? colors.chipActiveBg : colors.bg, borderColor: colors.hairline },
                      ]}
                      onPress={() => setPeriod(period.id)}
                      testID={`recovery-${period.id}`}
                    >
                      <Text style={[s.periodText, { color: active ? colors.chipActiveText : colors.text2 }, active && { fontWeight: '600' }]}>
                        {period.name}
                      </Text>
                    </Tap>
                  );
                })}
              </View>
            ) : null}

            <BlurTargetView ref={blurTarget} style={s.scroll}>
              <ScrollView
                ref={scroll}
                style={s.scroll}
                contentContainerStyle={[s.content, { paddingBottom: dockHeight + 28 }]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                testID="recovery-scroll"
                scrollEventThrottle={32}
                onScroll={(event) => {
                  const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
                  followBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 96;
                }}
                onContentSizeChange={() => {
                  if (followBottom.current) scroll.current?.scrollToEnd({ animated: false });
                }}
              >
                <View style={s.intro}>
                  <View style={[s.moon, { backgroundColor: isDark ? 'rgba(125, 122, 255, 0.20)' : 'rgba(88, 86, 214, 0.12)' }]}>
                    <Ionicons name="moon" size={24} color={colors.indigo} />
                  </View>
                  <Text style={[s.eyebrow, { color: colors.indigo }]}>SLEEP & RECOVERY</Text>
                  <Text style={[s.title, { color: colors.text }]}>
                    {state.period === 'night' && mode === 'demo'
                      ? '今晚，慢慢收尾。'
                      : state.period === 'evening' && mode === 'demo'
                        ? '计划，跟着状态走。'
                        : '让今天，从容一点。'}
                  </Text>
                  <Text style={[s.subtitle, { color: colors.text2 }]}>
                    {mode === 'demo' ? '模拟健康与日历 · 不发送真实系统通知' : '结合你提供的记录、感受与安排，一步步调整。'}
                  </Text>
                </View>

                <Tap
                  onPress={() => setShowData(!showData)}
                  style={[s.dataLink, { backgroundColor: colors.bg, borderColor: colors.hairline }]}
                  testID="recovery-data"
                  accessibilityLabel="查看本次使用的数据"
                >
                  <Ionicons name="heart" size={13} color={colors.pink} />
                  <Text style={[s.dataText, { color: colors.text2 }]}>查看本次采用的数据来源</Text>
                  <Ionicons name={showData ? 'chevron-up' : 'chevron-down'} size={13} color={colors.text3} />
                </Tap>

                {showData ? (
                  <View style={[s.dataBox, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                    <Text style={[s.cardTitle, { color: colors.text }]}>
                      {mode === 'demo' ? '模拟数据' : snapshot.source === 'mock' ? '当前为演示健康记录' : '当前可用记录'}
                    </Text>
                    <Text style={[s.basis, { color: colors.text2 }]}>
                      {mode === 'demo'
                        ? '睡眠 5.2 小时；日历为示例事件；无真实个人历史。'
                        : `来源：${snapshot.source || '未知'}；更新时间：${snapshot.updated_at ? new Date(snapshot.updated_at).toLocaleString() : '未知'}。`}
                    </Text>
                    {mode === 'agent' ? (
                      <Text style={[s.basis, { color: colors.text2 }]}>
                        {Object.entries(snapshot)
                          .filter(([key]) => !['source', 'updated_at', 'sleep_stages', 'metric_quality', 'personal_baseline'].includes(key))
                          .map(([key, value]) => `${HEALTH_LABELS[key] || key}：${Array.isArray(value) ? value.join('、') : String(value)}`)
                          .join('\n') || '没有可用指标。'}
                      </Text>
                    ) : null}
                    <Text style={[s.basis, { color: colors.text3 }]}>个人基线不足。Apple Calendar 尚未接入，可直接口头或文字描述日程。</Text>
                  </View>
                ) : null}

                {mode === 'agent' && !agent.messages.length ? (
                  <FlowSurface tone={tone} style={[s.empty, { backgroundColor: colors.bg, borderColor: colors.hairline }]} testID="recovery-opening">
                    <Text style={[s.speaker, { color: colors.indigo }]}>{opening.label}</Text>
                    <Text style={[s.assistant, { color: colors.text }]}>{opening.observation}</Text>
                    <Text style={[s.assistant, { color: colors.text2, fontSize: 14 }]}>{opening.question}</Text>
                    <Text style={[s.basis, { color: colors.text3 }]}>{configured ? '点选下方快捷回复，也可以直接告诉我。' : '真实模型暂未连接，可切到「体验示例」查看完整交互。'}</Text>
                  </FlowSurface>
                ) : null}

                <View style={s.messages}>
                  {[...state.messages, ...(pendingId ? [{ id: pendingId, role: 'assistant' as const, content: pendingText }] : [])].map((message, index) => (
                    <FlowSurface
                      key={message.id}
                      tone={tone}
                      style={
                        message.role === 'user'
                          ? [s.userWrap, { backgroundColor: isDark ? colors.blue : '#1C1C1E', borderColor: 'transparent' }]
                          : [s.assistantWrap, { backgroundColor: colors.bg, borderColor: colors.hairline }]
                      }
                      testID={`recovery-message-${index}`}
                    >
                      {message.role === 'assistant' ? (
                        <Text style={[s.speaker, { color: colors.indigo }]}>{mode === 'demo' ? 'Jarvis · 演示回复' : 'Jarvis'}</Text>
                      ) : null}
                      {message.id === pendingId && !pendingText ? (
                        <View style={s.loading} testID="recovery-waiting">
                          <ConversationOrb active />
                          <Text style={[s.meta, { color: colors.text2 }]}>在听，也在思考…</Text>
                        </View>
                      ) : (
                        <FlowText
                          text={message.content}
                          streaming={message.id === pendingId}
                          style={message.role === 'user' ? s.userText : [s.assistant, { color: colors.text }]}
                        />
                      )}
                      {message.id === pendingId && pendingText ? (
                        <View style={s.streamStatus} testID="recovery-streaming">
                          <ConversationOrb active />
                          <Text style={[s.meta, { color: colors.text2 }]}>正在生成</Text>
                        </View>
                      ) : null}
                    </FlowSurface>
                  ))}
                </View>

                {!pendingId &&
                  current?.cards.map((card, index) => (
                    <FlowSurface
                      delay={index * 50}
                      key={`${state.step}-${index}`}
                      tone={tone}
                      style={[s.card, { backgroundColor: colors.bg, borderColor: colors.hairline }]}
                      testID={`recovery-card-${index}`}
                    >
                      <View style={s.cardHeader}>
                        <Text style={[s.cardTitle, { color: colors.text }]}>{card.title}</Text>
                        <View style={[s.draft, { backgroundColor: isDark ? 'rgba(125, 122, 255, 0.18)' : 'rgba(88, 86, 214, 0.10)' }]}>
                          <Text style={[s.draftText, { color: colors.indigo }]}>动态草案</Text>
                        </View>
                      </View>
                      {card.rows.map((row, i) => (
                        <View
                          key={i}
                          style={[
                            s.planRow,
                            i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
                          ]}
                        >
                          <Text style={[s.planLabel, { color: colors.text2 }]}>{row.label}</Text>
                          <Text style={[s.planValue, { color: colors.text }]}>{row.value}</Text>
                        </View>
                      ))}
                      <Tap
                        style={[s.why, { borderTopColor: colors.hairline }]}
                        onPress={() => setExpandedCards((prev) => ({ ...prev, [index]: !prev[index] }))}
                        testID={`recovery-why-${index}`}
                      >
                        <Ionicons name="information-circle-outline" size={16} color={colors.indigo} />
                        <Text style={[s.whyText, { color: colors.indigo }]}>为什么这样建议</Text>
                        <Ionicons name={expandedCards[index] ? 'chevron-up' : 'chevron-down'} size={14} color={colors.text3} />
                      </Tap>
                      {expandedCards[index] ? (
                        <View style={[s.reason, { borderTopColor: colors.hairline }]}>
                          <Text style={[s.basis, { color: colors.text2 }]}>{card.basis}</Text>
                          <Text style={[s.sourceLabel, { color: colors.text }]}>数据、约束与文献依据</Text>
                          {card.evidence_ids.length ? (
                            evidence
                              .filter((e) => card.evidence_ids.includes(e.id))
                              .map((e) => (
                                <Tap
                                  key={e.id}
                                  onPress={() => { void Linking.openURL(e.url).catch(() => setNotice('暂时无法打开文献链接。')); }}
                                  style={[s.evidence, { borderTopColor: colors.hairline }]}
                                  accessibilityLabel={`打开文献 ${e.title}`}
                                >
                                  <Text style={[s.evidenceTitle, { color: colors.blue }]}>{e.title} ↗</Text>
                                  <Text style={[s.meta, { color: colors.text3 }]}>{e.year} · {e.type}</Text>
                                  <Text style={[s.basis, { color: colors.text2 }]}>{e.scope}</Text>
                                  <Text style={[s.meta, { color: colors.text3 }]}>{e.review}</Text>
                                </Tap>
                              ))
                          ) : (
                            <Text style={[s.basis, { color: colors.text2 }]}>本卡片为对话与规划推断，无对应的直接干预文献验证。</Text>
                          )}
                          <Text style={[s.footnote, { color: colors.text3 }]}>首批证据目录，非穷尽检索 · 非医疗建议。</Text>
                        </View>
                      ) : null}
                    </FlowSurface>
                  ))}

                {mode === 'agent' && !pendingId && current?.reminder_request ? (
                  <View style={[s.dataBox, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                    <Text style={[s.cardTitle, { color: colors.text }]}>系统提醒 · 等你确认</Text>
                    <Text style={[s.basis, { color: colors.text2 }]}>{current.reminder_request.question}</Text>
                    <View style={s.timeRow}>
                      <TextInput
                        value={reminderTime}
                        onChangeText={setReminderTime}
                        placeholder="今天 17:00"
                        placeholderTextColor={colors.text3}
                        style={[s.timeInput, { backgroundColor: colors.surface, color: colors.text }]}
                        testID="recovery-reminder-time"
                        accessibilityLabel="今天的提醒时间"
                      />
                      <Tap disabled={busy} style={[s.darkButton, { backgroundColor: colors.accent }]} onPress={() => { void setRealReminder(); }} testID="recovery-reminder-confirm">
                        <Text style={[s.darkText, { color: colors.onAccent }]}>确认提醒</Text>
                      </Tap>
                    </View>
                  </View>
                ) : null}

                {mode === 'agent' && reminder ? (
                  <View style={[s.dataBox, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                    <Text style={[s.cardTitle, { color: colors.text }]}>已设定的系统提醒</Text>
                    <Text style={[s.basis, { color: colors.text2 }]}>{new Date(reminder.at).toLocaleString()} · {reminder.title}</Text>
                    <Tap disabled={busy} onPress={() => { void cancelReminder(); }} style={{ paddingVertical: 6 }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.danger }}>取消提醒</Text>
                    </Tap>
                  </View>
                ) : null}

                {error ? (
                  <View style={[s.error, { backgroundColor: colors.bg, borderColor: colors.hairline }]} testID="recovery-error">
                    <Text style={[s.basis, { color: colors.text2 }]}>{error}</Text>
                    <Tap disabled={busy} onPress={() => { void send('', true); }} style={{ paddingTop: 8 }} testID="recovery-retry">
                      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.blue }}>重试这条消息 ›</Text>
                    </Tap>
                  </View>
                ) : null}

                {notice ? <Text style={[s.notice, { color: colors.indigo }]} accessibilityLiveRegion="polite">{notice}</Text> : null}
                <Text style={[s.footerNote, { color: colors.text3 }]}>
                  {mode === 'demo' ? '预设交互示例 · 切换上方时段可体验完整三幕' : '会话保存在本机 · 日程可直接告诉我'}
                </Text>
              </ScrollView>
            </BlurTargetView>

            <View
              style={s.bottom}
              testID="recovery-floating-dock"
              onLayout={(event) => {
                const height = Math.round(event.nativeEvent.layout.height);
                setDockHeight((previous) => (Math.abs(previous - height) > 1 ? height : previous));
              }}
            >
              <FloatingChoices
                choices={choices}
                disabled={busy || !ready}
                onChoose={(reply) => { void send(reply); }}
                testIDPrefix="recovery-quick"
                blurTarget={blurTarget}
                tone={tone}
                textColor={colors.text}
                iconColor={colors.text2}
              />
              <FlowSurface
                tone={tone}
                style={[
                  s.composer,
                  {
                    backgroundColor: isDark ? 'rgba(28, 28, 34, 0.92)' : 'rgba(255, 255, 255, 0.90)',
                    borderColor: colors.hairline,
                  },
                ]}
                blurTarget={blurTarget}
                animate={false}
                testID="recovery-composer-glass"
              >
                <ConversationOrb active={Boolean(pendingId)} input={input} />
                <TextInput
                  value={input}
                  onChangeText={setInput}
                  placeholder="说说你现在的感受或安排…"
                  placeholderTextColor={colors.text3}
                  style={[s.input, { color: colors.text }]}
                  onSubmitEditing={() => { void send(input); }}
                  returnKeyType="send"
                  editable={!busy && ready}
                  maxLength={2000}
                  testID="recovery-input"
                  accessibilityLabel="聊聊睡眠与恢复"
                />
                <Tap
                  disabled={!pendingId && (!input.trim() || busy || !ready)}
                  onPress={() => { if (pendingId) request.current?.abort(); else void send(input); }}
                  style={[
                    s.send,
                    { backgroundColor: colors.accent },
                    !pendingId && (!input.trim() || busy) && s.disabled,
                  ]}
                  testID="recovery-send"
                  accessibilityLabel={pendingId ? '停止回复' : '发送'}
                >
                  <Ionicons name={pendingId ? 'stop' : 'arrow-up'} size={pendingId ? 14 : 18} color={colors.onAccent} />
                </Tap>
              </FlowSurface>
            </View>
          </KeyboardAvoidingView>
        </ConversationGlassContext.Provider>
      </SafeAreaView>
    </Modal>
  );
}

const HEALTH_LABELS: Record<string, string> = {
  sleep_hours: '睡眠时长（小时）',
  hrv_ms: 'HRV（ms）',
  resting_hr: '静息心率（次/分）',
  steps: '步数',
  active_kcal: '活动热量（kcal）',
  training_done: '训练完成',
  meals_today: '今日餐次',
  free_minutes: '空闲分钟',
  budget_left: '剩余预算（元）',
  water_ml: '今日饮水（ml）',
  fridge: '现有食材',
};

const s = StyleSheet.create({
  safe: { flex: 1 },
  ambientIndigo: { position: 'absolute', top: '12%', right: -90, width: 280, height: 320, borderRadius: 160 },
  ambientSky: { position: 'absolute', bottom: '14%', left: -100, width: 310, height: 330, borderRadius: 165 },
  container: { flex: 1, width: '100%', maxWidth: 460, alignSelf: 'center' },
  nav: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  navButton: { minWidth: 68, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
  navText: { fontSize: 16, fontWeight: '500' },
  navTitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  modeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 10 },
  modeSwitch: { flexDirection: 'row', padding: 3, borderRadius: 11, borderWidth: StyleSheet.hairlineWidth },
  modeButton: { paddingHorizontal: 14, minHeight: 32, justifyContent: 'center', borderRadius: 9 },
  modeSelected: { boxShadow: '0 1px 4px rgba(0,0,0,0.16)' },
  modeText: { fontSize: 12.5, fontWeight: '500' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  meta: { fontSize: 11.5, lineHeight: 16, fontWeight: '500' },
  periods: { flexDirection: 'row', paddingHorizontal: 20, gap: 8, marginBottom: 6 },
  period: {
    flex: 1,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  periodText: { fontSize: 12.5, fontWeight: '500' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 24 },
  intro: { alignItems: 'center', paddingTop: 20, paddingBottom: 16 },
  moon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.8, marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 12.5, marginTop: 6, textAlign: 'center', lineHeight: 18 },
  dataLink: {
    alignSelf: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  dataText: { fontSize: 12, fontWeight: '500' },
  dataBox: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 18,
    gap: 8,
    marginBottom: 16,
  },
  messages: { gap: 14, marginBottom: 18 },
  assistantWrap: {
    padding: 16,
    borderBottomLeftRadius: 6,
  },
  speaker: { fontSize: 11, fontWeight: '600', marginBottom: 5, letterSpacing: 0.2 },
  assistant: { fontSize: 15, lineHeight: 24 },
  userWrap: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderBottomRightRadius: 6,
  },
  userText: { fontSize: 14.5, color: '#FFFFFF', lineHeight: 21 },
  empty: { gap: 8, padding: 18, marginBottom: 20 },
  streamStatus: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  loading: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  card: {
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 16,
  },
  cardHeader: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: '700', lineHeight: 22, letterSpacing: -0.2 },
  draft: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  draftText: { fontSize: 11, fontWeight: '600' },
  planRow: { marginHorizontal: 18, paddingVertical: 12, flexDirection: 'row', gap: 14 },
  planLabel: { width: 78, fontSize: 12.5, lineHeight: 20, fontWeight: '500' },
  planValue: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  why: { flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 44, paddingHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth },
  whyText: { flex: 1, fontSize: 12.5, fontWeight: '600' },
  reason: { marginHorizontal: 18, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 14, gap: 10 },
  basis: { fontSize: 12.5, lineHeight: 20 },
  sourceLabel: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  evidence: { gap: 4, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  evidenceTitle: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  footnote: { fontSize: 11, lineHeight: 17 },
  footerNote: { textAlign: 'center', fontSize: 11, lineHeight: 18, marginTop: 6 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 18, paddingTop: 8, paddingBottom: 12 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 4,
    paddingRight: 6,
    minHeight: 52,
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)',
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    minHeight: 44,
    paddingHorizontal: 4,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' as never } : {}),
  },
  send: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  disabled: { opacity: 0.22 },
  error: { padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, marginBottom: 16 },
  notice: { fontSize: 12.5, fontWeight: '500', lineHeight: 20, marginVertical: 8, textAlign: 'center' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  timeInput: { flex: 1, minWidth: 0, borderRadius: 12, padding: 12, fontSize: 15 },
  darkButton: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12 },
  darkText: { fontSize: 13.5, fontWeight: '600' },
});
