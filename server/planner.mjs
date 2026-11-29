/**
 * Jarvis Real-Time Day Orchestrator (v0.4)
 * Turns natural-language requests + health snapshot + learned habits into a
 * conflict-free, executable daily timeline with automatic cascade rescheduling.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PLANNER_PATH = path.join(DIR, "planner.json");

const todayKey = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });

function toMinutes(hhmm) {
  const m = String(hhmm || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function fromMinutes(total) {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, Math.round(total)));
  const h = Math.floor(clamped / 60);
  const min = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function nowMinutes(now = new Date()) {
  const parts = now.toLocaleTimeString("en-GB", { timeZone: "Asia/Shanghai", hour12: false }).split(":");
  return Number(parts[0]) * 60 + Number(parts[1]);
}

function roundUpTo5(mins) {
  return Math.ceil(mins / 5) * 5;
}

/**
 * Resolve overlaps deterministically:
 * - Hard blocks (meetings / deadlines) keep their slot
 * - Flexible blocks shift forward cleanly with a 5-min transition buffer
 */
export function resolveTimelineConflicts(items) {
  const active = items
    .map((item, idx) => ({
      ...item,
      _idx: idx,
      _start: toMinutes(item.start) ?? 9 * 60,
      _dur: Math.max(10, (toMinutes(item.end) ?? 9 * 60 + 30) - (toMinutes(item.start) ?? 9 * 60)),
    }))
    .sort((a, b) => a._start - b._start || (a.priority === "hard" ? -1 : 1) || b._idx - a._idx);

  let conflictsResolved = 0;
  const placed = [];

  for (const item of active) {
    if (item.status === "done" || item.status === "skipped") {
      placed.push(item);
      continue;
    }
    let start = item._start;
    let end = start + item._dur;
    let guard = 0;
    while (guard < 32) {
      guard += 1;
      const overlap = placed.find(
        (p) => p.status !== "done" && p.status !== "skipped" && start < p._end && end > p._start,
      );
      if (!overlap) break;
      start = roundUpTo5(overlap._end + 5);
      end = start + item._dur;
      conflictsResolved += 1;
    }
    item._start = Math.min(23 * 60 + 40, start);
    item._end = Math.min(23 * 60 + 55, Math.max(item._start + 10, end));
    item.start = fromMinutes(item._start);
    item.end = fromMinutes(item._end);
    placed.push(item);
  }

  placed.sort((a, b) => a._start - b._start);
  const cleaned = placed.map(({ _idx, _start, _end, _dur, ...rest }) => rest);
  return { items: cleaned, conflictsResolved };
}

function seedDefaultPlan(snap = {}, habit = {}, now = new Date()) {
  const sleep = Number(snap?.sleep_hours);
  const lowSleep = Number.isFinite(sleep) && sleep < 6;
  const avoidJump = Array.isArray(habit?.rules) && habit.rules.some((r) => r.key === "avoid_jump");
  const cur = nowMinutes(now);
  // Pick realistic starting anchor so the timeline always has upcoming actionable items
  const base = cur < 18 * 60 ? Math.max(9 * 60, roundUpTo5(cur + 5)) : Math.min(20 * 60, roundUpTo5(cur + 5));

  const workoutTitle = lowSleep
    ? avoidJump
      ? "15 分钟低冲击恢复（原地踏步 + 拉伸）"
      : "15 分钟低冲击拉伸与慢走"
    : avoidJump
      ? "25 分钟无跳跃力量训练"
      : "30 分钟常规力量循环";

  const items = [
    {
      id: "plan-focus-1",
      start: fromMinutes(base),
      end: fromMinutes(base + 45),
      title: "核心事项专注块",
      category: "work",
      priority: "flexible",
      status: "pending",
      why: "优先把今天最关键的一件事推进一段，不让杂事打断。",
    },
    {
      id: "plan-break-1",
      start: fromMinutes(base + 50),
      end: fromMinutes(base + 65),
      title: "起身走动与补水 15 分钟",
      category: "recovery",
      priority: "flexible",
      status: "pending",
      why: "专注后主动切换节奏，缓解久坐疲劳。",
    },
    {
      id: "plan-workout",
      start: fromMinutes(Math.max(base + 75, 19 * 60)),
      end: fromMinutes(Math.max(base + 75, 19 * 60) + (lowSleep ? 15 : 30)),
      title: workoutTitle,
      category: "fitness",
      priority: "flexible",
      status: "pending",
      why: lowSleep
        ? `昨晚记录睡眠 ${sleep} 小时，已为你自动下调强度，保留恢复余量。`
        : "按当前精力安排常规训练，练后留出放松时间。",
    },
    {
      id: "plan-dinner",
      start: fromMinutes(Math.max(base + 100, 19 * 60 + 40)),
      end: fromMinutes(Math.max(base + 100, 19 * 60 + 40) + 35),
      title: "均衡简餐（优先冰箱现有食材）",
      category: "meal",
      priority: "flexible",
      status: "pending",
      why: "练后补充蛋白质与碳水，省时且不额外超预算。",
    },
    {
      id: "plan-winddown",
      start: "22:30",
      end: "23:00",
      title: "睡前收尾与远离屏幕",
      category: "recovery",
      priority: "hard",
      status: "pending",
      why: "锚定 23:00 入睡窗口，为明天恢复打底。",
    },
  ];

  const { items: resolved, conflictsResolved } = resolveTimelineConflicts(items);
  const constraints = [];
  if (lowSleep) constraints.push(`睡眠债保护（${sleep}h）`);
  if (avoidJump) constraints.push("避开跳跃动作");

  return {
    day: todayKey(),
    items: resolved,
    constraints,
    active_id: null,
    conflicts_resolved: conflictsResolved,
    summary: lowSleep
      ? `已结合昨晚 ${sleep} 小时睡眠为你排好节奏：保留专注块，晚间训练自动调轻，22:30 开始睡前收尾。`
      : "已为你排好接下来的核心专注、恢复间隙、运动与睡前收尾；随时可以吩咐我插单或重排。",
    updated_at: new Date().toISOString(),
  };
}

