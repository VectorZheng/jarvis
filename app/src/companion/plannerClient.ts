import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE } from '../config';

export type PlanCategory = 'work' | 'fitness' | 'meal' | 'recovery' | 'routine';
export type PlanPriority = 'hard' | 'flexible';
export type PlanStatus = 'pending' | 'active' | 'done' | 'skipped';

export type PlanItem = {
  id: string;
  start: string;
  end: string;
  title: string;
  category: PlanCategory;
  priority: PlanPriority;
  status: PlanStatus;
  why: string;
};

export type DayPlan = {
  day: string;
  items: PlanItem[];
  constraints: string[];
  active_id: string | null;
  conflicts_resolved: number;
  summary: string;
  updated_at: string;
};

export type PlanItemAction = 'start' | 'done' | 'skip' | 'snooze' | 'delete';

const PLAN_STORE_KEY = 'jarvis_day_plan_v1';

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function toMin(hhmm: string): number {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 9 * 60;
}

function fromMin(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(total)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

export function itemDurationMinutes(item: PlanItem): number {
  return Math.max(10, toMin(item.end) - toMin(item.start));
}

function defaultLocalPlan(): DayPlan {
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const base = Math.min(20 * 60, Math.max(9 * 60, Math.ceil((cur + 5) / 5) * 5));
  return {
    day: todayKey(),
    items: [
      {
        id: 'local-focus-1',
        start: fromMin(base),
        end: fromMin(base + 45),
        title: '核心事项专注块',
        category: 'work',
        priority: 'flexible',
        status: 'pending',
        why: '优先推进今天最重要的一件事，减少多任务切换。',
      },
      {
        id: 'local-break-1',
        start: fromMin(base + 50),
        end: fromMin(base + 65),
        title: '起身活动与补水 15 分钟',
        category: 'recovery',
        priority: 'flexible',
        status: 'pending',
        why: '短时恢复能保持下半段专注度。',
      },
      {
        id: 'local-workout',
        start: fromMin(Math.max(base + 75, 19 * 60)),
        end: fromMin(Math.max(base + 75, 19 * 60) + 20),
        title: '20 分钟低冲击恢复训练',
        category: 'fitness',
        priority: 'flexible',
        status: 'pending',
        why: '按当前状态自动匹配强度，不透支精力。',
      },
      {
        id: 'local-winddown',
        start: '22:30',
        end: '23:00',
        title: '睡前收尾与远离屏幕',
        category: 'recovery',
        priority: 'hard',
        status: 'pending',
        why: '锚定 23:00 入睡窗口，保障明日恢复。',
      },
    ],
    constraints: [],
    active_id: null,
    conflicts_resolved: 0,
    summary: 'J.A.R.V.I.S. 已为你排好接下来的节奏，随时告诉我插单、改期或开启专注。',
    updated_at: new Date().toISOString(),
  };
}

async function saveLocalPlan(plan: DayPlan): Promise<DayPlan> {
  try { await AsyncStorage.setItem(PLAN_STORE_KEY, JSON.stringify(plan)); } catch { /* ignore */ }
  return plan;
}

export async function clearLocalPlan(): Promise<void> {
  try { await AsyncStorage.removeItem(PLAN_STORE_KEY); } catch { /* ignore */ }
}

export async function fetchPlan(): Promise<DayPlan> {
  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/v1/planner`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const data = (await res.json()) as { plan?: DayPlan };
        if (data?.plan?.items) return saveLocalPlan(data.plan);
      }
    } catch { /* fallback to local */ }
  }
  try {
    const raw = await AsyncStorage.getItem(PLAN_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DayPlan;
      if (parsed?.day === todayKey() && Array.isArray(parsed.items) && parsed.items.length) return parsed;
    }
  } catch { /* ignore */ }
  return saveLocalPlan(defaultLocalPlan());
}

export async function orchestrateUtterance(utterance: string, fallbackPlan: DayPlan): Promise<{ plan: DayPlan; reply: string }> {
  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/v1/planner/orchestrate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ utterance }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = (await res.json()) as { plan?: DayPlan; reply?: string };
        if (data?.plan) {
          await saveLocalPlan(data.plan);
          return { plan: data.plan, reply: data.reply || data.plan.summary };
        }
      }
    } catch { /* fallback local */ }
  }
  const now = new Date();
  const start = fromMin(Math.ceil((now.getHours() * 60 + now.getMinutes() + 10) / 5) * 5);
  const end = fromMin(toMin(start) + 30);
  const nextItem: PlanItem = {
    id: `local-${Date.now()}`,
    start,
    end,
    title: utterance.trim().slice(0, 22),
    category: 'work',
    priority: 'flexible',
    status: 'pending',
    why: '已通过本地编排引擎加入今日时间轴。',
  };
  const reply = `收到，已将「${nextItem.title}」排入 ${start}–${end}。`;
  const nextPlan: DayPlan = {
    ...fallbackPlan,
    items: [...fallbackPlan.items, nextItem].sort((a, b) => toMin(a.start) - toMin(b.start)),
    summary: reply,
    updated_at: new Date().toISOString(),
  };
  await saveLocalPlan(nextPlan);
  return { plan: nextPlan, reply };
}

export async function updatePlanItem(
  id: string,
  action: PlanItemAction,
  fallbackPlan: DayPlan,
  minutes = 15,
): Promise<{ plan: DayPlan; message: string }> {
  if (API_BASE) {
    try {
      const res = await fetch(`${API_BASE}/v1/planner/item`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action, minutes }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data = (await res.json()) as { plan?: DayPlan; message?: string };
        if (data?.plan) {
          await saveLocalPlan(data.plan);
          return { plan: data.plan, message: data.message || data.plan.summary };
        }
      }
    } catch { /* fallback local */ }
  }

  let items = fallbackPlan.items.map((it) => ({ ...it }));
  const target = items.find((it) => it.id === id);
  let activeId = fallbackPlan.active_id;
  let message = '已更新日程状态';

  if (target) {
    if (action === 'start') {
      items = items.map((it) => (it.id === id ? { ...it, status: 'active' } : it.status === 'active' ? { ...it, status: 'pending' } : it));
      activeId = id;
      message = `已开启「${target.title}」专注陪伴`;
    } else if (action === 'done') {
      target.status = 'done';
      if (activeId === id) activeId = null;
      message = `已完成「${target.title}」`;
    } else if (action === 'skip') {
      target.status = 'skipped';
      if (activeId === id) activeId = null;
      message = `已跳过「${target.title}」`;
    } else if (action === 'snooze') {
      target.start = fromMin(toMin(target.start) + minutes);
      target.end = fromMin(toMin(target.end) + minutes);
      message = `已顺延「${target.title}」${minutes} 分钟`;
    } else if (action === 'delete') {
      items = items.filter((it) => it.id !== id);
      if (activeId === id) activeId = null;
      message = `已移除「${target.title}」`;
    }
  }
  const nextPlan: DayPlan = {
    ...fallbackPlan,
    items,
    active_id: activeId,
    summary: message,
    updated_at: new Date().toISOString(),
  };
  await saveLocalPlan(nextPlan);
  return { plan: nextPlan, message };
}

export function getNextActionableItem(plan: DayPlan | null): PlanItem | null {
  if (!plan?.items?.length) return null;
  const active = plan.items.find((it) => it.status === 'active');
  if (active) return active;
  return plan.items.find((it) => it.status === 'pending') ?? null;
}
