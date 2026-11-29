import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, Modal, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { useAppTheme } from '../theme/tokens';
import { FRIDGE_KEYS, FRIDGE_LABELS, type MorningReportSummary } from '../types';
import { hap } from './haptics';
import {
  blocksFromSnapshot, healthKitAvailable, importMorningReport, persistAndMaybePost, SAMPLE_MORNING_REPORT, type HealthBlock, type HealthBlockId, type HealthSnapshot,
} from './healthSnapshot';
import { Tap } from './press';

const DAMP = 0.86;

const BLOCK_STYLE: Record<HealthBlockId, { icon: React.ComponentProps<typeof Ionicons>['name']; lightFg: string; darkFg: string; lightBg: string; darkBg: string }> = {
  sleep: { icon: 'bed', lightFg: '#5856D6', darkFg: '#8E8CFF', lightBg: 'rgba(88, 86, 214, 0.12)', darkBg: 'rgba(125, 122, 255, 0.20)' },
  activity: { icon: 'flame', lightFg: '#FF375F', darkFg: '#FF6482', lightBg: 'rgba(255, 55, 95, 0.12)', darkBg: 'rgba(255, 55, 95, 0.20)' },
  training: { icon: 'barbell', lightFg: '#30B350', darkFg: '#32D74B', lightBg: 'rgba(52, 199, 89, 0.13)', darkBg: 'rgba(48, 209, 88, 0.20)' },
  meals: { icon: 'nutrition', lightFg: '#FF9500', darkFg: '#FF9F0A', lightBg: 'rgba(255, 149, 0, 0.14)', darkBg: 'rgba(255, 159, 10, 0.20)' },
};

type Follow = { hint: string; plan: string; updates: { id: string; because: string; change: string; text?: string; facts?: { sleep_hours?: number } }[] };

type Props = {
  visible: boolean;
  follow: Follow;
  snapshot: HealthSnapshot;
  reduceMotion?: boolean;
  onSnapshot: (s: HealthSnapshot) => void;
  onClose: () => void;
  onOpenRecovery?: () => void;
};

