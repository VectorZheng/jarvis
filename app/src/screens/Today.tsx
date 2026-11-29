import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Source, Sourced } from '../api/council';
import type { DayPlan, PlanCategory, PlanItem, PlanItemAction } from '../companion/plannerClient';
import { CouncilCapsule, type CapsuleRole } from '../components/CouncilCapsule';
import { SketchIcon, type SketchIconName } from '../components/SketchIcons';
import { Card, Chip, g, RoleIcon, Segmented, StrongPill, TextBtn } from '../components/ui';
import { radius, space, useAppTheme } from '../theme/tokens';
import { FRIDGE_KEYS, FRIDGE_LABELS, type CouncilStatus, type HabitRule, type HandoffCardData, type HealthHistoryDay } from '../types';

export function sourceText(endpoint: string, s: Source) {
  return s === 'api' ? `实时计算 ${endpoint}` : s === 'fallback' ? '本地规则兜底（后端未响应）' : '本地演示模式';
}

function Stat({
  label,
  icon,
  tint,
  tintBg,
  value,
  unit,
  step,
  min,
  max,
  onChange,
  testID,
}: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tint: string;
  tintBg: string;
  value: number;
  unit: string;
  step: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  testID?: string;
}) {
  const { isDark, colors } = useAppTheme();
  const set = (d: number) => onChange(Math.min(max, Math.max(min, Math.round((value + d) * 10) / 10)));
  return (
    <Card style={s.stat} testID={testID}>
      <View style={s.statHeader}>
        <View style={[s.statIconBadge, { backgroundColor: tintBg }]}>
          <Ionicons name={icon} size={15} color={tint} />
        </View>
        <Text style={[s.statLabel, { color: colors.text2 }]} numberOfLines={1}>{label}</Text>
      </View>
      <Text style={[s.statValue, { color: colors.text }]}>
        {Number.isInteger(value) ? value : value.toFixed(1)}
        <Text style={[s.unit, { color: colors.text3 }]}> {unit}</Text>
      </Text>
      <View style={[s.stepperTrack, { backgroundColor: colors.surface }]}>
        <Pressable
          onPress={() => set(-step)}
          style={({ pressed }) => [s.stepBtn, pressed && { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(60,60,67,0.10)' }]}
          accessibilityLabel={`${label}减`}
        >
          <Ionicons name="remove" size={17} color={colors.text} />
        </Pressable>
        <View style={[s.stepDivider, { backgroundColor: colors.hairline }]} />
        <Pressable
          onPress={() => set(step)}
          style={({ pressed }) => [s.stepBtn, pressed && { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(60,60,67,0.10)' }]}
          accessibilityLabel={`${label}加`}
        >
          <Ionicons name="add" size={17} color={colors.text} />
        </Pressable>
      </View>
    </Card>
  );
}

const REASONS = ['膝盖不舒服', '太累了', '不吃蛋'];

function FeedbackInline({ busy, onSubmit, onCancel }: { busy: boolean; onSubmit: (n: string) => void; onCancel: () => void }) {
  const { colors, type } = useAppTheme();
  const [note, setNote] = useState('');
  return (
    <View style={[s.feedbackBox, { backgroundColor: colors.surface }]} testID="feedback-form">
      <Text style={[type.caption, { color: colors.text2, fontWeight: '500' }]}>告诉这位秘书哪里不合适，下次会自动记住：</Text>
      <View style={[g.hstack, { flexWrap: 'wrap' }]}>
        {REASONS.map((r) => <Chip key={r} label={r} on={note === r} onPress={() => setNote(r)} />)}
      </View>
      <TextInput
        testID="feedback-input"
        value={note}
        onChangeText={setNote}
        placeholder="或者自己写一句原因…"
        placeholderTextColor={colors.text3}
        style={[g.input, { backgroundColor: colors.bg, color: colors.text }]}
      />
      <View style={[g.hstack, { justifyContent: 'flex-end', gap: space.lg }]}>
        <TextBtn label="取消" muted onPress={onCancel} />
        <TextBtn testID="btn-feedback-submit" label={busy ? '提交中…' : '保存为习惯'} onPress={() => note.trim() && !busy && onSubmit(note.trim())} />
      </View>
    </View>
  );
}

export type TodaySegment = 'plan' | 'day' | 'week';

type Props = {
  seg?: TodaySegment;
  onSegChange?: (next: TodaySegment) => void;
  plan?: DayPlan | null;
  planBusy?: boolean;
  planReply?: string | null;
  focusRunning?: boolean;
  onOrchestrate?: (utterance: string) => Promise<unknown>;
  onPlanAction?: (id: string, action: PlanItemAction, minutes?: number) => Promise<void>;
  onOpenHud?: () => void;
  status: CouncilStatus;
  onChange: (s: CouncilStatus) => void;
  hasBudget: boolean;
  hasHydration?: boolean;
  card: Sourced<HandoffCardData> | null;
  labels: Record<string, string>;
  learned: { role: string; text: string } | null;
  onOpenRole: (id: string) => void;
  feedbackRole: string | null;
  setFeedbackRole: (r: string | null) => void;
  onFeedback: (note: string) => void;
  busy: boolean;
  councilLoading?: boolean;
  fallbackErr: string | null;
  history?: HealthHistoryDay[];
  rules?: HabitRule[];
  snapshotSource?: string;
  onSyncFromHealth?: () => void;
};

function recentDates(count = 7): string[] {
  const out: string[] = [];
  const base = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${day}`);
  }
  return out;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
function shortDayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso.slice(5);
  return `${iso.slice(5)} ${WEEKDAYS[d.getDay()]}`;
}

function todayDateHeader(): string {
  const d = new Date();
  return `${d.getMonth() + 1}月${d.getDate()}日 · ${WEEKDAYS[d.getDay()]}`;
}

function WeeklyOverview({ history, rules, status, onOpenRole, onGoToday }: {
  history: HealthHistoryDay[];
  rules: HabitRule[];
  status: CouncilStatus;
  onOpenRole: (id: string) => void;
  onGoToday: () => void;
}) {
  const { isDark, colors, type } = useAppTheme();
  const byDay = new Map(history.map((d) => [d.day, d]));
  const days = recentDates(7).map((day) => ({ day, rec: byDay.get(day) ?? null }));
  const recorded = days.map((d) => d.rec).filter((x): x is HealthHistoryDay => Boolean(x));
  const sleeps = recorded.map((d) => d.sleep_hours).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  const steps = recorded.map((d) => d.steps).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  const avgSleep = sleeps.length ? (Math.round((sleeps.reduce((a, b) => a + b, 0) / sleeps.length) * 10) / 10).toFixed(1) : '—';
  const avgSteps = steps.length ? String(Math.round(steps.reduce((a, b) => a + b, 0) / steps.length)) : '—';

  return (
    <View style={{ gap: space.lg }} testID="weekly-view">
      <View style={[g.hstack, { gap: space.md }]}>
        <Card style={s.stat}>
          <View style={s.statHeader}>
            <View style={[s.statIconBadge, { backgroundColor: isDark ? 'rgba(125, 122, 255, 0.20)' : 'rgba(88, 86, 214, 0.12)' }]}>
              <Ionicons name="bed" size={14} color={colors.indigo} />
            </View>
            <Text style={[s.statLabel, { color: colors.text2 }]}>平均睡眠</Text>
          </View>
          <Text style={[s.statValue, { color: colors.text }]}>{avgSleep}<Text style={[s.unit, { color: colors.text3 }]}> 小时</Text></Text>
          <Text style={type.caption}>{sleeps.length ? `近 7 天已记录 ${sleeps.length} 天` : '暂无导入或手填记录'}</Text>
        </Card>
        <Card style={s.stat}>
          <View style={s.statHeader}>
            <View style={[s.statIconBadge, { backgroundColor: isDark ? 'rgba(255, 105, 97, 0.20)' : 'rgba(255, 107, 53, 0.12)' }]}>
              <Ionicons name="flame" size={14} color={colors.coral} />
            </View>
            <Text style={[s.statLabel, { color: colors.text2 }]}>平均步数</Text>
          </View>
          <Text style={[s.statValue, { color: colors.text }]}>{avgSteps}<Text style={[s.unit, { color: colors.text3 }]}> 步</Text></Text>
          <Text style={type.caption}>{steps.length ? `近 7 天已记录 ${steps.length} 天` : '不含演示占位值'}</Text>
        </Card>
      </View>

      <Card style={{ padding: space.lg, gap: 14 }} testID="weekly-timeline">
        <View style={[g.hstack, { justifyContent: 'space-between' }]}>
          <View style={g.hstack}>
            <Ionicons name="bar-chart" size={16} color={colors.indigo} />
            <Text style={[type.body, { fontWeight: '600' }]}>近 7 天睡眠柱状图</Text>
          </View>
          <Text style={type.caption}>目标 7.0h · 仅展示真实记录</Text>
        </View>
        <View style={s.chartWrap}>
          <View style={[s.chartGoalLine, { borderBottomColor: colors.hairline }]} />
          <View style={s.chartCols}>
            {days.map(({ day, rec }) => {
              const sleep = rec?.sleep_hours;
              const pct = typeof sleep === 'number' ? Math.min(100, Math.max(12, Math.round((sleep / 9) * 100))) : 0;
              const low = typeof sleep === 'number' && sleep < 6;
              const wd = shortDayLabel(day).split(' ')[1] || day.slice(8);
              return (
                <View key={day} style={s.chartCol}>
                  <Text style={[s.chartVal, { color: rec ? colors.text2 : colors.text3 }]}>
                    {typeof sleep === 'number' ? `${sleep}h` : '—'}
                  </Text>
                  <View style={[s.chartBarSlot, { backgroundColor: colors.surface }]}>
                    {pct > 0 ? (
                      <View
                        style={[
                          s.chartBarFill,
                          { height: `${pct}%`, backgroundColor: low ? colors.orange : colors.indigo },
                        ]}
                      />
                    ) : null}
                  </View>
                  <Text style={[s.chartDay, { color: colors.text3 }]}>{wd}</Text>
                </View>
              );
            })}
          </View>
        </View>
      </Card>

      <Card style={{ padding: space.lg, gap: 10 }}>
        <View style={[g.hstack, { justifyContent: 'space-between' }]}>
          <View style={g.hstack}>
            <Ionicons name="sparkles" size={16} color={colors.blue} />
            <Text style={[type.body, { fontWeight: '600' }]}>正在生效的习惯（{rules.length}）</Text>
          </View>
          <TextBtn label="去今日会商" onPress={onGoToday} />
        </View>
        {rules.length === 0 ? (
          <Text style={[g.sub, { color: colors.text2 }]}>还没有学到习惯。在「今日」会商卡点开任意建议行 →「不合适」即可沉淀可见、可撤销的规则。</Text>
        ) : (
          rules.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => onOpenRole(r.role)}
              style={({ pressed }) => [s.weekRuleRow, pressed && { opacity: 0.65 }]}
            >
              <RoleIcon id={r.role} size={15} />
              <Text style={[type.body, { flex: 1, fontWeight: '500' }]}>{r.text}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.text3} />
            </Pressable>
          ))
        )}
        {status.budget_left != null ? (
          <Text style={[type.caption, { marginTop: 2 }]}>当前本周剩余预算：{status.budget_left} 元</Text>
        ) : null}
      </Card>
    </View>
  );
}

const PLAN_PRESETS = [
  '帮我排好今天',
  '下午3点前写完2小时报告，中午不能午睡',
  '16:00加个30分钟会',
  '太累了，今晚改拉伸',
];

function categorySketch(cat: PlanCategory): SketchIconName {
  switch (cat) {
    case 'work': return 'focus';
    case 'fitness': return 'fitness';
    case 'meal': return 'diet';
    case 'recovery': return 'sleep';
    default: return 'clock';
  }
}

function categoryMeta(cat: PlanCategory, isDark: boolean): { icon: React.ComponentProps<typeof Ionicons>['name']; fg: string; bg: string } {
  switch (cat) {
    case 'work':
      return { icon: 'briefcase', fg: isDark ? '#0A84FF' : '#007AFF', bg: isDark ? 'rgba(10,132,255,0.18)' : 'rgba(0,122,255,0.12)' };
    case 'fitness':
      return { icon: 'barbell', fg: isDark ? '#FF8255' : '#FF6B35', bg: isDark ? 'rgba(255,107,53,0.20)' : 'rgba(255,107,53,0.12)' };
    case 'meal':
      return { icon: 'restaurant', fg: isDark ? '#32D74B' : '#30B350', bg: isDark ? 'rgba(50,215,75,0.18)' : 'rgba(52,199,89,0.13)' };
    case 'recovery':
      return { icon: 'moon', fg: isDark ? '#8E8CFF' : '#5856D6', bg: isDark ? 'rgba(125,122,255,0.20)' : 'rgba(88,86,214,0.12)' };
    default:
      return { icon: 'time', fg: isDark ? '#64D2FF' : '#0EA5E9', bg: isDark ? 'rgba(100,210,255,0.18)' : 'rgba(14,165,233,0.12)' };
  }
}

function LiveTimeline({
  plan,
  busy,
  reply,
  focusRunning,
  onOrchestrate,
  onPlanAction,
  onOpenHud,
  onGoCouncil,
}: {
  plan: DayPlan | null;
  busy: boolean;
  reply: string | null;
  focusRunning: boolean;
  onOrchestrate?: (u: string) => Promise<unknown>;
  onPlanAction?: (id: string, action: PlanItemAction, minutes?: number) => Promise<void>;
  onOpenHud?: () => void;
  onGoCouncil: () => void;
}) {
  const { isDark, colors, type } = useAppTheme();
  const [text, setText] = useState('');
  const items = plan?.items ?? [];
  const doneCount = items.filter((it) => it.status === 'done').length;
  const pctDone = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  const submit = async (val?: string) => {
    const q = (val ?? text).trim();
    if (!q || busy || !onOrchestrate) return;
    setText('');
    await onOrchestrate(q);
  };

  return (
    <View style={{ gap: 14 }} testID="live-timeline">
      {/* J.A.R.V.I.S. Briefing Card with Progress Bar */}
      <Card style={{ padding: 16, gap: 10 }}>
        <View style={[g.hstack, { justifyContent: 'space-between' }]}>
          <View style={g.hstack}>
            <View style={[s.statIconBadge, { backgroundColor: isDark ? 'rgba(125,122,255,0.22)' : 'rgba(88,86,214,0.12)' }]}>
              <Ionicons name="planet" size={15} color={colors.indigo} />
            </View>
            <Text style={[type.subhead, { fontWeight: '700' }]}>J.A.R.V.I.S. 实时统筹</Text>
          </View>
          {onOpenHud ? (
            <Pressable
              onPress={onOpenHud}
              style={({ pressed }) => [
                s.hudLaunchPill,
                { backgroundColor: colors.surface },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons name="browsers-outline" size={12} color={colors.indigo} />
              <Text style={[type.caption, { color: colors.text, fontWeight: '600' }]}>悬浮窗 HUD</Text>
            </Pressable>
          ) : null}
        </View>

        <Text style={[type.body, { color: colors.text }]}>
          {reply || plan?.summary || '告诉我今天必须办成的事、截止时间或临时插单，我帮你排成不冲突的时间轴。'}
        </Text>

        {/* Minimalist Daily Completion Progress Bar */}
        <View style={{ gap: 6 }}>
          <View style={[g.hstack, { justifyContent: 'space-between' }]}>
            <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>今日推进度</Text>
            <Text style={[type.caption, { color: colors.indigo, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>
              {doneCount}/{items.length} · {pctDone}%
            </Text>
          </View>
          <View style={[s.barTrack, { backgroundColor: colors.surface }]}>
            <View
              style={[
                s.barFill,
                { width: `${Math.max(pctDone, 4)}%`, backgroundColor: pctDone === 100 ? colors.green : colors.indigo },
              ]}
            />
          </View>
        </View>

        <View style={[g.hstack, { flexWrap: 'wrap', gap: 6 }]}>
          <View style={[s.metaPill, { backgroundColor: colors.surface }]}>
            <Text style={[type.caption, { color: colors.text2, fontWeight: '600' }]}>
              已完成 {doneCount}/{items.length}
            </Text>
          </View>
          {(plan?.conflicts_resolved ?? 0) > 0 ? (
            <View style={[s.metaPill, { backgroundColor: isDark ? 'rgba(48,209,88,0.18)' : 'rgba(52,199,89,0.12)' }]}>
              <Text style={[type.caption, { color: colors.green, fontWeight: '600' }]}>
                已自动化解 {plan?.conflicts_resolved} 处时间冲突
              </Text>
            </View>
          ) : null}
          {(plan?.constraints ?? []).map((c) => (
            <View key={c} style={[s.metaPill, { backgroundColor: isDark ? 'rgba(255,159,10,0.16)' : 'rgba(255,149,0,0.12)' }]}>
              <Text style={[type.caption, { color: colors.orange, fontWeight: '600' }]}>约束：{c}</Text>
            </View>
          ))}
        </View>
      </Card>

      {/* Quick Natural-Language Command Bar */}
      <Card style={{ padding: 14, gap: 10 }}>
        <View style={[s.planInputRow, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          <Ionicons name="sparkles" size={15} color={colors.indigo} />
          <TextInput
            testID="planner-input"
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => { void submit(); }}
            placeholder="例如：下午3点前写完2小时报告，中午不午睡…"
            placeholderTextColor={colors.text3}
            style={[s.planInput, { color: colors.text }]}
            returnKeyType="send"
          />
          <Pressable
            testID="planner-send"
            disabled={busy || !text.trim()}
            onPress={() => { void submit(); }}
            style={({ pressed }) => [
              s.planSendBtn,
              { backgroundColor: text.trim() ? colors.accent : colors.surfaceSoft },
              pressed && { opacity: 0.75 },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: text.trim() ? colors.onAccent : colors.text3 }}>安排</Text>
            )}
          </Pressable>
        </View>
        <View style={[g.hstack, { flexWrap: 'wrap', gap: 6 }]}>
          {PLAN_PRESETS.map((preset) => (
            <Pressable
              key={preset}
              onPress={() => { void submit(preset); }}
              style={({ pressed }) => [
                s.presetBtn,
                { backgroundColor: colors.surface },
                pressed && { opacity: 0.68 },
              ]}
            >
              <Text style={[type.caption, { color: colors.text2, fontWeight: '500' }]}>{preset}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      {/* Time-Blocked Schedule Cards */}
      <View style={{ gap: 10 }}>
        <View style={[g.hstack, { justifyContent: 'space-between', paddingHorizontal: 4 }]}>
          <Text style={[s.sectionEyebrow, { color: colors.text2 }]}>今日执行时间轴</Text>
          <TextBtn label="去秘书会商 ›" onPress={onGoCouncil} />
        </View>

        {items.map((item: PlanItem) => {
          const meta = categoryMeta(item.category, isDark);
          const isDone = item.status === 'done';
          const isSkipped = item.status === 'skipped';
          const isActive = item.status === 'active';
          return (
            <Card
              key={item.id}
              testID={`plan-item-${item.id}`}
              style={{
                padding: 14,
                gap: 8,
                ...(isActive ? { borderWidth: 1.2, borderColor: focusRunning ? colors.green : colors.indigo } : {}),
                ...(isDone || isSkipped ? { opacity: 0.56 } : {}),
              }}
            >
              <View style={s.planTop}>
                <View style={s.statIconBadge}>
                  <SketchIcon name={isDone ? 'check' : categorySketch(item.category)} size={19} color={isDone ? colors.green : meta.fg} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={[g.hstack, { gap: 6 }]}>
                    <Text style={[s.planTime, { color: isActive ? colors.indigo : colors.text2 }]}>
                      {item.start} – {item.end}
                    </Text>
                    <View style={[s.prioTag, { backgroundColor: colors.surface }]}>
                      <Text style={[s.prioTagTxt, { color: item.priority === 'hard' ? colors.orange : colors.text3 }]}>
                        {item.priority === 'hard' ? '硬性' : '弹性'}
                      </Text>
                    </View>
                    {isActive ? (
                      <View style={[s.prioTag, { backgroundColor: isDark ? 'rgba(48,209,88,0.18)' : 'rgba(52,199,89,0.14)' }]}>
                        <Text style={[s.prioTagTxt, { color: colors.green }]}>进行中</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      type.body,
                      { fontWeight: '600', marginTop: 2 },
                      (isDone || isSkipped) && { textDecorationLine: 'line-through', color: colors.text3 },
                    ]}
                  >
                    {item.title}
                  </Text>
                </View>
              </View>

              {item.why ? (
                <Text style={[type.caption, { color: colors.text2, marginLeft: 34 }]}>{item.why}</Text>
              ) : null}

              {!isDone && !isSkipped && onPlanAction ? (
                <View style={s.planActions}>
                  <Pressable
                    onPress={() => { void onPlanAction(item.id, 'start'); }}
                    style={({ pressed }) => [
                      s.planBtn,
                      { backgroundColor: isActive ? colors.indigo : colors.surface },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <Ionicons name="play" size={12} color={isActive ? '#FFFFFF' : colors.text} />
                    <Text style={[s.planBtnTxt, { color: isActive ? '#FFFFFF' : colors.text }]}>
                      {isActive ? '专注中' : '开始专注'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { void onPlanAction(item.id, 'done'); }}
                    style={({ pressed }) => [
                      s.planBtn,
                      { backgroundColor: isDark ? 'rgba(48,209,88,0.16)' : 'rgba(52,199,89,0.12)' },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <Ionicons name="checkmark" size={13} color={colors.green} />
                    <Text style={[s.planBtnTxt, { color: colors.green }]}>完成</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { void onPlanAction(item.id, 'snooze', 15); }}
                    style={({ pressed }) => [
                      s.planBtn,
                      { backgroundColor: colors.surface },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <Text style={[s.planBtnTxt, { color: colors.text2 }]}>顺延 15m</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { void onPlanAction(item.id, 'skip'); }}
                    style={({ pressed }) => [s.planSkipBtn, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={[type.caption, { color: colors.text3 }]}>跳过</Text>
                  </Pressable>
                </View>
              ) : null}
            </Card>
          );
        })}
      </View>
    </View>
  );
}

export function Today(p: Props) {
  const { isDark, colors, type } = useAppTheme();
  const [localSeg, setLocalSeg] = useState<TodaySegment>('plan');
  const seg = p.seg ?? localSeg;
  const setSeg = (next: TodaySegment) => {
    setLocalSeg(next);
    p.onSegChange?.(next);
  };
  const [openRole, setOpenRole] = useState<string | null>(null);
  const [vetoOpen, setVetoOpen] = useState(true);
  const [capsuleAnimating, setCapsuleAnimating] = useState(false);
  const [lastCardId, setLastCardId] = useState<string | null>(null);
  const { status, onChange, card } = p;
  const toggleFridge = (item: string) =>
    onChange({
      ...status,
      fridge: status.fridge.includes(item) ? status.fridge.filter((f) => f !== item) : [...status.fridge, item],
    });
  const c = card?.data;

  // Trigger the Stock-Gift-Capsule discussion choreography whenever a new council starts or resolves
  const currentCardId = c?.card_id ?? null;
  if (currentCardId && currentCardId !== lastCardId) {
    setLastCardId(currentCardId);
    setCapsuleAnimating(true);
  }

  const capsuleRoles: CapsuleRole[] = c?.handoffs?.length
    ? c.handoffs.map((h) => ({
        id: h.role,
        label: h.label || p.labels[h.role] || h.role,
        note: h.action.slice(0, 14),
      }))
    : [
        { id: 'recovery', label: '恢复秘书', note: status.sleep_hours < 6 ? '睡少先保恢复' : '状态不错' },
        { id: 'fitness', label: '健身秘书', note: `评估 ${status.free_minutes} 分钟训练` },
        { id: 'diet', label: '饮食秘书', note: `搭配 ${status.fridge.length} 项食材` },
        ...(p.hasBudget ? [{ id: 'ledger', label: '记账秘书', note: `剩余 ${status.budget_left ?? 300} 元` }] : []),
        ...(p.hasHydration ? [{ id: 'hydration', label: '补水秘书', note: `已喝 ${status.water_ml ?? 600}ml` }] : []),
      ];

  const showDiscussing = Boolean(p.councilLoading || capsuleAnimating);

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 10 }}>
        <View>
          <Text style={[s.dateEyebrow, { color: colors.text3 }]}>{todayDateHeader()}</Text>
          <Text style={type.largeTitle}>{seg === 'plan' ? '今日日程' : seg === 'week' ? '本周趋势' : '今日会商'}</Text>
        </View>
        <Segmented<TodaySegment>
          items={[
            { key: 'plan', label: '实时日程' },
            { key: 'day', label: '秘书会商' },
            { key: 'week', label: '本周趋势' },
          ]}
          value={seg}
          onChange={setSeg}
        />
      </View>

      {seg === 'plan' ? (
        <LiveTimeline
          plan={p.plan ?? null}
          busy={Boolean(p.planBusy)}
          reply={p.planReply ?? null}
          focusRunning={Boolean(p.focusRunning)}
          onOrchestrate={p.onOrchestrate}
          onPlanAction={p.onPlanAction}
          onOpenHud={p.onOpenHud}
          onGoCouncil={() => setSeg('day')}
        />
      ) : seg === 'week' ? (
        <WeeklyOverview
          history={p.history ?? []}
          rules={p.rules ?? []}
          status={status}
          onOpenRole={p.onOpenRole}
          onGoToday={() => setSeg('day')}
        />
      ) : (
        <>
          <View style={{ gap: 12 }} testID="status-panel">
            {p.snapshotSource && p.snapshotSource !== 'mock' ? (
              <View style={[s.syncPillBar, { backgroundColor: colors.bg, borderColor: colors.hairline }]}>
                <View style={g.hstack}>
                  <Ionicons name="checkmark-circle" size={15} color={colors.green} />
                  <Text style={[type.caption, { color: colors.text2, fontWeight: '500' }]}>
                    已同步{p.snapshotSource === 'shortcut' ? '快捷指令晨报' : '健康详情'}数据
                  </Text>
                </View>
                {p.onSyncFromHealth ? <TextBtn label="刷新" onPress={p.onSyncFromHealth} /> : null}
              </View>
            ) : null}

            <View style={[g.hstack, { gap: 12 }]}>
              <Stat
                label="昨晚睡眠"
                icon="moon"
                tint={colors.indigo}
                tintBg={isDark ? 'rgba(125, 122, 255, 0.20)' : 'rgba(88, 86, 214, 0.12)'}
                value={status.sleep_hours}
                unit="小时"
                step={0.5}
                min={0}
                max={24}
                onChange={(n) => onChange({ ...status, sleep_hours: n })}
              />
              <Stat
                label="今晚可用"
                icon="time"
                tint={colors.blue}
                tintBg={isDark ? 'rgba(10, 132, 255, 0.20)' : 'rgba(0, 122, 255, 0.12)'}
                value={status.free_minutes}
                unit="分钟"
                step={5}
                min={0}
                max={240}
                onChange={(n) => onChange({ ...status, free_minutes: n })}
              />
            </View>

            {p.hasBudget || p.hasHydration ? (
              <View style={[g.hstack, { gap: 12 }]} testID="budget-row">
                {p.hasBudget ? (
                  <Stat
                    label="本周剩余预算"
                    icon="wallet"
                    tint={colors.orange}
                    tintBg={isDark ? 'rgba(255, 159, 10, 0.20)' : 'rgba(255, 149, 0, 0.14)'}
                    value={status.budget_left ?? 300}
                    unit="元"
                    step={50}
                    min={0}
                    max={5000}
                    onChange={(n) => onChange({ ...status, budget_left: n })}
                  />
                ) : null}
                {p.hasHydration ? (
                  <Stat
                    label="今日已喝水"
                    icon="water"
                    tint={colors.teal}
                    tintBg={isDark ? 'rgba(100, 210, 255, 0.20)' : 'rgba(50, 173, 230, 0.14)'}
                    value={status.water_ml ?? 600}
                    unit="ml"
                    step={200}
                    min={0}
                    max={5000}
                    onChange={(n) => onChange({ ...status, water_ml: n })}
                    testID="hydration-stat"
                  />
                ) : null}
              </View>
            ) : null}

            <Card style={s.fridgeCard}>
              <View style={[g.hstack, { justifyContent: 'space-between', marginBottom: 10 }]}>
                <View style={g.hstack}>
                  <View style={[s.statIconBadge, { backgroundColor: isDark ? 'rgba(48, 209, 88, 0.20)' : 'rgba(52, 199, 89, 0.13)' }]}>
                    <Ionicons name="nutrition" size={15} color={colors.green} />
                  </View>
                  <Text style={[type.subhead, { fontWeight: '600' }]}>冰箱现有食材</Text>
                </View>
                <Text style={type.caption}>已选 {status.fridge.length} 项</Text>
              </View>
              <View style={[g.hstack, { flexWrap: 'wrap', gap: 8 }]}>
                {FRIDGE_KEYS.map((it) => (
                  <Chip
                    key={it}
                    label={FRIDGE_LABELS[it] ?? it}
                    on={status.fridge.includes(it)}
                    onPress={() => toggleFridge(it)}
                  />
                ))}
              </View>
            </Card>
          </View>

          {p.fallbackErr ? (
            <View style={[s.banner, { backgroundColor: isDark ? 'rgba(255, 159, 10, 0.15)' : 'rgba(255, 149, 0, 0.10)' }]}>
              <View style={g.hstack}>
                <Ionicons name="cloud-offline-outline" size={16} color={colors.orange} />
                <Text style={[type.subhead, { fontWeight: '600' }]}>已切换至本地规则兜底</Text>
              </View>
              <Text style={type.caption} numberOfLines={2}>{p.fallbackErr}</Text>
            </View>
          ) : null}

          {showDiscussing ? (
            <Card style={{ paddingVertical: 14, paddingHorizontal: 12 }} testID="council-discussing">
              <CouncilCapsule
                roles={capsuleRoles}
                phase="discussing"
                onSealed={() => setCapsuleAnimating(false)}
              />
            </Card>
          ) : c ? (
            <View style={{ gap: 10 }} testID="phase-handoff">
              <View style={[g.hstack, { justifyContent: 'space-between', paddingHorizontal: 4 }]}>
                <Text style={[s.sectionEyebrow, { color: colors.text2 }]}>交接班胶囊 · 秘书团综合决议</Text>
              </View>
              <Card testID="handoff-card">
                {p.learned ? (
                  <Pressable
                    onPress={() => p.onOpenRole(p.learned!.role)}
                    style={({ pressed }) => [
                      s.learnedBanner,
                      { backgroundColor: isDark ? 'rgba(217, 119, 87, 0.14)' : 'rgba(201, 100, 66, 0.08)', borderBottomColor: colors.hairline },
                      pressed && { opacity: 0.7 },
                    ]}
                    testID="learned-tip"
                  >
                    <Ionicons name="sparkles" size={15} color={colors.indigo} />
                    <Text style={[type.subhead, { flex: 1, color: colors.indigo }]} numberOfLines={1}>
                      已应用偏好：{p.learned.text}
                    </Text>
                    <Text style={[type.caption, { color: colors.indigo, fontWeight: '600' }]}>详情 ›</Text>
                  </Pressable>
                ) : null}

                <CouncilCapsule
                  roles={capsuleRoles}
                  phase="sealed"
                  headline={c.headline}
                  vetoCount={c.vetoes_applied.length}
                />

                {c.handoffs.map((h) => {
                  const open = openRole === h.role;
                  return (
                    <Pressable
                      key={h.role}
                      onPress={() => { setOpenRole(open ? null : h.role); if (open) p.setFeedbackRole(null); }}
                      style={({ pressed }) => [
                        s.pad,
                        { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
                        pressed && { backgroundColor: colors.surfaceSoft },
                      ]}
                      testID={`line-${h.role}`}
                    >
                      <View style={[g.hstack, { marginBottom: 6 }]}>
                        <RoleIcon id={h.role} />
                        <Text style={[type.subhead, { fontWeight: '600' }]}>{h.label || p.labels[h.role] || h.role}</Text>
                        {h.is_new ? <StrongPill text="新上岗" tone="new" testID={`new-${h.role}`} /> : null}
                        <View style={{ flex: 1 }} />
                        {open && p.feedbackRole !== h.role ? (
                          <TextBtn testID={`notfit-${h.role}`} label="不合适" onPress={() => p.setFeedbackRole(h.role)} />
                        ) : (
                          <Ionicons name={open ? 'chevron-up' : 'ellipsis-horizontal'} size={16} color={colors.text3} />
                        )}
                      </View>
                      <Text style={[type.body, { marginLeft: 40 }]}>{h.action}</Text>
                      {p.feedbackRole === h.role ? (
                        <FeedbackInline busy={p.busy} onSubmit={p.onFeedback} onCancel={() => p.setFeedbackRole(null)} />
                      ) : null}
                    </Pressable>
                  );
                })}

                {c.sleep_window ? (
                  <View
                    style={[
                      s.pad,
                      c.vetoes_applied.length ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline } : null,
                      g.hstack,
                      { justifyContent: 'space-between' },
                    ]}
                  >
                    <View style={g.hstack}>
                      <Ionicons name="bed-outline" size={18} color={colors.indigo} />
                      <Text style={[type.body, { fontWeight: '500' }]}>建议入睡窗口</Text>
                    </View>
                    <View style={[s.windowBadge, { backgroundColor: isDark ? 'rgba(125, 122, 255, 0.18)' : 'rgba(88, 86, 214, 0.10)' }]}>
                      <Text style={[type.subhead, { fontWeight: '700', color: colors.indigo, fontVariant: ['tabular-nums'] }]}>
                        {c.sleep_window.replace('-', ' – ')}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {c.vetoes_applied.length ? (
                  <View style={[s.pad, { backgroundColor: isDark ? 'rgba(255, 105, 97, 0.10)' : 'rgba(255, 107, 53, 0.05)' }]} testID="vetoes-block">
                    {c.vetoes_applied.map((v, i) => (
                      <Pressable key={i} onPress={() => setVetoOpen((o) => !o)} style={{ gap: 6 }}>
                        <View style={g.hstack}>
                          <StrongPill text="否决" tone="veto" testID="veto-pill" />
                          <Text style={[type.subhead, { flex: 1, fontWeight: '600' }]}>
                            {p.labels[v.from] ?? v.from} → {p.labels[v.to] ?? v.to}
                          </Text>
                          <Text style={type.caption}>{vetoOpen ? '收起' : '展开'}</Text>
                        </View>
                        {vetoOpen ? <Text style={[g.sub, { color: colors.text2, marginTop: 2 }]}>{v.reason}</Text> : null}
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </Card>
              <Text style={[type.caption, { marginHorizontal: 6 }]} testID="card-source">
                {c.disclaimer} · {sourceText(card!.endpoint, card!.source)}
              </Text>
            </View>
          ) : (
            <Card style={s.placeholder}>
              <View style={[s.placeholderIcon, { backgroundColor: isDark ? 'rgba(125, 122, 255, 0.18)' : 'rgba(88, 86, 214, 0.10)' }]}>
                <Ionicons name="sparkles" size={22} color={colors.indigo} />
              </View>
              <Text style={[type.body, { fontWeight: '600', textAlign: 'center' }]}>准备好生成今日交接班卡</Text>
              <Text style={[g.sub, { color: colors.text2, textAlign: 'center', maxWidth: 280 }]}>
                调整上方睡眠、可用时间与食材后，点击下方「让秘书团会商」，三角色将协同仲裁出可执行方案。
              </Text>
            </Card>
          )}
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  dateEyebrow: { fontSize: 12.5, fontWeight: '600', letterSpacing: 0.3, marginBottom: 2 },
  sectionEyebrow: { fontSize: 12.5, fontWeight: '600', letterSpacing: 0.2 },
  syncPillBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stat: { flex: 1, padding: 15, gap: 10 },
  statHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  statIconBadge: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  statLabel: { fontSize: 13, fontWeight: '600', flex: 1 },
  statValue: { fontSize: 30, fontWeight: '700', letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 13.5, fontWeight: '500' },
  stepperTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    height: 34,
    overflow: 'hidden',
  },
  stepBtn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  stepDivider: { width: StyleSheet.hairlineWidth, height: 16 },
  fridgeCard: { padding: 15 },
  pad: { paddingHorizontal: space.lg, paddingVertical: 15 },
  learnedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: space.lg,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  windowBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  feedbackBox: {
    gap: 10,
    marginTop: 12,
    marginLeft: 40,
    padding: 12,
    borderRadius: 14,
  },
  banner: {
    borderRadius: radius.ctl,
    padding: space.md,
    gap: 4,
  },
  placeholder: {
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  placeholderIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  barTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 7, borderRadius: 4 },
  chartWrap: { position: 'relative', paddingTop: 4 },
  chartGoalLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 42,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
  },
  chartCols: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  chartCol: { flex: 1, alignItems: 'center', gap: 6 },
  chartVal: { fontSize: 10.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chartBarSlot: { width: '100%', maxWidth: 26, height: 92, borderRadius: 8, overflow: 'hidden', justifyContent: 'flex-end' },
  chartBarFill: { width: '100%', borderRadius: 8 },
  chartDay: { fontSize: 11, fontWeight: '500' },
  weekRuleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  hudLaunchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  metaPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  planInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 5,
    height: 44,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  planInput: { flex: 1, fontSize: 14, paddingVertical: 6 },
  planSendBtn: {
    paddingHorizontal: 13,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  planCard: {
    padding: 14,
    gap: 8,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  planTime: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  prioTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  prioTagTxt: { fontSize: 10.5, fontWeight: '600' },
  planActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 34,
    marginTop: 2,
  },
  planBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 10,
  },
  planBtnTxt: { fontSize: 12, fontWeight: '600' },
  planSkipBtn: {
    paddingHorizontal: 6,
    height: 30,
    justifyContent: 'center',
    marginLeft: 'auto',
  },
});