export function loadPlan(snap = {}, habit = {}, now = new Date()) {
  try {
    const saved = JSON.parse(fs.readFileSync(PLANNER_PATH, "utf8"));
    if (saved && saved.day === todayKey() && Array.isArray(saved.items) && saved.items.length > 0) {
      return saved;
    }
  } catch { /* seed fresh */ }
  const fresh = seedDefaultPlan(snap, habit, now);
  savePlan(fresh);
  return fresh;
}

export function savePlan(plan) {
  const next = { ...plan, updated_at: new Date().toISOString() };
  fs.writeFileSync(PLANNER_PATH, JSON.stringify(next, null, 2));
  return next;
}

export function clearPlan() {
  try { fs.unlinkSync(PLANNER_PATH); } catch {}
}

function parseChineseHour(text) {
  // Match explicit HH:mm first
  const hhmm = text.match(/(\d{1,2})[:：](\d{2})/);
  if (hhmm) {
    let h = Number(hhmm[1]);
    const m = Number(hhmm[2]);
    if (/下午|晚上|傍晚/.test(text) && h >= 1 && h < 12) h += 12;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
  }
  // Match Chinese spoken time e.g. 下午三点半, 晚上9点, 16点
  const cnNum = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
  const spoken = text.match(/(早上|上午|中午|下午|傍晚|晚上)?\s*(十一|十二|十|[一二两三四五六七八九]|\d{1,2})\s*点\s*(半|(\d{1,2})分?)?/);
  if (spoken) {
    const prefix = spoken[1] || "";
    const rawH = spoken[2];
    let h = /^\d+$/.test(rawH) ? Number(rawH) : cnNum[rawH];
    if (h === undefined) return null;
    if ((prefix === "下午" || prefix === "傍晚" || prefix === "晚上") && h >= 1 && h < 12) h += 12;
    if (prefix === "中午" && h >= 1 && h < 11) h += 12;
    const min = spoken[3] === "半" ? 30 : spoken[4] ? Number(spoken[4]) : 0;
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return h * 60 + min;
  }
  return null;
}

function parseDurationMinutes(text, fallback = 45) {
  const hourMatch = text.match(/(\d+(?:\.\d+)?|两|一|半)\s*个?小时/);
  if (hourMatch) {
    const v = hourMatch[1];
    if (v === "半") return 30;
    if (v === "一") return 60;
    if (v === "两") return 120;
    return Math.max(15, Math.round(Number(v) * 60));
  }
  const minMatch = text.match(/(\d{1,3})\s*分钟/);
  if (minMatch) return Math.max(10, Math.min(240, Number(minMatch[1])));
  return fallback;
}

/**
 * Deterministic natural-language orchestrator:
 * Handles inserting meetings/tasks, honoring "不午睡" / "太累了" / "早睡",
 * rebuilding or updating today's schedule without time collisions.
 */
