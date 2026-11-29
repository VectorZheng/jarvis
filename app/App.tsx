import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurTargetView } from 'expo-blur';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  confirmRole, deleteRule, fetchCompare, fetchCouncil, fetchRoles, fetchRules, fetchServerHealth, fireRole, postFeedback, previewRole,
  RejectError, resetDemo, type Sourced,
} from './src/api/council';
import {
  closeDesktopFloatingHud,
  isDesktopPiPSupported,
  openDesktopFloatingHud,
  updateDesktopFloatingHud,
} from './src/companion/desktopPiP';
import { FloatingJarvis } from './src/companion/FloatingJarvis';
import {
  clearLocalPlan,
  fetchPlan,
  getNextActionableItem,
  itemDurationMinutes,
  orchestrateUtterance,
  updatePlanItem,
  type DayPlan,
  type PlanItemAction,
} from './src/companion/plannerClient';
import { tabBarInset, useTabIndicator } from './src/components/TabBar';
import { NavBar, PrimaryButton, TabBar, type TabKey } from './src/components/ui';
import { Habits, HireFlow, HireFooter, Me, RoleDetail, type ServerHealth, Team } from './src/screens/Others';
import { Today, type TodaySegment } from './src/screens/Today';
import { AgentScreen, type AgentScreenHandle } from './src/agent/AgentScreen';
import { ScreenArrival } from './src/components/ScreenArrival';
import { SpinRevealSplash } from './src/components/SpinRevealSplash';
import { clearLocalHealthCache, loadHealthHistory, type HealthSnapshot } from './src/talk/healthSnapshot';
import { AFTERNOON_HOME_THEME, type HomeTheme } from './src/theme/homeTheme';
import { AppThemeProvider, space, useAppTheme } from './src/theme/tokens';
import {
  DEMO_DEFAULTS, type CompareResult, type CouncilStatus, type HabitRule, type HandoffCardData, type HealthHistoryDay, type Role, type RolePreview,
} from './src/types';

type Route = { name: 'detail'; roleId: string; from: TabKey } | { name: 'hire'; from: TabKey } | null;

const FLOATING_STORE_KEY = 'jarvis_floating_enabled_v1';