export function HealthFollowPanel({ visible, follow, snapshot, reduceMotion, onSnapshot, onClose, onOpenRecovery }: Props) {
  const { isDark, colors } = useAppTheme();
  const { height } = useWindowDimensions();
  const sheetH = Math.min(height * 0.84, 700);
  const y = useRef(new Animated.Value(sheetH)).current;
  const blocks = useMemo(() => blocksFromSnapshot(snapshot), [snapshot]);
  const [detail, setDetail] = useState<HealthBlock | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBanner, setReportBanner] = useState<string | null>(null);
  const hk = healthKitAvailable();

  useEffect(() => {
    if (!visible) return;
    if (reduceMotion) { y.setValue(0); return; }
    y.setValue(sheetH);
    Animated.spring(y, { toValue: 0, damping: DAMP * 20, stiffness: 195, mass: 0.85, useNativeDriver: true }).start();
  }, [visible, sheetH, reduceMotion, y]);

  const close = () => {
    if (reduceMotion) { onClose(); return; }
    Animated.spring(y, { toValue: sheetH, damping: DAMP * 20, stiffness: 210, mass: 0.82, useNativeDriver: true }).start(({ finished }) => {
      if (finished) onClose();
    });
  };

  const connectHealth = () => {
    hap.light();
    setManualOpen(true);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={close} testID="follow-panel">
      <View style={st.root}>
        <Tap feedback="selection" style={st.dim} onPress={close} pressOpacity={1} pressScale={1} />
        <Animated.View
          style={[
            st.sheet,
            {
              height: sheetH,
              backgroundColor: isDark ? 'rgba(14, 14, 18, 0.96)' : 'rgba(242, 242, 247, 0.95)',
              borderColor: colors.hairline,
              transform: [{ translateY: y }],
            },
          ]}
          testID="follow-health-sheet"
        >
          <BlurView intensity={50} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
          <View style={st.inner}>
            <View style={[st.grab, { backgroundColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(60,60,67,0.20)' }]} />
            <View style={st.topRow}>
              <View style={{ flex: 1 }}>
                <Text style={[st.title, { color: colors.text }]}>健康摘要</Text>
                <Text style={[st.plan, { color: colors.text2 }]}>
                  {follow.plan || (snapshot.source === 'mock' ? '演示健康记录 · 尚未连接 Apple 健康' : '当前可用记录 · 动态同步至今日会商')}
                </Text>
              </View>
              <Tap feedback="selection" onPress={close} style={[st.closeCircle, { backgroundColor: colors.surface }]} accessibilityLabel="收起">
                <Ionicons name="close" size={18} color={colors.text2} />
              </Tap>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
              <View style={[st.inset, { backgroundColor: colors.bg, borderColor: colors.hairline }]} testID="health-blocks">
                {blocks.map((b, i) => {
                  const visual = BLOCK_STYLE[b.id];
                  const fg = isDark ? visual.darkFg : visual.lightFg;
                  const bg = isDark ? visual.darkBg : visual.lightBg;
                  return (
                    <Tap
                      key={b.id}
                      testID={`health-block-${b.id}`}
                      feedback="selection"
                      onPress={() => setDetail(b)}
                      style={[
                        st.row,
                        i < blocks.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
                      ]}
                    >
                      <View style={[st.blockIcon, { backgroundColor: bg }]}>
                        <Ionicons name={visual.icon} size={18} color={fg} />
                      </View>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={[st.rowTitle, { color: fg }]}>{b.title}</Text>
                        <Text style={[st.rowConcl, { color: colors.text }]} numberOfLines={2}>{b.conclusion}</Text>
                      </View>
                      <View style={st.numWrap}>
                        <Text style={[st.num, { color: colors.text }]}>{b.value}</Text>
                        {b.unit ? <Text style={[st.unit, { color: colors.text3 }]}>{b.unit}</Text> : null}
                      </View>
                    </Tap>
                  );
                })}
              </View>

              {follow.updates.length ? (
                <View style={[st.updatesCard, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <Ionicons name="sparkles" size={15} color={colors.indigo} />
                    <Text style={[st.sectionTitle, { color: colors.indigo }]}>根据数据自动调整</Text>
                  </View>
                  {follow.updates.map((u) => {
                    const sh = u.facts?.sleep_hours;
                    const line = u.text || `${u.because} → ${u.change}`;
                    const shown = typeof sh === 'number' && /只睡了\s*\d+(\.\d+)?\s*小时/.test(line)
                      ? line.replace(/只睡了\s*\d+(\.\d+)?\s*小时/, `只睡了 ${sh} 小时`)
                      : line;
                    return (
                      <View key={u.id} style={st.updateRow}>
                        <View style={[st.updateDot, { backgroundColor: colors.indigo }]} />
                        <Text style={[st.update, { color: colors.text }]}>{shown}</Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {onOpenRecovery ? (
                <View style={{ marginTop: 18 }}>
                  <Text style={[st.section, { color: colors.text2 }]}>专属恢复对话</Text>
                  <Tap testID="health-sleep-skill" onPress={onOpenRecovery} style={[st.skillCard, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                    <View style={[st.blockIcon, { width: 42, height: 42, borderRadius: 13, backgroundColor: isDark ? 'rgba(125, 122, 255, 0.20)' : 'rgba(88, 86, 214, 0.12)' }]}>
                      <Ionicons name="moon" size={21} color={colors.indigo} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>睡眠与恢复</Text>
                      <Text style={{ fontSize: 12.5, color: colors.text2, lineHeight: 18, marginTop: 2 }}>
                        结合今日精力、限制与日程，一步步陪你调整
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={colors.text3} />
                  </Tap>
                </View>
              ) : null}

              <View style={{ marginTop: 18 }}>
                <Text style={[st.section, { color: colors.text2 }]}>数据导入与录入</Text>
                <View style={[st.inset, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                  <Tap
                    testID="btn-morning-report"
                    feedback="light"
                    onPress={() => { setReportBanner(null); setReportOpen(true); }}
                    style={[st.actionRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline }]}
                  >
                    <View style={[st.blockIcon, { backgroundColor: isDark ? 'rgba(10, 132, 255, 0.20)' : 'rgba(0, 122, 255, 0.12)' }]}>
                      <Ionicons name="document-text" size={17} color={colors.blue} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[st.actionTitle, { color: colors.text }]}>导入健康晨报（快捷指令）</Text>
                      <Text style={[st.hkSub, { color: colors.text3 }]}>粘贴睡眠阶段与步数/心率，自动核算深睡占比</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.text3} />
                  </Tap>

                  {!hk ? (
                    <Tap
                      testID="btn-manual-health"
                      feedback="selection"
                      onPress={() => setManualOpen(true)}
                      style={[st.actionRow, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline }]}
                    >
                      <View style={[st.blockIcon, { backgroundColor: isDark ? 'rgba(48, 209, 88, 0.20)' : 'rgba(52, 199, 89, 0.13)' }]}>
                        <Ionicons name="create" size={17} color={colors.green} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[st.actionTitle, { color: colors.text }]}>手动填写完整指标</Text>
                        <Text style={[st.hkSub, { color: colors.text3 }]}>睡眠、步数、HRV、预算、饮水与冰箱食材</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={colors.text3} />
                    </Tap>
                  ) : null}

                  <Tap testID="btn-healthkit" feedback={false} onPress={connectHealth} style={st.actionRow}>
                    <View style={[st.blockIcon, { backgroundColor: isDark ? 'rgba(255, 55, 95, 0.20)' : 'rgba(255, 55, 95, 0.12)' }]}>
                      <Ionicons name="heart" size={17} color={colors.pink} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[st.actionTitle, { color: colors.text }]}>Apple 健康 · 尚未原生接入</Text>
                      <Text style={[st.hkSub, { color: colors.text3 }]}>不会把演示值伪装成已授权设备数据</Text>
                    </View>
                  </Tap>
                </View>
              </View>

              {reportBanner ? (
                <View style={[st.reportToast, { backgroundColor: colors.bg, borderColor: colors.hairline }]} testID="morning-report-summary">
                  <Ionicons name="checkmark-circle" size={16} color={colors.green} />
                  <Text style={{ fontSize: 13, fontWeight: '500', color: colors.text, flex: 1 }}>{reportBanner}</Text>
                </View>
              ) : null}
            </ScrollView>
          </View>
        </Animated.View>
      </View>

      <Modal visible={!!detail} transparent animationType="fade" onRequestClose={() => setDetail(null)}>
        <Tap feedback={false} style={st.dimCenter} onPress={() => { hap.selection(); setDetail(null); }} pressOpacity={1} pressScale={1}>
          <View style={[st.card, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
            <Text style={[st.cardTitle, { color: colors.text }]}>{detail?.title}</Text>
            <Text style={[st.cardBody, { color: colors.text2 }]}>{detail?.detail}</Text>
            <Tap feedback="selection" onPress={() => setDetail(null)} style={[st.primaryModalBtn, { backgroundColor: colors.accent }]}>
              <Text style={[st.primaryModalBtnTxt, { color: colors.onAccent }]}>知道了</Text>
            </Tap>
          </View>
        </Tap>
      </Modal>

      <ManualSheet
        visible={manualOpen}
        snapshot={snapshot}
        onClose={() => setManualOpen(false)}
        onSave={async (partial) => {
          const next = await persistAndMaybePost({
            ...(snapshot.source === 'mock' ? {} : snapshot),
            ...partial,
            source: 'manual',
          });
          onSnapshot(next);
          setManualOpen(false);
        }}
      />

      <MorningReportSheet
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        onImported={(next, summary) => {
          onSnapshot(next);
          const parts: string[] = [];
          if (summary.sleep_hours != null) parts.push(`睡眠 ${summary.sleep_hours}h`);
          if (summary.deep_ratio != null) parts.push(`深睡占比 ${summary.deep_ratio}%`);
          if (summary.awake_count != null) parts.push(`清醒 ${summary.awake_count} 次`);
          setReportBanner(parts.length ? `晨报已导入：${parts.join(' · ')}` : '晨报已导入并更新快照');
          setReportOpen(false);
        }}
      />
    </Modal>
  );
}

function MorningReportSheet({ visible, onClose, onImported }: {
  visible: boolean;
  onClose: () => void;
  onImported: (snapshot: HealthSnapshot, summary: MorningReportSummary) => void;
}) {
  const { colors } = useAppTheme();
  const [raw, setRaw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (visible) { setErr(''); setBusy(false); }
  }, [visible]);

  const submit = async () => {
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const res = await importMorningReport(raw);
      onImported(res.snapshot, res.summary);
      setRaw('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : '导入失败，请检查晨报格式。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} testID="morning-report-modal">
      <Tap feedback={false} style={st.dimCenter} onPress={onClose} pressOpacity={1} pressScale={1}>
        <Tap feedback={false} style={[st.card, { backgroundColor: colors.bg, borderColor: colors.hairline }]} onPress={(e) => e.stopPropagation?.()} pressOpacity={1} pressScale={1}>
          <Text style={[st.cardTitle, { color: colors.text }]}>导入健康晨报</Text>
          <Text style={[st.hkSub, { color: colors.text2 }]}>支持 iPhone 快捷指令导出的 JSON 或每行「阶段 开始-结束」文本，不虚构缺失项。</Text>
          <TextInput
            testID="morning-report-input"
            value={raw}
            onChangeText={setRaw}
            multiline
            numberOfLines={6}
            placeholder={'例如：\n核心睡眠 23:20-01:40\n深度睡眠 01:40-02:55\n步数 4820'}
            placeholderTextColor={colors.text3}
            style={[st.input, { backgroundColor: colors.surface, color: colors.text, minHeight: 136, textAlignVertical: 'top', fontSize: 14, marginTop: 12 }]}
          />
          {err ? <Text style={[st.hkSub, { color: colors.danger, marginTop: 6 }]} testID="morning-report-error">{err}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
            <Tap testID="btn-fill-sample-report" feedback="selection" onPress={() => { setRaw(SAMPLE_MORNING_REPORT); setErr(''); }} style={st.sampleBtn}>
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.blue }}>填入示例格式</Text>
            </Tap>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Tap feedback="selection" onPress={onClose} style={[st.cancelModalBtn, { backgroundColor: colors.surface }]}>
                <Text style={{ fontSize: 14, fontWeight: '500', color: colors.text2 }}>取消</Text>
              </Tap>
              <Tap
                testID="btn-import-report"
                feedback="success"
                disabled={busy || !raw.trim()}
                onPress={() => { void submit(); }}
                style={[st.primaryModalBtn, { backgroundColor: colors.accent }, (!raw.trim() || busy) && { opacity: 0.4 }]}
              >
                <Text style={[st.primaryModalBtnTxt, { color: colors.onAccent }]}>{busy ? '解析中…' : '解析并保存'}</Text>
              </Tap>
            </View>
          </View>
        </Tap>
      </Tap>
    </Modal>
  );
}

function ManualSheet({ visible, snapshot, onClose, onSave }: {
  visible: boolean;
  snapshot: HealthSnapshot;
  onClose: () => void;
  onSave: (p: Partial<HealthSnapshot>) => void;
}) {
  const { colors } = useAppTheme();
  const [sleep, setSleep] = useState(String(snapshot.sleep_hours ?? ''));
  const [steps, setSteps] = useState(String(snapshot.steps ?? ''));
  const [meals, setMeals] = useState(String(snapshot.meals_today ?? ''));
  const [hrv, setHrv] = useState(String(snapshot.hrv_ms ?? ''));
  const [rhr, setRhr] = useState(String(snapshot.resting_hr ?? ''));
  const [freeMin, setFreeMin] = useState(String(snapshot.free_minutes ?? ''));
  const [budget, setBudget] = useState(String(snapshot.budget_left ?? ''));
  const [water, setWater] = useState(String(snapshot.water_ml ?? ''));
  const [fridge, setFridge] = useState<string[]>(snapshot.source === 'mock' ? [] : snapshot.fridge ?? []);
  const [done, setDone] = useState<boolean | undefined>(snapshot.source === 'mock' ? undefined : snapshot.training_done);

  useEffect(() => {
    if (!visible) return;
    const isMock = snapshot.source === 'mock';
    setSleep(isMock ? '' : String(snapshot.sleep_hours ?? ''));
    setSteps(isMock ? '' : String(snapshot.steps ?? ''));
    setMeals(isMock ? '' : String(snapshot.meals_today ?? ''));
    setHrv(isMock ? '' : String(snapshot.hrv_ms ?? ''));
    setRhr(isMock ? '' : String(snapshot.resting_hr ?? ''));
    setFreeMin(isMock ? '' : String(snapshot.free_minutes ?? ''));
    setBudget(isMock ? '' : String(snapshot.budget_left ?? ''));
    setWater(isMock ? '' : String(snapshot.water_ml ?? ''));
    setFridge(isMock ? [] : snapshot.fridge ?? []);
    setDone(isMock ? undefined : snapshot.training_done);
  }, [visible, snapshot]);

  const toggleFridge = (k: string) => setFridge((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Tap feedback={false} style={st.dimCenter} onPress={onClose} pressOpacity={1} pressScale={1}>
        <Tap feedback={false} style={[st.card, { backgroundColor: colors.bg, borderColor: colors.hairline, maxHeight: '86%' }]} onPress={(e) => e.stopPropagation?.()} pressOpacity={1} pressScale={1}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={[st.cardTitle, { color: colors.text, marginBottom: 0 }]}>手动记录健康状态</Text>
            <Tap onPress={onClose} style={[st.closeCircle, { backgroundColor: colors.surface }]}><Ionicons name="close" size={16} color={colors.text2} /></Tap>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="睡眠（小时）" value={sleep} onChange={setSleep} /></View>
              <View style={{ flex: 1 }}><Field label="今日步数" value={steps} onChange={setSteps} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="今日餐次" value={meals} onChange={setMeals} /></View>
              <View style={{ flex: 1 }}><Field label="空闲分钟" value={freeMin} onChange={setFreeMin} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="HRV（ms）" value={hrv} onChange={setHrv} /></View>
              <View style={{ flex: 1 }}><Field label="静息心率" value={rhr} onChange={setRhr} /></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Field label="剩余预算（元）" value={budget} onChange={setBudget} /></View>
              <View style={{ flex: 1 }}><Field label="今日饮水（ml）" value={water} onChange={setWater} /></View>
            </View>
            <View style={{ marginBottom: 12 }}>
              <Text style={[st.fieldLabel, { color: colors.text2 }]}>冰箱现有食材</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                {FRIDGE_KEYS.map((k) => {
                  const on = fridge.includes(k);
                  return (
                    <Tap
                      key={k}
                      feedback="selection"
                      onPress={() => toggleFridge(k)}
                      style={[st.fridgeChip, { backgroundColor: on ? colors.chipActiveBg : colors.surface }]}
                    >
                      <Text style={[st.fridgeChipTxt, { color: on ? colors.chipActiveText : colors.text2 }, on && { fontWeight: '600' }]}>
                        {FRIDGE_LABELS[k]}
                      </Text>
                    </Tap>
                  );
                })}
              </View>
            </View>
            <Tap feedback="selection" onPress={() => setDone((d) => !d)} style={st.toggle}>
              <Text style={[st.actionTitle, { color: colors.text }]}>今日训练已完成</Text>
              <View style={[st.fridgeChip, { backgroundColor: done ? colors.chipActiveBg : colors.surface }]}>
                <Text style={[st.fridgeChipTxt, { color: done ? colors.chipActiveText : colors.text2 }, done && { fontWeight: '600' }]}>
                  {done === undefined ? '未填写' : done ? '已完成' : '未完成'}
                </Text>
              </View>
            </Tap>
          </ScrollView>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <Tap feedback="selection" onPress={onClose} style={[st.cancelModalBtn, { backgroundColor: colors.surface }]}>
              <Text style={{ fontSize: 14, fontWeight: '500', color: colors.text2 }}>取消</Text>
            </Tap>
            <Tap
              testID="btn-save-manual"
              feedback="success"
              style={[st.primaryModalBtn, { backgroundColor: colors.accent }]}
              onPress={() => onSave({
                sleep_hours: manualNumber(sleep),
                steps: manualNumber(steps),
                meals_today: manualNumber(meals),
                hrv_ms: manualNumber(hrv),
                resting_hr: manualNumber(rhr),
                free_minutes: manualNumber(freeMin),
                budget_left: manualNumber(budget),
                water_ml: manualNumber(water),
                fridge: fridge.length ? fridge : undefined,
                training_done: done,
              })}
            >
              <Text style={[st.primaryModalBtnTxt, { color: colors.onAccent }]}>保存并同步</Text>
            </Tap>
          </View>
        </Tap>
      </Tap>
    </Modal>
  );
}

function manualNumber(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const result = Number(value);
  return Number.isFinite(result) && result >= 0 ? result : undefined;
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const { colors } = useAppTheme();
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={[st.fieldLabel, { color: colors.text2 }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        style={[st.input, { backgroundColor: colors.surface, color: colors.text }]}
        placeholder="—"
        placeholderTextColor={colors.text3}
      />
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.55)' },
  dimCenter: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.60)', justifyContent: 'center', padding: 20 },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    boxShadow: '0 -8px 40px rgba(0, 0, 0, 0.45)',
  },
  inner: { flex: 1, paddingHorizontal: 18, paddingTop: 10 },
  grab: { alignSelf: 'center', width: 36, height: 4.5, borderRadius: 3, marginBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, gap: 12 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  closeCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  plan: { fontSize: 12.5, marginTop: 3, lineHeight: 18 },
  inset: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 14, gap: 12 },
  actionRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, paddingVertical: 13, gap: 12 },
  blockIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 12.5, fontWeight: '600', marginBottom: 2 },
  rowConcl: { fontSize: 14, fontWeight: '400', lineHeight: 19 },
  actionTitle: { fontSize: 15, fontWeight: '600' },
  numWrap: { alignItems: 'flex-end', minWidth: 64 },
  num: { fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.6, lineHeight: 32 },
  unit: { fontSize: 12.5, fontWeight: '500', marginTop: 1 },
  updatesCard: {
    marginTop: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
    gap: 6,
  },
  sectionTitle: { fontSize: 13, fontWeight: '600' },
  updateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  updateDot: { width: 5, height: 5, borderRadius: 3 },
  update: { fontSize: 13.5, lineHeight: 20, flex: 1 },
  section: { fontSize: 12.5, fontWeight: '600', marginBottom: 8, marginLeft: 4 },
  skillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 13,
  },
  hkSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  reportToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  card: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    boxShadow: '0 16px 48px rgba(0, 0, 0, 0.50)',
  },
  cardTitle: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3, marginBottom: 8 },
  cardBody: { fontSize: 15, lineHeight: 22, marginBottom: 18 },
  primaryModalBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, alignSelf: 'flex-end' },
  primaryModalBtnTxt: { fontSize: 14, fontWeight: '600' },
  cancelModalBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999 },
  sampleBtn: { paddingVertical: 8 },
  fieldLabel: { fontSize: 12, fontWeight: '600' },
  input: {
    marginTop: 4,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  toggle: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, paddingVertical: 6 },
  fridgeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  fridgeChipTxt: { fontSize: 13, fontWeight: '500' },
});
