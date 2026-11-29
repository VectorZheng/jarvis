import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { BlurTargetView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import React, { memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PlanItem } from '../companion/plannerClient';
import { roleToSketchName, SketchIcon } from '../components/SketchIcons';
import { tabBarInset } from '../components/TabBar';
import { type TabKey } from '../components/ui';
import { askAssistant, type AssistantReply } from '../recovery/client';
import { FloatingChoices } from '../recovery/FloatingChoices';
import { conversationOpening } from '../recovery/opening';
import type { Message } from '../recovery/types';
import { useReduceMotion } from '../talk/Drops';
import { hap } from '../talk/haptics';
import { HealthFollowPanel } from '../talk/HealthFollow';
import { buildFollowFromSnapshot, loadHealthSnapshot, MOCK_SNAPSHOT, postHealthSnapshot, type HealthSnapshot } from '../talk/healthSnapshot';
import { Tap } from '../talk/press';
import { AFTERNOON_HOME_THEME, type HomeTheme } from '../theme/homeTheme';
import { FONT_BODY, FONT_SERIF, useAppTheme } from '../theme/tokens';
import { answerFor, type ActionId, type Answer } from './answers';
import { loadHabit, recordTap, SEED } from './habits';
import { rankActions, themeForPeriod, type Greet, type Habit, type HomeAction } from './home.mjs';
import { HomeArrival } from './HomeArrival';
import { HomeConversation } from './HomeConversation';
import { createHomeDraft } from './HomeDraft';
import { DEFAULT_BASELINE, judge } from './nudge.mjs';
import { demoHour, dismissHome, getHome, NUDGE_TO_ACTION, tapHome, type Home, type Nudge } from './nudgeClient';
import { SeasonPicker, ThemeBackdrop, useSeasonScene } from './SeasonBackground';
import { VoiceBubble } from './VoiceBubble';
import { VoiceRecorder } from './VoiceRecorder';

const HOME_CHAT_STORE = 'jarvis-home-conversation-v1';

function clipNudge(text: string, max = 20) {
  const t = (text || '').trim();
  if ([...t].length <= max) return t;
  return [...t].slice(0, max).join('');
}

function answerToAssistantReply(a: Answer, topic: AssistantReply['topic']): AssistantReply {
  const rows: { label: string; value: string }[] = [];
  if (a.big) rows.push({ label: '当前指标', value: `${a.big.value} ${a.big.unit}`.trim() });
  rows.push({ label: '结论', value: a.conclusion });
  if (a.action) rows.push({ label: '建议动作', value: a.action });

  const quickMap: Record<string, string> = {
    train: '今晚练什么',
    dinner: '冰箱做晚饭',
    sleep: '看看昨晚睡眠与恢复',
    walk: '出去走走怎么安排',
    budget: '这周还能花多少',
    remind: '帮我安排今晚 22:30 睡前收尾',
  };

  return {
    reply: `${a.conclusion}${a.action ? ` ${a.action}` : ''}`,
    topic,
    confidence: 0.9,
    cards: [
      {
        title: a.title,
        rows,
        basis: a.why || '结合你当前的健康快照与规则引擎生成（非医疗建议）。',
        evidence_ids: [],
      },
    ],
    quick_replies: a.followups.slice(0, 2).map((id) => quickMap[id] ?? '先安排今天'),
    reminder_request: null,
  };
}

function buildLocalReply(
  utterance: string,
  snap: HealthSnapshot,
  j: ReturnType<typeof judge>,
): AssistantReply | null {
  const text = utterance.trim();
  if (!text) return null;

  if (/睡|恢复|困|累|熬夜|午睡/.test(text)) {
    return answerToAssistantReply(answerFor('sleep', snap, DEFAULT_BASELINE, j), 'sleep');
  }
  if (/练|运动|健身|拉伸|训练/.test(text)) {
    return answerToAssistantReply(answerFor('train', snap, DEFAULT_BASELINE, j), 'fitness');
  }
  if (/吃|晚饭|饮食|冰箱|做饭|餐/.test(text)) {
    return answerToAssistantReply(answerFor('dinner', snap, DEFAULT_BASELINE, j), 'diet');
  }
  if (/走|步数|散步|活动/.test(text)) {
    return answerToAssistantReply(answerFor('walk', snap, DEFAULT_BASELINE, j), 'fitness');
  }
  if (/钱|预算|花|开销/.test(text)) {
    return answerToAssistantReply(answerFor('budget', snap, DEFAULT_BASELINE, j), 'budget');
  }
  return null;
}

export type AgentScreenHandle = {
  openHealth: () => void;
  openRecovery: () => void;
  reset: () => void;
};

export const AgentScreen = memo(function AgentScreen({
  onNavigate,
  visible = true,
  onSnapshotSync,
  onThemeChange,
  actionsRef,
  nextPlanItem,
  focusRunning = false,
  secondsLeft = 0,
  onOpenHud,
  onGoSchedule,
  onOrchestrate,
}: {
  onNavigate?: (tab: TabKey) => void;
  activeTab?: TabKey;
  tabIndicator?: SharedValue<number>;
  visible?: boolean;
  onSnapshotSync?: (snap: HealthSnapshot) => void;
  onThemeChange?: (theme: HomeTheme) => void;
  actionsRef?: React.RefObject<AgentScreenHandle | null>;
  nextPlanItem?: PlanItem | null;
  focusRunning?: boolean;
  secondsLeft?: number;
  onOpenHud?: () => void;
  onGoSchedule?: () => void;
  onOrchestrate?: (utterance: string) => Promise<string | void>;
}) {
  const { isDark: appIsDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const homeBackdrop = useRef<View>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const rm = useReduceMotion();
  const [snap, setSnap] = useState<HealthSnapshot>(MOCK_SNAPSHOT);
  const [habit, setHabit] = useState<Habit>(SEED);
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [detailOpen, setDetailOpen] = useState(false);
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  const scene = useSeasonScene();
  const [draft] = useState(createHomeDraft);
  const inputValue = useSyncExternalStore(draft.subscribe, draft.getSnapshot, draft.getSnapshot);
  const [homeMessages, setHomeMessages] = useState<Message[]>([]);
  const [homeResult, setHomeResult] = useState<AssistantReply | null>(null);
  const [homeChatReady, setHomeChatReady] = useState(false);
  const [homePending, setHomePending] = useState('');
  const [homeBusy, setHomeBusy] = useState(false);
  const [homeError, setHomeError] = useState('');
  const homeRequest = useRef<AbortController | null>(null);
  const homeSequence = useRef(0);
  const scroll = useRef<ScrollView>(null);
  const baseline = DEFAULT_BASELINE;
  const j = useMemo(() => judge(snap as Record<string, unknown>, baseline), [snap, baseline]);
  const follow = useMemo(() => buildFollowFromSnapshot(snap), [snap]);
  const [ranked, setRanked] = useState<HomeAction[]>(() => rankActions(SEED, MOCK_SNAPSHOT as Record<string, unknown>, new Date()));
  const [greet, setGreet] = useState<Greet>({ primary: '下午好', secondary: null, period: 'afternoon' });
  const [serverTheme, setServerTheme] = useState<HomeTheme>(AFTERNOON_HOME_THEME);
  const [homeSource, setHomeSource] = useState<'pending' | Home['source']>('pending');

  const hasExplicitHourOverride = demoHour() !== null;
  const theme = useMemo<HomeTheme>(() => {
    if (hasExplicitHourOverride) return serverTheme;
    if (appIsDark) {
      return serverTheme.mode !== 'light'
        ? { ...serverTheme, background: '#1A1918' }
        : { ...themeForPeriod('late'), period: greet.period, background: '#1A1918' };
    }
    return serverTheme.mode === 'light'
      ? { ...serverTheme, background: '#FAF8F4' }
      : { ...themeForPeriod('afternoon'), period: greet.period, background: '#FAF8F4' };
  }, [appIsDark, greet.period, hasExplicitHourOverride, serverTheme]);

  useEffect(() => {
    onThemeChange?.(theme);
  }, [onThemeChange, theme]);

  const typingPulse = useSharedValue(0);
  const changeText = useCallback((next: string) => {
    draft.set(next);
    if (rm || !visible) return;
    cancelAnimation(typingPulse);
    typingPulse.set(withSequence(
      withTiming(1, { duration: 85, easing: Easing.out(Easing.cubic) }),
      withSpring(0, { damping: 14, stiffness: 170, mass: 0.6 }),
    ));
  }, [draft, rm, typingPulse, visible]);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: !rm }), 70);
  }, [rm]);

  const syncSnap = useCallback((next: HealthSnapshot) => {
    setSnap(next);
    onSnapshotSync?.(next);
    void getHome(next, habit, dismissed).then((home) => {
      setNudge(home.nudge); setRanked(home.actions); setGreet(home.greet); setServerTheme(home.theme); setHomeSource(home.source);
    });
  }, [dismissed, habit, onSnapshotSync]);

  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(HOME_CHAT_STORE).then((raw) => {
      if (!raw || !live) return;
      try {
        const saved = JSON.parse(raw) as { messages?: Message[]; result?: AssistantReply | null };
        if (Array.isArray(saved.messages)) setHomeMessages(saved.messages);
        if (saved.result) setHomeResult(saved.result);
      } catch { /* ignore */ }
    }).finally(() => { if (live) setHomeChatReady(true); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!homeChatReady) return;
    void AsyncStorage.setItem(HOME_CHAT_STORE, JSON.stringify({ messages: homeMessages.slice(-24), result: homeResult })).catch(() => {});
  }, [homeMessages, homeResult, homeChatReady]);

  const loadInitialHome = useCallback(async () => {
    const [s, h] = await Promise.all([loadHealthSnapshot(), loadHabit()]);
    setSnap(s); setHabit(h); onSnapshotSync?.(s);
    await postHealthSnapshot(s);
    const home = await getHome(s, h, []);
    setNudge(home.nudge); setRanked(home.actions); setGreet(home.greet); setServerTheme(home.theme); setHomeSource(home.source);
  }, [onSnapshotSync]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [s, h] = await Promise.all([loadHealthSnapshot(), loadHabit()]);
      if (!active) return;
      setSnap(s); setHabit(h); onSnapshotSync?.(s);
      await postHealthSnapshot(s);
      const home = await getHome(s, h, []);
      if (!active) return;
      setNudge(home.nudge); setRanked(home.actions); setGreet(home.greet); setServerTheme(home.theme); setHomeSource(home.source);
    })();
    return () => { active = false; };
  }, [onSnapshotSync]);

  const submit = useCallback(async (retry = false, choice?: string) => {
    const value = (choice ?? draft.getSnapshot()).trim();
    if ((!value && !retry) || homeRequest.current) return;
    const controller = new AbortController();
    homeRequest.current = controller;
    const turn = ++homeSequence.current;
    const messages: Message[] = retry ? homeMessages : [...homeMessages, { id: 'home-u-' + turn, role: 'user', content: value }];
    setHomeMessages(messages);
    setHomeResult(null);
    draft.set('');
    setHomeError('');
    setHomePending('');
    setHomeBusy(true);
    scrollToEnd();

    const isScheduleIntent = /安排|排好|日程|会议|加个|报告|提醒|改期|顺延/.test(value);

    try {
      const result = await askAssistant(messages, snap, { signal: controller.signal, onReply: setHomePending });
      if (controller.signal.aborted) return;
      if (isScheduleIntent && onOrchestrate) {
        void onOrchestrate(value);
      }
      const completed: Message[] = [...messages, { id: 'home-a-' + turn, role: 'assistant', content: result.reply, result }];
      setHomeMessages(completed);
      setHomeResult(result);
      scrollToEnd();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (isScheduleIntent && onOrchestrate) {
        try {
          const planReply = await onOrchestrate(value);
          const replyText = typeof planReply === 'string' && planReply
            ? planReply
            : '已为你理顺今天的安排，去「今日」或悬浮小窗就能随时开始。';
          const fallbackResult: AssistantReply = {
            reply: replyText,
            topic: 'general',
            confidence: 0.9,
            cards: [
              {
                title: '今天的安排已更新',
                rows: [
                  { label: '状态', value: '已写入今日时间轴（无冲突）' },
                  { label: '小提示', value: '点击悬浮小窗可以随时开启专注计时' },
                ],
                basis: '由本地日程助手生成；在「我的」填入 API Key 后可开启自由多轮大模型对话。',
                evidence_ids: [],
              },
            ],
            quick_replies: ['16:00加个30分钟会', '看看昨晚睡眠与恢复'],
            reminder_request: null,
          };
          setHomeMessages([...messages, { id: 'home-a-' + turn, role: 'assistant', content: replyText, result: fallbackResult }]);
          setHomeResult(fallbackResult);
          scrollToEnd();
          return;
        } catch { /* fall through */ }
      }
      const local = buildLocalReply(value, snap, j);
      if (local) {
        setHomeMessages([...messages, { id: 'home-a-' + turn, role: 'assistant', content: local.reply, result: local }]);
        setHomeResult(local);
        scrollToEnd();
        return;
      }
      setHomeError(error instanceof Error ? error.message : '对话暂时未连接，请先在「我的」配置 API Key 或点一下快捷话题。');
      scrollToEnd();
    } finally {
      homeRequest.current = null;
      setHomePending('');
      setHomeBusy(false);
    }
  }, [draft, homeMessages, j, onOrchestrate, scrollToEnd, snap]);

  useEffect(() => () => { homeRequest.current?.abort(); }, []);

  useImperativeHandle(actionsRef, () => ({
    openHealth: () => setDetailOpen(true),
    openRecovery: () => {
      setDetailOpen(false);
      onNavigate?.('talk');
      void submit(false, '结合我昨晚的睡眠状态，帮我安排今天的恢复节奏');
    },
    reset: () => {
      setHomeMessages([]);
      setHomeResult(null);
      setHomeError('');
      setDismissed([]);
      void loadInitialHome();
    },
  }), [loadInitialHome, onNavigate, submit]);

  const top3 = ranked.slice(0, 3);
  const opening = useMemo(() => conversationOpening(snap), [snap]);
  const homeChoices = homeMessages.length ? homeResult?.quick_replies || [] : [];

  const tap = async (id: ActionId) => {
    if (id === 'detail') { setDetailOpen(true); return; }
    if (['train', 'dinner', 'sleep', 'walk', 'budget'].includes(id)) {
      const h2 = await recordTap(habit, id);
      setHabit(h2);
      void tapHome(id, snap, h2, dismissed).then((hm) => {
        setRanked(hm.actions); setGreet(hm.greet); setServerTheme(hm.theme); setHomeSource(hm.source);
      });
    }
    hap.success();
    const labelMap: Partial<Record<ActionId, string>> = {
      sleep: '昨晚睡得怎么样？',
      train: '今晚练点什么好？',
      dinner: '冰箱里的菜怎么做晚饭？',
      walk: '今天走得够不够？',
      budget: '这周还能花多少？',
      remind: '帮我安排今晚 22:30 准备睡觉',
      detail: '查看健康详情',
      short10: '只练 10 分钟怎么安排？',
      tomorrow: '明天早上怎么安排？',
    };
    const topicMap: Partial<Record<ActionId, AssistantReply['topic']>> = {
      sleep: 'sleep',
      train: 'fitness',
      dinner: 'diet',
      walk: 'fitness',
      budget: 'budget',
      remind: 'sleep',
      detail: 'general',
      short10: 'fitness',
      tomorrow: 'general',
    };
    const turn = ++homeSequence.current;
    const ans = answerFor(id, snap, baseline, j);
    const replyObj = answerToAssistantReply(ans, topicMap[id] ?? 'general');
    const userMsg: Message = { id: 'home-u-' + turn, role: 'user', content: labelMap[id] ?? '聊聊这个' };
    const botMsg: Message = { id: 'home-a-' + turn, role: 'assistant', content: replyObj.reply, result: replyObj };
    setHomeError('');
    setHomeMessages((prev) => [...prev, userMsg, botMsg]);
    setHomeResult(replyObj);
    scrollToEnd();
  };

  const onLook = () => {
    const a = nudge?.actions.find((x) => x.id !== 'dismiss');
    const id = (a && NUDGE_TO_ACTION[a.id]) || 'train';
    setNudge(null);
    void tap(id);
  };
  const onDismiss = async () => {
    if (!nudge) return;
    const d = [...dismissed, nudge.id];
    setDismissed(d);
    const hm = await dismissHome(nudge.id, snap, habit, dismissed);
    setNudge(hm.nudge); setRanked(hm.actions); setGreet(hm.greet); setServerTheme(hm.theme); setHomeSource(hm.source);
  };

  const dark = theme.mode !== 'light';
  const primaryInk = dark ? '#F3EFE8' : '#26231F';
  const secondaryInk = dark ? '#ABA59B' : '#6B655D';
  const mutedInk = dark ? '#7C776E' : '#968F86';
  const pillSurface = dark ? 'rgba(243, 239, 232, 0.07)' : 'rgba(62, 54, 46, 0.06)';
  const cardBg = dark ? '#242320' : '#FFFFFF';
  const hairline = dark ? 'rgba(243, 239, 232, 0.10)' : 'rgba(62, 54, 46, 0.10)';
  const clay = dark ? '#D97757' : '#C96442';
  const navBottomPad = tabBarInset(insets.bottom);
  const inChat = homeMessages.length > 0;
  const hasText = Boolean(inputValue.trim());

  const renderComposerCard = () => (
    <View
      style={[
        st.claudeComposer,
        {
          backgroundColor: cardBg,
          borderColor: hairline,
        },
      ]}
      testID="home-input-dock"
    >
      <TextInput
        testID="agent-input"
        value={inputValue}
        onChangeText={changeText}
        placeholder="想聊点什么，或者让我帮你把今天理顺…"
        placeholderTextColor={mutedInk}
        accessibilityLabel="和 Jarvis 说话"
        multiline
        style={[
          st.claudeInput,
          { color: primaryInk },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as never),
        ]}
        onSubmitEditing={() => { void submit(); }}
        returnKeyType="send"
        maxLength={2000}
        editable={!homeBusy}
      />
      <View style={st.composerFooter}>
        <View style={st.composerTools}>
          <Tap
            testID="agent-orb"
            accessibilityRole="button"
            accessibilityLabel="语音输入"
            disabled={homeBusy}
            onPress={() => { Keyboard.dismiss(); setVoiceOpen(true); }}
            style={[st.toolPill, { backgroundColor: pillSurface }]}
          >
            <SketchIcon name="mic" size={15} color={secondaryInk} />
            <Text style={[st.toolPillTxt, { color: secondaryInk }]}>语音</Text>
          </Tap>
          {nextPlanItem ? (
            <Tap
              testID="home-live-strip"
              onPress={onOpenHud ?? onGoSchedule}
              style={[st.toolPill, { backgroundColor: pillSurface, maxWidth: 196 }]}
            >
              <View style={[st.liveDot, { backgroundColor: focusRunning ? '#6FA37A' : clay }]} />
              <Text style={[st.toolPillTxt, { color: primaryInk }]} numberOfLines={1}>
                {focusRunning
                  ? `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')} · ${nextPlanItem.title}`
                  : `${nextPlanItem.start} ${nextPlanItem.title}`}
              </Text>
            </Tap>
          ) : null}
        </View>

        <Tap
          testID="agent-send"
          accessibilityRole="button"
          feedback="light"
          disabled={!hasText || homeBusy}
          onPress={() => { void submit(); }}
          style={[
            st.sendBtn,
            { backgroundColor: hasText ? clay : pillSurface },
          ]}
          accessibilityLabel="发送"
        >
          <SketchIcon name="send" size={16} color={hasText ? '#FFFFFF' : mutedInk} />
        </Tap>
      </View>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={[st.screen, { backgroundColor: dark ? '#1A1918' : '#FAF8F4' }]}
      enabled={visible}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={insets.top}
      testID="agent-screen"
      accessibilityLabel={`home-${homeSource}-${greet.period}-${theme.mode}-${theme.background}`}
    >
      {visible ? <StatusBar style={dark ? 'light' : 'dark'} /> : null}

      <BlurTargetView ref={homeBackdrop} style={StyleSheet.absoluteFill}>
        <ThemeBackdrop scene={scene.scene} mode={theme.mode} styleMode={scene.styleMode} reduceMotion={rm} />
      </BlurTargetView>

      {/* Minimal Claude-style Top Bar */}
      <View style={st.header}>
        <View style={st.brandRow}>
          <VoiceBubble size={20} active={false} reduceMotion={rm} pulse={typingPulse} />
          <Text style={[st.brand, { color: primaryInk }]}>Jarvis</Text>
        </View>
        <View style={st.headerActions}>
          {inChat ? (
            <Tap
              testID="home-new-chat"
              accessibilityRole="button"
              onPress={() => { setHomeMessages([]); setHomeResult(null); setHomeError(''); }}
              style={[st.topPill, { backgroundColor: pillSurface }]}
            >
              <Ionicons name="create-outline" size={14} color={primaryInk} />
              <Text style={[st.topPillTxt, { color: primaryInk }]}>新对话</Text>
            </Tap>
          ) : (
            <Tap
              testID="background-preset"
              accessibilityRole="button"
              onPress={() => setBackgroundOpen(true)}
              style={[st.topPill, { backgroundColor: pillSurface }]}
            >
              <Text style={[st.topPillTxt, { color: secondaryInk }]}>{scene.label}</Text>
            </Tap>
          )}
          <Tap
            onPress={() => setDetailOpen(true)}
            testID="agent-health"
            accessibilityRole="button"
            style={[st.topPill, { backgroundColor: pillSurface }]}
          >
            <SketchIcon name="heart" size={14} color="#D97757" />
            <Text style={[st.topPillTxt, { color: primaryInk }]}>
              {typeof snap.sleep_hours === 'number' ? `${snap.sleep_hours}h` : '健康'}
            </Text>
          </Tap>
        </View>
      </View>

      {inChat ? (
        <>
          <ScrollView
            ref={scroll}
            style={st.mainScroll}
            contentContainerStyle={st.chatScrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            testID="home-hero"
          >
            <HomeConversation
              theme={theme}
              messages={homeMessages}
              result={homeResult}
              busy={homeBusy}
              pending={homePending}
              error={homeError}
              onRetry={() => { void submit(true); }}
              onReset={() => { setHomeMessages([]); setHomeResult(null); setHomeError(''); }}
              onOpenToday={() => onNavigate?.('today')}
              onOpenSettings={() => onNavigate?.('me')}
            />
          </ScrollView>

          <View style={[st.chatBottomDock, { paddingBottom: navBottomPad + 8 }]}>
            {homeChoices.length > 0 && !homeBusy ? (
              <FloatingChoices
                choices={homeChoices}
                disabled={homeBusy}
                onChoose={(value) => { void submit(false, value); }}
                testIDPrefix="home-opening-choice"
                blurTarget={homeBackdrop}
                textColor={primaryInk}
                iconColor={secondaryInk}
                tone={dark ? 'dark' : 'light'}
              />
            ) : null}
            <View style={{ paddingHorizontal: 16 }}>
              {renderComposerCard()}
            </View>
          </View>
        </>
      ) : (
        /* Claude-Style Centered Cozy Everyday Welcome Layout */
        <ScrollView
          ref={scroll}
          style={st.mainScroll}
          contentContainerStyle={[st.welcomeContainer, { paddingBottom: navBottomPad + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          testID="home-hero"
        >
          <View style={st.welcomeCenter} testID="agent-greet">
            <HomeArrival active={visible} reduceMotion={rm} style={st.emblemWrap}>
              <VoiceBubble size={68} mood="idle" active={visible && !backgroundOpen && !detailOpen && !voiceOpen} reduceMotion={rm} pulse={typingPulse} />
            </HomeArrival>

            <HomeArrival active={visible} reduceMotion={rm} delay={40}>
              <Text style={[st.welcomeTitle, { color: primaryInk }]} testID="greet-primary">
                {greet.primary}，今天想先理顺什么？
              </Text>
            </HomeArrival>

            <HomeArrival active={visible} reduceMotion={rm} delay={75}>
              <Text style={[st.welcomeSub, { color: secondaryInk }]} testID="home-opening-observation">
                {opening.observation}
              </Text>
            </HomeArrival>
          </View>

          {/* Center-Focus Claude Composer Card */}
          <View style={st.welcomeComposerWrap}>
            {renderComposerCard()}
          </View>

          {/* Soft Everyday Starter Pills with Beside Hand-Drawn Monoline Icons */}
          <View style={st.starterWrap} testID="action-list">
            <Tap
              testID="home-opening-choice-0"
              accessibilityRole="button"
              onPress={() => { void submit(false, '先安排今天'); }}
              pressScale={0.97}
              style={[
                st.starterPill,
                {
                  backgroundColor: dark ? 'rgba(217, 119, 87, 0.14)' : 'rgba(201, 100, 66, 0.08)',
                  borderColor: dark ? 'rgba(217, 119, 87, 0.28)' : 'rgba(201, 100, 66, 0.20)',
                },
              ]}
            >
              <SketchIcon name="sparkles" size={15} color={clay} />
              <Text style={[st.starterTxt, { color: primaryInk }]}>先安排今天</Text>
            </Tap>

            {top3.slice(0, 3).map((a) => (
              <Tap
                key={a.id}
                testID={`act-${a.id}`}
                accessibilityRole="button"
                onPress={() => { void tap(a.id); }}
                pressScale={0.97}
                style={[
                  st.starterPill,
                  { backgroundColor: cardBg, borderColor: hairline },
                ]}
              >
                <SketchIcon name={roleToSketchName(a.id)} size={15} color={secondaryInk} />
                <Text style={[st.starterTxt, { color: primaryInk }]}>{a.label}</Text>
              </Tap>
            ))}
          </View>

          {/* Subtle Single-Line Nudge Note at Bottom */}
          {nudge ? (
            <View style={[st.nudgeNote, { backgroundColor: pillSurface, borderColor: hairline }]} testID="nudge-row">
              <Text style={[st.nudgeNoteTxt, { color: secondaryInk }]} numberOfLines={1} testID="nudge-text">
                小提醒：{clipNudge(nudge.text)}
              </Text>
              <Tap testID="nudge-look" onPress={onLook} style={st.nudgeAction}>
                <Text style={[st.nudgeActionTxt, { color: clay }]}>看看 ›</Text>
              </Tap>
              <Tap testID="nudge-dismiss" feedback={false} onPress={onDismiss} style={{ padding: 2 }}>
                <Ionicons name="close" size={13} color={mutedInk} />
              </Tap>
            </View>
          ) : null}
        </ScrollView>
      )}

      <VoiceRecorder
        visible={voiceOpen && visible}
        onClose={() => setVoiceOpen(false)}
        onUseTranscript={(text) => {
          void submit(false, text);
        }}
      />

      <HealthFollowPanel
        visible={detailOpen}
        onOpenRecovery={() => {
          setDetailOpen(false);
          onNavigate?.('talk');
          void submit(false, '结合我昨晚的睡眠状态，帮我安排今天的恢复节奏');
        }}
        follow={follow}
        snapshot={snap}
        reduceMotion={rm}
        onSnapshot={syncSnap}
        onClose={() => setDetailOpen(false)}
      />

      <SeasonPicker
        visible={backgroundOpen}
        current={scene.preset}
        styleMode={scene.styleMode}
        onStyleModeChange={scene.selectStyleMode}
        reduceMotion={rm}
        onClose={() => setBackgroundOpen(false)}
        onSelect={scene.select}
      />
    </KeyboardAvoidingView>
  );
});

const st = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    height: 50,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontFamily: FONT_SERIF, fontSize: 19, fontWeight: '600', letterSpacing: 0.2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  topPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 999,
  },
  topPillTxt: { fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: '500' },

  mainScroll: { flex: 1 },
  chatScrollContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 20, flexGrow: 1 },
  chatBottomDock: { paddingTop: 8, gap: 10 },

  welcomeContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 22,
  },
  welcomeCenter: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
  },
  emblemWrap: { marginBottom: 4 },
  welcomeTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 27,
    lineHeight: 36,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  welcomeSub: {
    fontFamily: FONT_BODY,
    fontSize: 14.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 330,
  },

  welcomeComposerWrap: { width: '100%' },
  claudeComposer: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 12,
    boxShadow: '0 8px 28px rgba(0, 0, 0, 0.16)',
  },
  claudeInput: {
    fontFamily: FONT_BODY,
    fontSize: 15.5,
    lineHeight: 22,
    minHeight: 44,
    maxHeight: 110,
    textAlignVertical: 'top',
  },
  composerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  composerTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  toolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  toolPillTxt: { fontFamily: FONT_BODY, fontSize: 12, fontWeight: '500' },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },

  starterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 9,
  },
  starterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  starterTxt: { fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: '500' },

  nudgeNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  nudgeNoteTxt: { fontFamily: FONT_BODY, fontSize: 12.5, flex: 1 },
  nudgeAction: { paddingHorizontal: 4, paddingVertical: 2 },
  nudgeActionTxt: { fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: '600' },
});
