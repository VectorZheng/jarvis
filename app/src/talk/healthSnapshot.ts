import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE } from '../config';
import type { HealthHistoryDay, MorningReportSummary } from '../types';

/** Backend-aligned health vertical snapshot (v0.2.2) */
export type HealthSnapshot = {
  sleep_hours?: number;
  steps?: number;
  active_kcal?: number;
  training_done?: boolean;
  meals_today?: number;
  fridge?: string[];
  budget_left?: number;
  free_minutes?: number;
  water_ml?: number;
  hrv_ms?: number;
  resting_hr?: number;
  source?: 'mock' | 'manual' | 'shortcut' | 'healthkit' | 'cache' | string;
  updated_at?: number | string;
  sleep_start?: string;
  sleep_end?: string;
  awake_count?: number;
  respiratory_rate?: number;
  spo2_percent?: number;
  wrist_temperature_c?: number;
  hrv_method?: 'SDNN' | 'RMSSD' | 'unknown';
  sleep_stages?: unknown[];
  recent_workouts?: unknown[];
  metric_quality?: Record<string, unknown>;
  personal_baseline?: Record<string, unknown>;
};

const KEY = 'health_snapshot_v1';
const HISTORY_KEY = 'health_history_v1';

export const SAMPLE_MORNING_REPORT = `核心睡眠 23:20-01:40
深度睡眠 01:40-02:55
快速眼动 02:55-04:15
清醒 04:15-04:30
核心睡眠 04:30-06:45
步数 4820
静息心率 58
HRV 48`;

/** Local demo seed when nothing cached / API empty */
export const MOCK_SNAPSHOT: HealthSnapshot = {
  sleep_hours: 5.2,
  hrv_ms: 41,
  resting_hr: 61,
  steps: 1840,
  active_kcal: 96,
  training_done: false,
  meals_today: 1,
  fridge: ['egg', 'rice'],
  budget_left: 300,
  free_minutes: 40,
  source: 'mock',
  updated_at: Date.now(),
};

function mergeSnap(base: HealthSnapshot, extra?: Partial<HealthSnapshot> | null): HealthSnapshot {
  if (!extra) return { ...base };
  // Never fill missing real measurements from the demo seed.
  return extra.source === 'mock' ? { ...base, ...extra } : { ...extra };
}

export async function loadHealthSnapshot(): Promise<HealthSnapshot> {
  let local: HealthSnapshot | null = null;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) local = JSON.parse(raw) as HealthSnapshot;
  } catch { /* ignore */ }

  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/v1/health/snapshot`);
      if (res.ok) {
        const body = await res.json() as { snapshot?: HealthSnapshot; ok?: boolean };
        if (body?.snapshot) {
          const merged = mergeSnap(MOCK_SNAPSHOT, { ...body.snapshot, source: body.snapshot.source ?? 'cache' });
          try { await AsyncStorage.setItem(KEY, JSON.stringify(merged)); } catch { /* ignore */ }
          return merged;
        }
      }
    } catch { /* silent */ }
  }

  if (local) return mergeSnap(MOCK_SNAPSHOT, { ...local, source: local.source ?? 'cache' });
  return { ...MOCK_SNAPSHOT };
}

export async function saveHealthSnapshot(snap: HealthSnapshot): Promise<HealthSnapshot> {
  const next: HealthSnapshot = { ...snap, updated_at: new Date().toISOString() };
  try { await AsyncStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

/** POST /v1/health/snapshot when API_BASE set; failures silent */
export async function postHealthSnapshot(snap: HealthSnapshot): Promise<boolean> {
  if (!API_BASE) return false;
  try {
    const res = await fetch(`${API_BASE}/v1/health/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...snap, replace: true }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function persistAndMaybePost(snap: HealthSnapshot): Promise<HealthSnapshot> {
  const saved = await saveHealthSnapshot(snap);
  await saveLocalHistoryEntry(saved);
  void postHealthSnapshot(saved);
  return saved;
}

function localDayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function saveLocalHistoryEntry(snap: HealthSnapshot): Promise<void> {
  if (!snap || snap.source === 'mock') return;
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    const prev: HealthHistoryDay[] = raw ? JSON.parse(raw) : [];
    const day = localDayKey();
    const deepRatio = typeof snap.metric_quality?.deep_ratio === 'number' ? snap.metric_quality.deep_ratio : undefined;
    const entry: HealthHistoryDay = {
      day,
      source: snap.source ?? 'manual',
      updated_at: typeof snap.updated_at === 'string' ? snap.updated_at : new Date().toISOString(),
      sleep_hours: snap.sleep_hours,
      steps: snap.steps,
      active_kcal: snap.active_kcal,
      meals_today: snap.meals_today,
      training_done: snap.training_done,
      hrv_ms: snap.hrv_ms,
      resting_hr: snap.resting_hr,
      deep_ratio: deepRatio,
    };
    const next = [...prev.filter((d) => d && d.day !== day), entry]
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-14);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

export async function loadHealthHistory(): Promise<HealthHistoryDay[]> {
  let local: HealthHistoryDay[] = [];
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    if (raw) local = JSON.parse(raw) as HealthHistoryDay[];
  } catch { /* ignore */ }

  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/v1/health/history`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const body = await res.json() as { days?: HealthHistoryDay[] };
        if (Array.isArray(body?.days)) {
          const map = new Map<string, HealthHistoryDay>();
          for (const d of local) if (d?.day) map.set(d.day, d);
          for (const d of body.days) if (d?.day) map.set(d.day, d);
          const merged = [...map.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-14);
          try { await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(merged)); } catch { /* ignore */ }
          return merged;
        }
      }
    } catch { /* silent */ }
  }
  return local;
}

export async function clearLocalHealthCache(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([KEY, HISTORY_KEY, 'jarvis-recovery-conversations-v1', 'jarvis-home-conversation-v1', 'jarvis_home_habit_v1']);
  } catch { /* ignore */ }
}

function parseClockMinutes(str: string): number | null {
  const m = str.trim().match(/^(\d{1,2})[:：](\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function parseStageDuration(start: string, end: string): number | null {
  const s = parseClockMinutes(start);
  const e = parseClockMinutes(end);
  if (s !== null && e !== null) {
    let diff = e - s;
    if (diff <= 0) diff += 24 * 60;
    return diff <= 16 * 60 ? diff : null;
  }
  const sTime = Date.parse(start);
  const eTime = Date.parse(end);
  if (Number.isFinite(sTime) && Number.isFinite(eTime) && eTime > sTime) {
    const diff = Math.round((eTime - sTime) / 60000);
    return diff <= 24 * 60 ? diff : null;
  }
  return null;
}

function classifyStage(raw: string): 'deep' | 'rem' | 'core' | 'awake' | 'asleep' | null {
  if (/deep|深睡|深度/i.test(raw)) return 'deep';
  if (/rem|快速眼动|眼动/i.test(raw)) return 'rem';
  if (/core|light|核心|浅睡/i.test(raw)) return 'core';
  if (/awake|wake|清醒|醒/i.test(raw)) return 'awake';
  if (/asleep|sleep|睡眠|入睡/i.test(raw)) return 'asleep';
  return null;
}

export function parseMorningReportLocal(raw: string): { snapshot: HealthSnapshot; summary: MorningReportSummary } {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('请先粘贴快捷指令导出的晨报内容。');
  let obj: Record<string, unknown> = {};
  const stages: { stage: string; start: string; end: string; minutes: number }[] = [];
  const totals = { deep: 0, core: 0, rem: 0, asleep: 0, awake: 0 };
  let awakeCount = 0;

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      obj = Array.isArray(parsed) ? { sleep_stages: parsed } : (parsed as Record<string, unknown>);
    } catch { /* treat as text */ }
  }

  const rawStages = Array.isArray(obj.sleep_stages) ? obj.sleep_stages : Array.isArray(obj.stages) ? obj.stages : [];
  if (rawStages.length > 0) {
    for (const item of rawStages) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const stage = classifyStage(String(r.stage ?? r.type ?? r.name ?? ''));
      const start = String(r.start ?? r.startDate ?? r.from ?? '');
      const end = String(r.end ?? r.endDate ?? r.to ?? '');
      const mins = parseStageDuration(start, end);
      if (!stage || mins === null) continue;
      totals[stage] += mins;
      if (stage === 'awake') awakeCount += 1;
      stages.push({ stage, start, end, minutes: mins });
    }
  } else {
    for (const line of trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
      const sm = line.match(/^([^\d\s:：-]+)\s*[:：]?\s*(\d{1,2}[:：]\d{2}|\d{4}-\d{2}-\d{2}T[^\s]+)\s*[-–—~至到]\s*(\d{1,2}[:：]\d{2}|\d{4}-\d{2}-\d{2}T[^\s]+)/);
      if (sm) {
        const stage = classifyStage(sm[1]);
        const start = sm[2].replace('：', ':');
        const end = sm[3].replace('：', ':');
        const mins = stage ? parseStageDuration(start, end) : null;
        if (stage && mins !== null) {
          totals[stage] += mins;
          if (stage === 'awake') awakeCount += 1;
          stages.push({ stage, start, end, minutes: mins });
          continue;
        }
      }
      const nm = line.match(/(-?\d+(?:\.\d+)?)/);
      if (!nm) continue;
      const val = Number(nm[1]);
      if (!Number.isFinite(val) || val < 0) continue;
      if (/步数|steps/i.test(line)) obj.steps = Math.round(val);
      else if (/静息心率|resting.?hr|心率/i.test(line)) obj.resting_hr = Math.round(val);
      else if (/hrv/i.test(line)) obj.hrv_ms = Math.round(val * 10) / 10;
      else if (/活动热量|热量|kcal|卡路里/i.test(line)) obj.active_kcal = Math.round(val);
      else if (/总睡眠|睡眠时长|sleep.?hours/i.test(line)) obj.sleep_hours = Math.round(val * 10) / 10;
      else if (/餐次|meals/i.test(line)) obj.meals_today = Math.round(val);
      else if (/喝水|饮水|water/i.test(line)) obj.water_ml = Math.round(val);
    }
  }

  const asleepMinutes = totals.deep + totals.core + totals.rem + totals.asleep;
  const snapshot: HealthSnapshot = { source: 'shortcut', updated_at: new Date().toISOString() };
  if (stages.length > 0 && asleepMinutes > 0) {
    snapshot.sleep_hours = Math.round((asleepMinutes / 60) * 10) / 10;
    snapshot.sleep_start = stages[0].start;
    snapshot.sleep_end = stages[stages.length - 1].end;
    snapshot.awake_count = awakeCount;
    snapshot.sleep_stages = stages;
    snapshot.metric_quality = {
      source: 'shortcut_morning_report',
      asleep_minutes: asleepMinutes,
      deep_minutes: totals.deep,
      deep_ratio: Math.round((totals.deep / asleepMinutes) * 1000) / 10,
      rem_minutes: totals.rem,
      core_minutes: totals.core,
      awake_minutes: totals.awake,
    };
  } else if (typeof obj.sleep_hours === 'number' && Number.isFinite(obj.sleep_hours)) {
    snapshot.sleep_hours = Math.round(obj.sleep_hours * 10) / 10;
  }

  for (const key of ['steps', 'active_kcal', 'resting_hr', 'hrv_ms', 'meals_today', 'water_ml', 'free_minutes', 'budget_left'] as const) {
    const val = Number(obj[key]);
    if (obj[key] !== undefined && Number.isFinite(val) && val >= 0) snapshot[key] = val;
  }

  const metricCount = Object.keys(snapshot).filter((k) => k !== 'source' && k !== 'updated_at').length;
  if (metricCount === 0) throw new Error('未识别到有效的晨报字段。请检查睡眠阶段时间或步数/心率格式。');

  return {
    snapshot,
    summary: {
      stage_count: stages.length,
      asleep_minutes: asleepMinutes,
      sleep_hours: snapshot.sleep_hours ?? null,
      deep_minutes: totals.deep,
      deep_ratio: asleepMinutes > 0 ? Math.round((totals.deep / asleepMinutes) * 1000) / 10 : null,
      rem_minutes: totals.rem,
      awake_count: stages.length ? awakeCount : null,
    },
  };
}

export async function importMorningReport(raw: string): Promise<{ snapshot: HealthSnapshot; summary: MorningReportSummary; source: 'server' | 'local' }> {
  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/v1/health/morning-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: raw }),
      });
      if (res.ok) {
        const body = await res.json() as { snapshot: HealthSnapshot; summary: MorningReportSummary };
        const saved = await saveHealthSnapshot(body.snapshot);
        await saveLocalHistoryEntry(saved);
        return { snapshot: saved, summary: body.summary, source: 'server' };
      }
      if (res.status === 400) {
        const errBody = await res.json().catch(() => ({})) as { message?: string };
        throw new Error(errBody.message || '晨报格式无法解析，请检查内容。');
      }
    } catch (e) {
      if (e instanceof Error && /晨报|字段|格式/.test(e.message)) throw e;
    }
  }
  const local = parseMorningReportLocal(raw);
  const saved = await saveHealthSnapshot(local.snapshot);
  await saveLocalHistoryEntry(saved);
  return { snapshot: saved, summary: local.summary, source: 'local' };
}

export function buildFollowFromSnapshot(st: HealthSnapshot): {
  hint: string;
  plan: string;
  updates: { id: string; because: string; change: string; text?: string; facts?: { sleep_hours?: number } }[];
} {
  const sleep = Number(st.sleep_hours);
  const steps = Number(st.steps);
  const kcal = Number(st.active_kcal);
  const meals = Number(st.meals_today);
  const done = st.training_done === true;
  const updates: { id: string; because: string; change: string; text?: string; facts?: { sleep_hours?: number } }[] = [];

  if (Number.isFinite(sleep) && sleep < 6) {
    updates.push({
      id: 'follow-sleep-downshift',
      because: `昨晚只睡了 ${sleep} 小时`,
      change: '今晚训练建议下调为低冲击或恢复拉伸',
      text: `因昨晚只睡了 ${sleep} 小时 → 今晚训练已下调`,
      facts: { sleep_hours: sleep },
    });
  } else if (Number.isFinite(sleep) && sleep >= 7 && done) {
    updates.push({
      id: 'follow-recovered',
      because: `睡满 ${sleep} 小时且今日已完成训练`,
      change: '明天可回到常规力量节奏',
      text: `昨晚睡了 ${sleep} 小时且训练已完成 → 明天可回到常规力量`,
      facts: { sleep_hours: sleep },
    });
  }

  if (Number.isFinite(steps) && steps < 3000 && !(Number.isFinite(sleep) && sleep < 6)) {
    updates.push({
      id: 'follow-steps-low',
      because: `今日步数 ${Math.floor(steps)} 步`,
      change: '饭后可加 10 分钟散步',
      text: `今日步数 ${Math.floor(steps)} → 加 10 分钟散步，不加压力量`,
    });
  } else if (Number.isFinite(kcal) && kcal < 150 && !(Number.isFinite(sleep) && sleep < 6)) {
    updates.push({
      id: 'follow-kcal-low',
      because: `今日活动约 ${Math.floor(kcal)} kcal`,
      change: '可补 10 分钟轻松散步',
      text: `今日活动约 ${Math.floor(kcal)} kcal → 加 10 分钟散步`,
    });
  }

  if (Number.isFinite(meals) && meals === 0) {
    updates.push({
      id: 'follow-no-meal',
      because: '今天还没记饮食',
      change: '下一餐优先用冰箱现有食材',
      text: '今天还没记饮食 → 下一餐先用冰箱现有食材',
    });
  } else if (Number.isFinite(meals) && meals >= 4) {
    updates.push({
      id: 'follow-meals-heavy',
      because: `今天已记 ${meals} 餐`,
      change: '晚间不加餐，少量饮水即可',
      text: `今天已 ${meals} 餐 → 晚间不加餐，喝水即可`,
    });
  }

  if (typeof st.budget_left === 'number' && Number.isFinite(st.budget_left) && st.budget_left <= 0) {
    updates.push({
      id: 'follow-budget-freeze',
      because: '本周预算已用完',
      change: '后续餐次优先冰箱，不点外卖',
      text: '本周预算已用完 → 后续餐次优先冰箱，不点外卖',
    });
  }

  const plan = st.source === 'mock'
    ? '演示健康数据 · 尚未连接 Apple 健康'
    : st.source === 'shortcut'
      ? '已通过快捷指令晨报导入 · 按你的记录动态调整'
      : '当前手动记录 · 根据你的反馈调整建议';
  return { hint: updates[0]?.change ?? '', plan, updates };
}

export type HealthBlockId = 'sleep' | 'activity' | 'training' | 'meals';

export type HealthBlock = {
  id: HealthBlockId;
  title: string;
  conclusion: string;
  value: string;
  unit: string;
  detail: string;
};

export function blocksFromSnapshot(st: HealthSnapshot): HealthBlock[] {
  const sleep = Number(st.sleep_hours);
  const steps = Number(st.steps);
  const kcal = Number(st.active_kcal);
  const meals = Number(st.meals_today);
  const done = st.training_done === true;

  const sleepConcl = !Number.isFinite(sleep)
    ? '还没读到睡眠，回头再问你'
    : st.source === 'mock' ? '演示睡眠记录' : '结合个人历史与感受看这晚睡眠';

  const useSteps = Number.isFinite(steps);
  const actVal = useSteps ? String(Math.floor(steps)) : (Number.isFinite(kcal) ? String(Math.floor(kcal)) : '—');
  const actUnit = useSteps ? '步' : (Number.isFinite(kcal) ? 'kcal' : '');
  const actConcl = useSteps
    ? (steps < 3000 ? '活动偏少，可加散步' : '活动量还可以')
    : Number.isFinite(kcal)
      ? (kcal < 150 ? '活动热量偏低' : '活动热量够用')
      : '还没读到活动';

  return [
    {
      id: 'sleep',
      title: '今日睡眠',
      conclusion: sleepConcl,
      value: Number.isFinite(sleep) ? (Math.round(sleep * 10) / 10).toString() : '—',
      unit: '小时',
      detail: Number.isFinite(sleep)
        ? `昨晚约 ${sleep} 小时。这条记录不能单独决定训练强度，需要结合个人历史与当前感受。`
        : '连接 Apple 健康或手动填写后，这里会显示睡眠结论。',
    },
    {
      id: 'activity',
      title: '活动',
      conclusion: actConcl,
      value: actVal,
      unit: actUnit,
      detail: useSteps
        ? `今日步数 ${Math.floor(steps)}。是否增加活动还需要结合当前感受与日程。`
        : Number.isFinite(kcal)
          ? `今日活动约 ${Math.floor(kcal)} kcal。`
          : '可同步步数或活动热量。',
    },
    {
      id: 'training',
      title: '训练',
      conclusion: done ? '今日训练已完成' : '今天还没练',
      value: done ? '1' : '0',
      unit: '次',
      detail: done ? '今天的训练已勾选完成。睡够时可回到常规力量。' : '还没完成今日训练。可以和助手结合当前感受讨论强度。',
    },
    {
      id: 'meals',
      title: '饮食',
      conclusion: !Number.isFinite(meals) ? '还没记饮食' : meals === 0 ? '今天还没吃饭记录' : meals >= 4 ? '餐次已经偏多' : `已记 ${meals} 餐`,
      value: Number.isFinite(meals) ? String(meals) : '—',
      unit: '餐',
      detail: Number.isFinite(meals)
        ? `今天已记 ${meals} 餐。0 餐会提醒用冰箱；≥4 餐晚间不加餐。`
        : '记下餐次后，饮食秘书会按预算与冰箱调整。',
    },
  ];
}

/** Merge snapshot into talk state — having sleep_hours lets backend skip ask */
export function talkStateFromSnapshot(snap: HealthSnapshot): Record<string, unknown> {
  return {
    sleep_hours: snap.sleep_hours,
    steps: snap.steps,
    active_kcal: snap.active_kcal,
    training_done: snap.training_done,
    meals_today: snap.meals_today,
    fridge: snap.fridge ?? ['egg', 'rice'],
    budget_left: snap.budget_left ?? 300,
    free_minutes: snap.free_minutes ?? 40,
  };
}

export function healthKitAvailable(): boolean {
  // A native bridge has not been implemented on any platform.
  return false;
}
