/**
 * Morning report parser — supports iPhone Shortcuts exported JSON or structured text
 * with sleep stage timestamps (stage + start + end) plus steps / HR / HRV / active kcal.
 * Never invents missing metrics.
 */

const STAGE_MAP = [
  { key: 'deep', match: /deep|深睡|深度/i },
  { key: 'rem', match: /rem|快速眼动|眼动/i },
  { key: 'core', match: /core|light|核心|浅睡/i },
  { key: 'awake', match: /awake|wake|清醒|醒/i },
  { key: 'asleep', match: /asleep|sleep|睡眠|入睡/i },
];

function classifyStage(raw) {
  const s = String(raw || '').trim();
  for (const row of STAGE_MAP) {
    if (row.match.test(s)) return row.key;
  }
  return null;
}

function parseClockMinutes(str) {
  const m = String(str || '').trim().match(/^(\d{1,2})[:：](\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function durationMinutes(start, end) {
  if (typeof start === 'string' && typeof end === 'string') {
    const sClock = parseClockMinutes(start);
    const eClock = parseClockMinutes(end);
    if (sClock !== null && eClock !== null) {
      let diff = eClock - sClock;
      if (diff <= 0) diff += 24 * 60;
      return diff <= 16 * 60 ? diff : null;
    }
    const sTime = Date.parse(start);
    const eTime = Date.parse(end);
    if (Number.isFinite(sTime) && Number.isFinite(eTime) && eTime > sTime) {
      const diff = Math.round((eTime - sTime) / 60000);
      return diff <= 24 * 60 ? diff : null;
    }
  }
  return null;
}

function parseTextReport(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const stages = [];
  const metrics = {};

  for (const line of lines) {
    const stageMatch = line.match(
      /^([^\d\s:：-]+)\s*[:：]?\s*(\d{1,2}[:：]\d{2}|\d{4}-\d{2}-\d{2}T[^\s]+)\s*[-–—~至到]\s*(\d{1,2}[:：]\d{2}|\d{4}-\d{2}-\d{2}T[^\s]+)/,
    );
    if (stageMatch) {
      const kind = classifyStage(stageMatch[1]);
      if (kind) {
        stages.push({
          stage: kind,
          label: stageMatch[1].trim(),
          start: stageMatch[2].replace('：', ':'),
          end: stageMatch[3].replace('：', ':'),
        });
        continue;
      }
    }
    const numMatch = line.match(/(-?\d+(?:\.\d+)?)/);
    if (!numMatch) continue;
    const val = Number(numMatch[1]);
    if (!Number.isFinite(val) || val < 0) continue;
    if (/步数|steps/i.test(line)) metrics.steps = Math.round(val);
    else if (/静息心率|resting.?hr|心率/i.test(line)) metrics.resting_hr = Math.round(val);
    else if (/hrv/i.test(line)) metrics.hrv_ms = Math.round(val * 10) / 10;
    else if (/活动热量|热量|kcal|卡路里/i.test(line)) metrics.active_kcal = Math.round(val);
    else if (/总睡眠|睡眠时长|sleep.?hours/i.test(line)) metrics.sleep_hours = Math.round(val * 10) / 10;
    else if (/餐次|吃了.*餐|meals/i.test(line)) metrics.meals_today = Math.round(val);
    else if (/喝水|饮水|water/i.test(line)) metrics.water_ml = Math.round(val);
  }

  return { sleep_stages: stages, ...metrics };
}

function normalizeInput(payload) {
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? { sleep_stages: parsed } : parsed;
      } catch {
        // fall through to text parser
      }
    }
    return parseTextReport(trimmed);
  }
  if (payload && typeof payload === 'object') {
    if (typeof payload.text === 'string' && !payload.sleep_stages) {
      return { ...payload, ...normalizeInput(payload.text) };
    }
    return payload;
  }
  return {};
}

export function parseMorningReport(payload) {
  const data = normalizeInput(payload);
  const rawStages = Array.isArray(data.sleep_stages)
    ? data.sleep_stages
    : Array.isArray(data.stages)
      ? data.stages
      : [];

  const normalizedStages = [];
  const totals = { deep: 0, core: 0, rem: 0, asleep: 0, awake: 0 };
  let awakeCount = 0;

  for (const item of rawStages) {
    if (!item || typeof item !== 'object') continue;
    const stage = classifyStage(item.stage || item.type || item.name || item.value);
    const start = item.start || item.startDate || item.from;
    const end = item.end || item.endDate || item.to;
    const mins = durationMinutes(start, end);
    if (!stage || mins === null) continue;
    totals[stage] += mins;
    if (stage === 'awake') awakeCount += 1;
    normalizedStages.push({ stage, start, end, minutes: mins });
  }

  const asleepMinutes = totals.deep + totals.core + totals.rem + totals.asleep;
  const snapshot = { source: 'shortcut' };

  if (normalizedStages.length > 0 && asleepMinutes > 0) {
    snapshot.sleep_hours = Math.round((asleepMinutes / 60) * 10) / 10;
    snapshot.sleep_start = String(normalizedStages[0].start);
    snapshot.sleep_end = String(normalizedStages[normalizedStages.length - 1].end);
    snapshot.awake_count = awakeCount;
    snapshot.sleep_stages = normalizedStages;
    snapshot.metric_quality = {
      source: 'shortcut_morning_report',
      asleep_minutes: asleepMinutes,
      deep_minutes: totals.deep,
      rem_minutes: totals.rem,
      core_minutes: totals.core,
      awake_minutes: totals.awake,
      deep_ratio: asleepMinutes > 0 ? Math.round((totals.deep / asleepMinutes) * 1000) / 10 : 0,
    };
  } else if (Number.isFinite(Number(data.sleep_hours)) && Number(data.sleep_hours) >= 0) {
    snapshot.sleep_hours = Math.round(Number(data.sleep_hours) * 10) / 10;
  }

  for (const key of ['steps', 'active_kcal', 'resting_hr', 'hrv_ms', 'meals_today', 'free_minutes', 'budget_left', 'water_ml', 'respiratory_rate', 'spo2_percent', 'wrist_temperature_c']) {
    if (data[key] !== undefined && data[key] !== null && data[key] !== '') {
      const n = Number(data[key]);
      if (Number.isFinite(n) && n >= 0) snapshot[key] = n;
    }
  }
  if (data.training_done === true || data.training_done === false) {
    snapshot.training_done = data.training_done;
  }
  if (Array.isArray(data.fridge) && data.fridge.length) {
    snapshot.fridge = data.fridge.map((x) => String(x).trim().toLowerCase()).filter(Boolean);
  }

  const metricKeys = Object.keys(snapshot).filter((k) => k !== 'source');
  if (metricKeys.length === 0) {
    const err = new Error('未识别到有效的晨报字段。请提供睡眠阶段（含起止时间）或步数/心率/HRV 等数据。');
    err.code = 'BAD_INPUT';
    throw err;
  }

  const summary = {
    stage_count: normalizedStages.length,
    asleep_minutes: asleepMinutes,
    sleep_hours: snapshot.sleep_hours ?? null,
    deep_minutes: totals.deep,
    deep_ratio: asleepMinutes > 0 ? Math.round((totals.deep / asleepMinutes) * 1000) / 10 : null,
    rem_minutes: totals.rem,
    awake_count: normalizedStages.length ? awakeCount : null,
  };

  return { snapshot, summary };
}