function DemoScene() {
  const { isDark, colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('talk');
  const [todaySeg, setTodaySeg] = useState<TodaySegment>('plan');
  const indicator = useTabIndicator(tab);
  const blurTarget = useRef<View>(null);
  const navigationInset = tabBarInset(insets.bottom);
  const [route, setRoute] = useState<Route>(null);
  const [status, setStatus] = useState<CouncilStatus>({ ...DEMO_DEFAULTS });
  const [roles, setRoles] = useState<Role[]>([]);
  const [rules, setRules] = useState<HabitRule[]>([]);
  const [card, setCard] = useState<Sourced<HandoffCardData> | null>(null);
  const [compare, setCompare] = useState<CompareResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [fallbackErr, setFallbackErr] = useState<string | null>(null);
  const [feedbackRole, setFeedbackRole] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hireStep, setHireStep] = useState<1 | 2 | 3>(1);
  const [need, setNeed] = useState('');
  const [preview, setPreview] = useState<RolePreview | null>(null);
  const [hireErr, setHireErr] = useState<string | null>(null);
  const [newIds, setNewIds] = useState<string[]>([]);
  const [snapshot, setSnapshot] = useState<HealthSnapshot | null>(null);
  const [history, setHistory] = useState<HealthHistoryDay[]>([]);
  const [serverHealth, setServerHealth] = useState<ServerHealth>({ online: false, llmConfigured: false });
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [homeTheme, setHomeTheme] = useState<HomeTheme>(AFTERNOON_HOME_THEME);
  const agentRef = useRef<AgentScreenHandle | null>(null);

  // J.A.R.V.I.S. Real-Time Companion & Floating Window State
  const [plan, setPlan] = useState<DayPlan | null>(null);
  const [planBusy, setPlanBusy] = useState(false);
  const [planReply, setPlanReply] = useState<string | null>(null);
  const [floatingEnabled, setFloatingEnabled] = useState(true);
  const [hudOpen, setHudOpen] = useState(false);
  const [focusRunning, setFocusRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [desktopPiPOpen, setDesktopPiPOpen] = useState(false);
  const [pipNotice, setPipNotice] = useState<string | null>(null);
  const [splashVisible, setSplashVisible] = useState(true);

  const currentPlanItem = useMemo(() => getNextActionableItem(plan), [plan]);
  const nextUpPlanItem = useMemo(() => {
    if (!plan?.items?.length) return null;
    const pending = plan.items.filter((it) => (it.status === 'pending' || it.status === 'active') && it.id !== currentPlanItem?.id);
    return pending[0] ?? null;
  }, [plan, currentPlanItem]);

  const refreshPlan = useCallback(async () => {
    const p = await fetchPlan();
    setPlan(p);
    const first = getNextActionableItem(p);
    if (first) {
      setSecondsLeft(Math.min(60, Math.max(15, itemDurationMinutes(first))) * 60);
    }
  }, []);

  const toggleFloating = useCallback((next: boolean) => {
    setFloatingEnabled(next);
    if (!next) setHudOpen(false);
    void AsyncStorage.setItem(FLOATING_STORE_KEY, next ? '1' : '0').catch(() => {});
  }, []);

  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(FLOATING_STORE_KEY).then((v) => {
      if (live && v === '0') setFloatingEnabled(false);
    }).catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [focusRunning]);

  useEffect(() => {
    if (!desktopPiPOpen) return;
    updateDesktopFloatingHud({
      focusRunning,
      secondsLeft,
      currentItem: currentPlanItem,
      nextItem: nextUpPlanItem,
      summary: planReply || plan?.summary || '',
    });
  }, [desktopPiPOpen, focusRunning, secondsLeft, currentPlanItem, nextUpPlanItem, planReply, plan]);

  const handleOrchestrate = useCallback(async (utterance: string): Promise<string> => {
    setPlanBusy(true);
    try {
      const base = plan ?? (await fetchPlan());
      const res = await orchestrateUtterance(utterance, base);
      setPlan(res.plan);
      setPlanReply(res.reply);
      return res.reply;
    } finally {
      setPlanBusy(false);
    }
  }, [plan]);

  const handlePlanAction = useCallback(async (id: string, action: PlanItemAction, minutes = 15) => {
    const base = plan ?? (await fetchPlan());
    const res = await updatePlanItem(id, action, base, minutes);
    setPlan(res.plan);
    setPlanReply(res.message);
    if (action === 'start') {
      const item = res.plan.items.find((it) => it.id === id);
      if (item) setSecondsLeft(Math.min(60, Math.max(15, itemDurationMinutes(item))) * 60);
      setFocusRunning(true);
    } else if (action === 'done' || action === 'skip' || action === 'delete') {
      setFocusRunning(false);
      const next = getNextActionableItem(res.plan);
      if (next) setSecondsLeft(Math.min(60, Math.max(15, itemDurationMinutes(next))) * 60);
    }
  }, [plan]);

  const handleToggleFocus = useCallback(() => {
    if (!focusRunning && currentPlanItem && currentPlanItem.status !== 'active') {
      void handlePlanAction(currentPlanItem.id, 'start');
      return;
    }
    setFocusRunning((r) => !r);
  }, [focusRunning, currentPlanItem, handlePlanAction]);

  const handleResetFocus = useCallback(() => {
    setFocusRunning(false);
    setSecondsLeft(currentPlanItem ? Math.min(60, Math.max(15, itemDurationMinutes(currentPlanItem))) * 60 : 25 * 60);
  }, [currentPlanItem]);

  const handleLaunchDesktopPiP = useCallback(async () => {
    setPipNotice(null);
    if (!isDesktopPiPSupported()) {
      setPipNotice('当前浏览器暂不支持桌面置顶悬浮窗（请使用 Chrome / Edge 桌面端），应用内悬浮胶囊已为你保持开启。');
      return;
    }
    const ok = await openDesktopFloatingHud(
      {
        focusRunning,
        secondsLeft,
        currentItem: currentPlanItem,
        nextItem: nextUpPlanItem,
        summary: planReply || plan?.summary || '',
      },
      {
        onToggleFocus: () => { handleToggleFocus(); },
        onCompleteCurrent: () => {
          if (currentPlanItem) void handlePlanAction(currentPlanItem.id, 'done');
        },
        onSnoozeCurrent: () => {
          if (currentPlanItem) void handlePlanAction(currentPlanItem.id, 'snooze', 15);
        },
        onClosed: () => setDesktopPiPOpen(false),
      },
    );
    if (ok) {
      setDesktopPiPOpen(true);
    } else {
      setPipNotice('未能弹出桌面置顶窗口，请检查浏览器弹窗权限或继续使用应用内悬浮窗。');
    }
  }, [focusRunning, secondsLeft, currentPlanItem, nextUpPlanItem, planReply, plan, handleToggleFocus, handlePlanAction]);

  const labels = useMemo(() => Object.fromEntries(roles.map((r) => [r.id, r.name])), [roles]);
  const hasBudget = roles.some((r) => r.id === 'ledger' || r.state_fields?.some((f) => f.key === 'budget_left'));
  const hasHydration = roles.some((r) => r.id === 'hydration' || r.state_fields?.some((f) => f.key === 'water_ml'));
  const note = (r: Sourced<unknown>) => { if (r.source === 'fallback') setFallbackErr(r.error ?? '接口失败'); };

  const refreshServerHealth = useCallback(async () => {
    const h = await fetchServerHealth();
    setServerHealth(h);
  }, []);

  const refreshHistory = useCallback(async () => {
    const days = await loadHealthHistory();
    setHistory(days);
  }, []);

  const applySnapshotToStatus = useCallback((snap: HealthSnapshot) => {
    setStatus((prev) => ({
      ...prev,
      sleep_hours: typeof snap.sleep_hours === 'number' && Number.isFinite(snap.sleep_hours) ? snap.sleep_hours : prev.sleep_hours,
      free_minutes: typeof snap.free_minutes === 'number' && Number.isFinite(snap.free_minutes) ? snap.free_minutes : prev.free_minutes,
      fridge: Array.isArray(snap.fridge) && snap.fridge.length ? snap.fridge : prev.fridge,
      budget_left: typeof snap.budget_left === 'number' && Number.isFinite(snap.budget_left) ? snap.budget_left : prev.budget_left,
      water_ml: typeof snap.water_ml === 'number' && Number.isFinite(snap.water_ml) ? snap.water_ml : prev.water_ml,
    }));
  }, []);

  const handleSnapshotSync = useCallback((snap: HealthSnapshot) => {
    setSnapshot(snap);
    if (snap.source && snap.source !== 'mock') {
      applySnapshotToStatus(snap);
    }
    void refreshHistory();
  }, [applySnapshotToStatus, refreshHistory]);

  const refreshMeta = useCallback(async () => {
    const [ro, ru] = await Promise.all([fetchRoles(), fetchRules()]);
    setRoles(ro.data); setRules(ru.data); note(ro); note(ru);
    return ru.data;
  }, []);
  useEffect(() => {
    void refreshMeta();
    void refreshHistory();
    void refreshServerHealth();
    void refreshPlan();
  }, [refreshMeta, refreshHistory, refreshServerHealth, refreshPlan]);

  const runCouncil = useCallback(async (s: CouncilStatus, withCompare: boolean) => {
    setLoading(true);
    try {
      const r = await fetchCouncil(s); setCard(r); note(r);
      if (withCompare) { const c = await fetchCompare(s); setCompare(c.data); note(c); } else setCompare(null);
    } finally { setLoading(false); }
  }, []);

  const onCouncil = () => { setFallbackErr(null); void runCouncil(status, rules.length > 0); };
  const onStatusChange = (next: CouncilStatus) => { setStatus(next); setCard(null); setCompare(null); };

  const onFeedback = async (text: string) => {
    if (!card || !feedbackRole) return;
    setBusy(true);
    try {
      const r = await postFeedback(card.data.card_id, feedbackRole, text); note(r);
      setFeedbackRole(null);
      await refreshMeta();
      await runCouncil(status, true);
    } finally { setBusy(false); }
  };

  const onRevoke = async (id: string) => {
    const r = await deleteRule(id); note(r);
    await refreshMeta();
    await runCouncil(status, true);
  };

  const onFireRole = async (id: string) => {
    const r = await fireRole(id); note(r);
    setNewIds((ids) => ids.filter((x) => x !== id));
    setRoute(null);
    await refreshMeta();
    if (card) await runCouncil(status, rules.length > 0);
  };

  const onResetDemo = async () => {
    setResetting(true); setResetMsg(null);
    try {
      const r = await resetDemo(); note(r);
      await clearLocalHealthCache();
      await clearLocalPlan();
      closeDesktopFloatingHud();
      setDesktopPiPOpen(false);
      setFocusRunning(false);
      setPlanReply(null);
      setStatus({ ...DEMO_DEFAULTS });
      setCard(null); setCompare(null); setNewIds([]); setHistory([]); setSnapshot(null); setFallbackErr(null);
      agentRef.current?.reset();
      await refreshMeta();
      await refreshServerHealth();
      await refreshPlan();
      setResetMsg('已重置为初始演示状态');
    } finally {
      setResetting(false);
    }
  };

  const onOpenRole = async (roleId: string) => {
    setRoute({ name: 'detail', roleId, from: tab });
    if (!compare && rules.length) { const c = await fetchCompare(status); setCompare(c.data); note(c); }
  };

  const openHire = () => { setHireStep(1); setNeed(''); setPreview(null); setHireErr(null); setRoute({ name: 'hire', from: tab }); };

  const onPreview = async () => {
    setBusy(true); setHireErr(null); setPreview(null);
    try { const r = await previewRole(need.trim()); setPreview(r.data); note(r); }
    catch (e) { setHireErr(e instanceof RejectError ? e.message : `预览失败：${e instanceof Error ? e.message : e}`); }
    finally { setBusy(false); setHireStep(2); }
  };

  const onConfirm = async () => {
    setBusy(true); setHireErr(null);
    try {
      const r = await confirmRole(need.trim()); note(r);
      setNewIds((ids) => [...ids, r.data.id]);
      await refreshMeta();
      const next: CouncilStatus = {
        ...status,
        ...(r.data.id === 'ledger' ? { budget_left: status.budget_left ?? 300 } : {}),
        ...(r.data.id === 'hydration' ? { water_ml: status.water_ml ?? 600 } : {}),
      };
      setStatus(next);
      setRoute(null); setTodaySeg('day'); setTab('today');
      await runCouncil(next, false);
    } catch (e) { setHireErr(e instanceof RejectError ? e.message : `上岗失败：${e instanceof Error ? e.message : e}`); setHireStep(2); }
    finally { setBusy(false); }
  };

  const learned = useMemo(() => {
    if (!card) return null;
    const r = rules.find((x) => card.data.handoffs.some((h) => h.role === x.role));
    return r ? { role: r.role, text: r.text } : null;
  }, [card, rules]);

  const navigate = useCallback((next: TabKey) => { Keyboard.dismiss(); setTab(next); setFeedbackRole(null); }, []);
  const talkVisible = !route && tab === 'talk';
  const todayVisible = !route && tab === 'today';

  const hireProps = { step: hireStep, setStep: setHireStep, need, setNeed, preview, error: hireErr, busy, onPreview, onConfirm };

  let body: React.ReactNode; let footer: React.ReactNode = null;
  if (route?.name === 'detail') {
    body = <RoleDetail role={roles.find((r) => r.id === route.roleId)} rules={rules.filter((r) => r.role === route.roleId)} compare={compare} onRevoke={onRevoke} onFire={onFireRole} />;
  } else if (route?.name === 'hire') {
    body = <HireFlow {...hireProps} />; footer = <HireFooter {...hireProps} />;
  } else if (tab === 'today') {
    body = null;
    footer = todaySeg === 'day' ? <PrimaryButton testID="btn-council" label="让秘书团会商" loading={loading} onPress={onCouncil} /> : null;
  } else if (tab === 'team') body = <Team roles={roles} newIds={newIds} onOpen={onOpenRole} onHire={openHire} />;
  else if (tab === 'habits') body = <Habits rules={rules} roles={roles} onOpen={onOpenRole} onRevoke={onRevoke} />;
  else body = (
    <Me
      health={serverHealth}
      snapshotSource={snapshot?.source}
      historyCount={history.length}
      rulesCount={rules.length}
      rolesCount={roles.filter((r) => r.status !== 'placeholder').length}
      floatingEnabled={floatingEnabled}
      onToggleFloating={toggleFloating}
      desktopPiPOpen={desktopPiPOpen}
      desktopPiPSupported={isDesktopPiPSupported()}
      pipNotice={pipNotice}
      onLaunchDesktopPiP={() => { void handleLaunchDesktopPiP(); }}
      onRefreshStatus={() => { void refreshServerHealth(); }}
      onOpenHealth={() => { agentRef.current?.openHealth(); }}
      onOpenRecovery={() => { agentRef.current?.openRecovery(); }}
      onReplaySplash={() => setSplashVisible(true)}
      onResetDemo={() => { void onResetDemo(); }}
      resetting={resetting}
      resetMsg={resetMsg}
    />
  );

  const backLabel = route ? ({ talk: '开始', today: '今日', team: '秘书团', habits: '习惯', me: '我的' } as const)[route.from] : '';
  const effectiveDark = talkVisible ? homeTheme.mode !== 'light' : isDark;

  return (
    <View style={[styles.outerShell, { backgroundColor: colors.outerShell }]}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']} testID="demo-scene">
        <StatusBar style={effectiveDark ? 'light' : 'dark'} />
        <View
          style={[
            styles.col,
            { backgroundColor: colors.canvas },
            Platform.OS === 'web' && (isDark ? styles.webPhoneFrameDark : styles.webPhoneFrameLight),
          ]}
        >
          {route ? <NavBar title={route.name === 'hire' ? '扩编秘书' : '秘书详情'} backLabel={backLabel} onBack={() => setRoute(null)} /> : null}
          <BlurTargetView ref={blurTarget} style={{ flex: 1 }}>
            <ScreenArrival active={talkVisible}>
              <AgentScreen
                visible={talkVisible}
                activeTab="talk"
                tabIndicator={indicator}
                onNavigate={navigate}
                onSnapshotSync={handleSnapshotSync}
                onThemeChange={setHomeTheme}
                actionsRef={agentRef}
                nextPlanItem={currentPlanItem}
                focusRunning={focusRunning}
                secondsLeft={secondsLeft}
                onOpenHud={() => setHudOpen(true)}
                onGoSchedule={() => { setTodaySeg('plan'); setTab('today'); }}
                onOrchestrate={handleOrchestrate}
              />
            </ScreenArrival>
            <ScreenArrival active={todayVisible}>
              <ScrollView
                style={{ flex: 1, backgroundColor: colors.canvas }}
                contentContainerStyle={[styles.scroll, { paddingBottom: navigationInset + (todaySeg === 'day' ? 86 : 36) }]}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                testID="today-scroll"
              >
                <Today
                  seg={todaySeg}
                  onSegChange={setTodaySeg}
                  plan={plan}
                  planBusy={planBusy}
                  planReply={planReply}
                  focusRunning={focusRunning}
                  onOrchestrate={handleOrchestrate}
                  onPlanAction={handlePlanAction}
                  onOpenHud={() => setHudOpen(true)}
                  status={status}
                  onChange={onStatusChange}
                  hasBudget={hasBudget}
                  hasHydration={hasHydration}
                  card={card}
                  labels={labels}
                  learned={learned}
                  onOpenRole={onOpenRole}
                  feedbackRole={feedbackRole}
                  setFeedbackRole={setFeedbackRole}
                  onFeedback={onFeedback}
                  busy={busy}
                  councilLoading={loading}
                  fallbackErr={fallbackErr}
                  history={history}
                  rules={rules}
                  snapshotSource={snapshot?.source}
                  onSyncFromHealth={snapshot ? () => applySnapshotToStatus(snapshot) : undefined}
                />
              </ScrollView>
            </ScreenArrival>
            {!talkVisible && !todayVisible ? (
              <ScreenArrival key={route ? `${route.name}-${route.name === 'detail' ? route.roleId : ''}` : tab} active>
                <ScrollView
                  style={{ flex: 1, backgroundColor: colors.canvas }}
                  contentContainerStyle={[styles.scroll, { paddingBottom: (route ? insets.bottom : navigationInset) + (footer ? 88 : space.xl) }]}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {body}
                </ScrollView>
              </ScreenArrival>
            ) : null}
          </BlurTargetView>

          {footer ? (
            <View
              style={[
                styles.cta,
                {
                  backgroundColor: colors.ctaBg,
                  bottom: route ? 0 : navigationInset - 4,
                  paddingBottom: route ? Math.max(insets.bottom, space.sm) : space.sm,
                },
              ]}
            >
              {footer}
            </View>
          ) : null}

          {!route && floatingEnabled ? (
            <FloatingJarvis
              plan={plan}
              busy={planBusy}
              lastReply={planReply}
              focusRunning={focusRunning}
              secondsLeft={secondsLeft}
              expanded={hudOpen}
              onExpandedChange={setHudOpen}
              desktopPiPOpen={desktopPiPOpen}
              pipNotice={pipNotice}
              bottomInset={navigationInset}
              onOrchestrate={handleOrchestrate}
              onPlanAction={handlePlanAction}
              onToggleFocus={handleToggleFocus}
              onResetFocus={handleResetFocus}
              onLaunchDesktopPiP={() => { void handleLaunchDesktopPiP(); }}
              onGoSchedule={() => { setTodaySeg('plan'); setTab('today'); }}
            />
          ) : null}

          {!route ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
              <TabBar
                active={!route}
                chrome={talkVisible ? homeTheme : undefined}
                indicator={indicator}
                blurTarget={blurTarget}
                value={tab}
                onChange={navigate}
                bottom={insets.bottom}
              />
            </View>
          ) : null}

          <SpinRevealSplash
            visible={splashVisible}
            sleepHours={status.sleep_hours}
            taskCount={plan?.items?.length ?? 4}
            nextTaskTitle={currentPlanItem?.title}
            onEnter={() => setSplashVisible(false)}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

export default function App() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('jarvis-handwriting-fonts')) return;
    const link = document.createElement('link');
    link.id = 'jarvis-handwriting-fonts';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&display=swap';
    document.head.appendChild(link);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppThemeProvider>
          <DemoScene />
        </AppThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  outerShell: { flex: 1 },
  safe: { flex: 1 },
  col: { flex: 1, maxWidth: 440, width: '100%', alignSelf: 'center', overflow: 'hidden' },
  webPhoneFrameDark: {
    boxShadow: '0 0 0 1px rgba(255, 255, 255, 0.08), 0 20px 60px rgba(0, 0, 0, 0.70)',
  },
  webPhoneFrameLight: {
    boxShadow: '0 0 0 1px rgba(15, 23, 42, 0.05), 0 12px 44px rgba(15, 23, 42, 0.08)',
  },
  scroll: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: space.xl },
  cta: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 8,
    zIndex: 5,
  },
});