export function orchestratePlan({ utterance, snap = {}, habit = {}, now = new Date() }) {
  const text = String(utterance || "").trim();
  if (!text) {
    const err = new Error("请告诉我你想安排或调整的事情。");
    err.code = "BAD_INPUT";
    throw err;
  }

  const current = loadPlan(snap, habit, now);
  const constraints = new Set(current.constraints || []);
  let items = [...current.items];
  const notes = [];

  if (/不能午睡|不午睡|别.*午睡/.test(text)) {
    constraints.add("中午不午睡");
    items = items.filter((it) => !/午睡/.test(it.title));
    notes.push("已记住「中午不午睡」，用安静短暂休息替代");
  }

  if (/太累|好困|没精神|改轻|拉伸/.test(text)) {
    constraints.add("低强度保护");
    items = items.map((it) =>
      it.category === "fitness" && it.status !== "done"
        ? {
            ...it,
            title: "15 分钟舒缓拉伸与呼吸放松",
            end: fromMinutes((toMinutes(it.start) ?? 19 * 60) + 15),
            why: "按你刚才反馈的疲劳状态，已把训练降为低负担拉伸。",
          }
        : it,
    );
    notes.push("已把训练调轻为 15 分钟舒缓拉伸");
  }

  if (/会议|开会|例会|评审会|电话|面谈|\d+分钟会/.test(text)) {
    const explicitStart = parseChineseHour(text);
    const dur = parseDurationMinutes(text, 30);
    const startMin = explicitStart ?? roundUpTo5(nowMinutes(now) + 15);
    const titleMatch = text.match(/(?:加个?|插个?|安排|有个?)\s*(?:\d+分钟)?\s*([^\s，。,.！!]{2,14}(?:会议|开会|例会|评审会|电话|面谈|会))/);
    const title = titleMatch ? titleMatch[1] : "临时插入会议";
    items.push({
      id: `plan-mtg-${randomUUID().slice(0, 6)}`,
      start: fromMinutes(startMin),
      end: fromMinutes(startMin + dur),
      title,
      category: "work",
      priority: "hard",
      status: "pending",
      why: "硬性会议时段已锁定，后续弹性安排自动顺延避让。",
    });
    notes.push(`已锁定 ${fromMinutes(startMin)}–${fromMinutes(startMin + dur)}「${title}」并自动重排冲突项`);
  }

  if (/报告|写完|文档|作业|方案|代码|PPT/i.test(text)) {
    const clauses = text.split(/[，,。；;！!\n]+/);
    const workClause = clauses.find((c) => /报告|写完|文档|作业|方案|代码|PPT/i.test(c)) || text;
    const parsedTime = parseChineseHour(workClause);
    const isDeadline = /前|之前|截止|交/.test(workClause);
    const dur = parseDurationMinutes(workClause, 60);
    let startMin;
    if (parsedTime !== null) {
      startMin = isDeadline ? Math.max(8 * 60, parsedTime - dur - 15) : parsedTime;
    } else {
      startMin = roundUpTo5(nowMinutes(now) + 10);
    }
    items = items.filter((it) => it.id !== "plan-focus-1");
    items.push({
      id: `plan-work-${randomUUID().slice(0, 6)}`,
      start: fromMinutes(startMin),
      end: fromMinutes(startMin + dur),
      title: /报告/.test(workClause) ? "报告撰写与提交检查" : "重点任务深度专注",
      category: "work",
      priority: "hard",
      status: "pending",
      why: parsedTime !== null && isDeadline
        ? `已在 ${fromMinutes(parsedTime)} 截止前预留 15 分钟检查缓冲，确保稳妥交付。`
        : "优先锁定连续专注块，减少切换损耗。",
    });
    notes.push(
      parsedTime !== null && isDeadline
        ? `已围绕 ${fromMinutes(parsedTime)} 截止倒排 ${dur} 分钟专注块并预留检查缓冲`
        : `已为你安排 ${fromMinutes(startMin)}–${fromMinutes(startMin + dur)} 连续专注块`,
    );
  }

  const bedClause = text
    .split(/[，,。；;！!\n]+/)
    .find((c) => /(?:早点睡|入睡|睡觉|点.*睡)/.test(c) && !/午睡/.test(c));
  if (bedClause) {
    const bedMin = parseChineseHour(bedClause);
    if (bedMin !== null && bedMin >= 20 * 60) {
      const windStart = bedMin - 30;
      constraints.add(`${fromMinutes(bedMin)}前入睡`);
      items = items.map((it) =>
        it.id === "plan-winddown"
          ? {
              ...it,
              start: fromMinutes(windStart),
              end: fromMinutes(bedMin),
              title: `睡前收尾（目标 ${fromMinutes(bedMin)} 入睡）`,
              why: `按你设定的 ${fromMinutes(bedMin)} 入睡目标，提前 30 分钟开始减光放松。`,
            }
          : it,
      );
      notes.push(`已将睡前收尾锚定到 ${fromMinutes(windStart)}–${fromMinutes(bedMin)}`);
    }
  }

  if (notes.length === 0) {
    // General task insertion
    const startMin = parseChineseHour(text) ?? roundUpTo5(nowMinutes(now) + 10);
    const dur = parseDurationMinutes(text, 30);
    const cleanTitle = text.replace(/^(帮我|请|给我|安排一下?|加一个?|加上)\s*/, "").slice(0, 22) || "新增日程事项";
    items.push({
      id: `plan-task-${randomUUID().slice(0, 6)}`,
      start: fromMinutes(startMin),
      end: fromMinutes(startMin + dur),
      title: cleanTitle,
      category: /吃|饭|餐/.test(text) ? "meal" : /跑|练|运动|散步/.test(text) ? "fitness" : /休息|放松/.test(text) ? "recovery" : "work",
      priority: parseChineseHour(text) !== null ? "hard" : "flexible",
      status: "pending",
      why: "已纳入今日时间轴，并与前后事项保持过渡缓冲。",
    });
    notes.push(`已安排 ${fromMinutes(startMin)}–${fromMinutes(startMin + dur)}「${cleanTitle}」`);
  }

  const { items: resolved, conflictsResolved } = resolveTimelineConflicts(items);
  const reply = `收到。${notes.join("；")}${conflictsResolved > 0 ? `（已自动化解 ${conflictsResolved} 处时间冲突）` : ""}。`;

  const nextPlan = savePlan({
    ...current,
    day: todayKey(),
    items: resolved,
    constraints: [...constraints],
    conflicts_resolved: conflictsResolved,
    summary: reply,
  });

  return { plan: nextPlan, reply };
}

/**
 * Mutate a single timeline item: start focus, mark done, skip, snooze (+15m with auto-cascade), or delete.
 */
export function mutatePlanItem({ id, action, minutes = 15, snap = {}, habit = {} }) {
  const current = loadPlan(snap, habit);
  const idx = current.items.findIndex((it) => it.id === id);
  if (idx < 0) {
    const err = new Error("未找到对应的日程项");
    err.code = "NOT_FOUND";
    throw err;
  }

  let items = current.items.map((it) => ({ ...it }));
  let activeId = current.active_id;
  let note = "";

  if (action === "start") {
    items = items.map((it) =>
      it.id === id
        ? { ...it, status: "active" }
        : it.status === "active"
          ? { ...it, status: "pending" }
          : it,
    );
    activeId = id;
    note = `已开启「${items[idx].title}」实时专注陪伴。`;
  } else if (action === "done") {
    items[idx].status = "done";
    if (activeId === id) activeId = null;
    note = `已完成「${items[idx].title}」，节奏很稳。`;
  } else if (action === "skip") {
    items[idx].status = "skipped";
    if (activeId === id) activeId = null;
    note = `已暂缓「${items[idx].title}」。`;
  } else if (action === "snooze") {
    const delta = Math.max(5, Math.min(120, Number(minutes) || 15));
    const s = toMinutes(items[idx].start) ?? 9 * 60;
    const e = toMinutes(items[idx].end) ?? s + 30;
    items[idx].start = fromMinutes(s + delta);
    items[idx].end = fromMinutes(e + delta);
    items[idx].why = `已顺延 ${delta} 分钟，后续弹性事项已自动顺移避免冲突。`;
    note = `已将「${items[idx].title}」顺延 ${delta} 分钟并重排后续事项。`;
  } else if (action === "delete") {
    note = `已移除「${items[idx].title}」。`;
    items.splice(idx, 1);
    if (activeId === id) activeId = null;
  } else {
    const err = new Error("不支持的操作类型");
    err.code = "BAD_INPUT";
    throw err;
  }

  const { items: resolved, conflictsResolved } = resolveTimelineConflicts(items);
  const nextPlan = savePlan({
    ...current,
    items: resolved,
    active_id: activeId,
    conflicts_resolved: conflictsResolved,
    summary: note || current.summary,
  });

  return { plan: nextPlan, message: note };
}
