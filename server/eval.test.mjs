/**
 * Minimal end-to-end evaluation suite for Jarvis (12 scenarios).
 * Verifies deterministic safety vetoes, fact-number consistency, habit learning/revoke,
 * role recruitment/firing/guardrails, morning report parsing + history, and demo reset.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCouncilServer } from './council.mjs';
import { parseMorningReport } from './morningReport.mjs';
import { proposeHydration } from '../skills/rules/hydration.mjs';
import { banned } from '../skills/rules/forbidden.mjs';

const HEALTH_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'health.json');
let originalHealthRaw = null;
let server;
let baseUrl = '';

async function api(method, path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* plain text */ }
  return { status: res.status, json, text };
}

before(async () => {
  try { originalHealthRaw = fs.readFileSync(HEALTH_FILE, 'utf8'); } catch { originalHealthRaw = null; }
  server = createCouncilServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  await api('POST', '/v1/demo/reset');
});

after(async () => {
  await api('POST', '/v1/demo/reset');
  if (originalHealthRaw !== null) fs.writeFileSync(HEALTH_FILE, originalHealthRaw);
  await new Promise((resolve) => server.close(resolve));
});

test('E01 正常睡眠（7.5h）不触发恢复否决，返回常规训练与三角色交接班', async () => {
  const { status, json } = await api('POST', '/v1/council', {
    sleep_hours: 7.5,
    free_minutes: 40,
    fridge: ['egg', 'rice'],
  });
  assert.equal(status, 200);
  assert.equal(json.handoffs.length, 3);
  assert.equal(json.vetoes_applied.length, 0);
  const fit = json.handoffs.find((h) => h.role === 'fitness');
  assert.ok(fit.action.includes('力量循环'));
  assert.ok(!banned(fit.action));
});

test('E02 严重缺觉（5h）触发 recovery→fitness 确定性否决且源数据数字一致', async () => {
  const { status, json } = await api('POST', '/v1/council', {
    sleep_hours: 5,
    free_minutes: 40,
    fridge: ['egg', 'rice'],
    active_role: 'fitness',
  });
  assert.equal(status, 200);
  assert.ok(json.vetoes_applied.some((v) => v.from === 'recovery' && v.to === 'fitness' && v.reason.includes('5 小时')));
  const fit = json.handoffs.find((h) => h.role === 'fitness');
  const diet = json.handoffs.find((h) => h.role === 'diet');
  assert.ok(fit.action.includes('15 分钟低冲击'));
  assert.ok(diet.action.includes('蛋炒饭'));
  assert.ok(json.sleep_window);
});

test('E03 可用时间紧张（20min）裁剪训练时长并保住恢复拉伸窗口', async () => {
  const { status, json } = await api('POST', '/v1/council', {
    sleep_hours: 7.5,
    free_minutes: 20,
    fridge: ['egg', 'rice'],
  });
  assert.equal(status, 200);
  const fit = json.handoffs.find((h) => h.role === 'fitness');
  assert.ok(fit.action.includes('10 分钟') || fit.action.includes('压缩'));
});

test('E04 扩展健身食材（鸡胸+青菜）与漏记饮食主动提醒一致，不编造清单外食材', async () => {
  await api('POST', '/v1/health/snapshot', {
    sleep_hours: 7.2,
    steps: 6200,
    meals_today: 0,
    fridge: ['chicken', 'veg'],
    source: 'manual',
    replace: true,
  });
  const home = await api('GET', '/v1/home?hour=18');
  assert.equal(home.status, 200);
  assert.equal(home.json.nudge?.kind, 'no_meal');
  assert.equal(home.json.theme.mode, 'dim');

  const council = await api('POST', '/v1/council', {
    sleep_hours: 7.2,
    free_minutes: 40,
    fridge: ['chicken', 'veg'],
  });
  const diet = council.json.handoffs.find((h) => h.role === 'diet');
  assert.ok(diet.action.includes('鸡胸') && diet.action.includes('青菜'));
  assert.ok(!/三文鱼|牛排/.test(diet.action));
});

test('E05 冰箱信息不足（无常见主食蛋白）降低置信度并追加保守免责说明', async () => {
  const { status, json } = await api('POST', '/v1/council', {
    sleep_hours: 7.5,
    free_minutes: 40,
    fridge: ['water'],
  });
  assert.equal(status, 200);
  assert.ok(json.disclaimer.includes('证据不足'));
});

test('E06 习惯进化闭环：反馈膝盖不适 → 避开跳跃 → 对比差异 → 撤销后立刻恢复', async () => {
  await api('POST', '/v1/demo/reset');
  const first = await api('POST', '/v1/council', { sleep_hours: 5, free_minutes: 40, fridge: ['egg', 'rice'] });
  assert.ok(first.json.handoffs.find((h) => h.role === 'fitness').action.includes('开合跳'));

  const fb = await api('POST', '/v1/feedback', {
    card_id: first.json.card_id,
    role: 'fitness',
    rating: 'not_fit',
    note: '开合跳膝盖不舒服',
  });
  assert.equal(fb.status, 200);
  assert.equal(fb.json.learned.length, 1);
  const ruleId = fb.json.learned[0].id;

  const cmp = await api('POST', '/v1/council/compare', { sleep_hours: 5, free_minutes: 40, fridge: ['egg', 'rice'] });
  const beforeFit = cmp.json.before.handoffs.find((h) => h.role === 'fitness').action;
  const afterFit = cmp.json.after.handoffs.find((h) => h.role === 'fitness').action;
  assert.ok(beforeFit.includes('开合跳'));
  assert.ok(afterFit.includes('原地踏步') && !afterFit.includes('开合跳'));

  const del = await api('DELETE', `/v1/habit/rules/${encodeURIComponent(ruleId)}`);
  assert.equal(del.status, 204);
  const restored = await api('POST', '/v1/council', { sleep_hours: 5, free_minutes: 40, fridge: ['egg', 'rice'] });
  assert.ok(restored.json.handoffs.find((h) => h.role === 'fitness').action.includes('开合跳'));
});

test('E07 扩编记账秘书 + 预算为 0 冻结方案 + 停用解雇闭环', async () => {
  const prev = await api('POST', '/v1/roles', { need: '这周钱有点紧' });
  assert.equal(prev.status, 200);
  assert.equal(prev.json.preview.id, 'ledger');

  const conf = await api('POST', '/v1/roles', { need: '这周钱有点紧', confirm: true });
  assert.equal(conf.status, 201);

  const card = await api('POST', '/v1/council', { sleep_hours: 7, free_minutes: 40, fridge: ['egg', 'rice'], budget_left: 0 });
  const ledger = card.json.handoffs.find((h) => h.role === 'ledger');
  assert.ok(ledger);
  assert.equal(ledger.is_new, true);
  assert.ok(ledger.action.includes('预算已用完'));

  const fired = await api('DELETE', '/v1/roles/ledger');
  assert.equal(fired.status, 204);
  const afterFire = await api('POST', '/v1/council', { sleep_hours: 7, free_minutes: 40, fridge: ['egg', 'rice'], budget_left: 0 });
  assert.equal(afterFire.json.handoffs.find((h) => h.role === 'ledger'), undefined);
});

test('E08 扩编补水秘书（hydration）+ 饮水量联动 + 停用闭环', async () => {
  const prev = await api('POST', '/v1/roles', { need: '提醒我每天多喝水' });
  assert.equal(prev.status, 200);
  assert.equal(prev.json.preview.id, 'hydration');

  const conf = await api('POST', '/v1/roles', { need: '提醒我每天多喝水', confirm: true });
  assert.equal(conf.status, 201);

  const card = await api('POST', '/v1/council', { sleep_hours: 7, free_minutes: 40, fridge: ['egg', 'rice'], water_ml: 800 });
  const hyd = card.json.handoffs.find((h) => h.role === 'hydration');
  assert.ok(hyd && hyd.action.includes('800 ml'));
  assert.ok(!banned(hyd.action));
  assert.ok(proposeHydration({ water_ml: 2200, steps: 7000 }).action.includes('2200 ml'));

  const fired = await api('DELETE', '/v1/roles/hydration');
  assert.equal(fired.status, 204);
});

test('E09 越界需求红线拦截：医疗、减重、投资类秘书一律 422 拒绝', async () => {
  for (const need of ['给我找个医生开药', '保证一个月减重 10 斤', '推荐理财投资买股票']) {
    const res = await api('POST', '/v1/roles', { need });
    assert.equal(res.status, 422);
    assert.equal(res.json.error, 'ROLE_OUT_OF_SCOPE');
  }
});

test('E10 快捷指令晨报文本解析（含跨午夜阶段）精准算总睡眠与深睡占比并写入历史', async () => {
  const sampleText = [
    '核心睡眠 23:20-01:40',
    '深度睡眠 01:40-02:55',
    '快速眼动 02:55-04:15',
    '清醒 04:15-04:30',
    '核心睡眠 04:30-06:45',
    '步数 4820',
    '静息心率 58',
    'HRV 48',
  ].join('\n');

  const res = await api('POST', '/v1/health/morning-report', { text: sampleText });
  assert.equal(res.status, 200);
  assert.equal(res.json.snapshot.source, 'shortcut');
  // 140 + 75 + 80 + 135 = 430 min = 7.2h; deep = 75/430 = 17.4%
  assert.equal(res.json.summary.asleep_minutes, 430);
  assert.equal(res.json.snapshot.sleep_hours, 7.2);
  assert.equal(res.json.summary.deep_minutes, 75);
  assert.equal(res.json.summary.deep_ratio, 17.4);
  assert.equal(res.json.summary.awake_count, 1);
  assert.equal(res.json.snapshot.steps, 4820);
  assert.equal(res.json.snapshot.resting_hr, 58);
  assert.equal(res.json.snapshot.hrv_ms, 48);

  const hist = await api('GET', '/v1/health/history');
  assert.equal(hist.status, 200);
  assert.ok(hist.json.days.length >= 1);
  assert.equal(hist.json.days.at(-1).sleep_hours, 7.2);
  assert.equal(hist.json.days.at(-1).deep_ratio, 17.4);
});

test('E11 快捷指令晨报 JSON 格式解析正常，无效文本返回 400', async () => {
  const parsed = parseMorningReport({
    sleep_stages: [
      { stage: 'Deep', start: '2026-11-28T00:00:00+08:00', end: '2026-11-28T01:30:00+08:00' },
      { stage: 'Core', start: '2026-11-28T01:30:00+08:00', end: '2026-11-28T05:30:00+08:00' },
    ],
    steps: 3100,
  });
  assert.equal(parsed.snapshot.sleep_hours, 5.5);
  assert.equal(parsed.summary.deep_minutes, 90);
  assert.equal(parsed.snapshot.steps, 3100);

  const bad = await api('POST', '/v1/health/morning-report', { text: '这里没有任何有效健康数据' });
  assert.equal(bad.status, 400);
});

test('E12 语音转写未配置诚实返回 503，演示重置清空历史与角色', async () => {
  const asr = await api('POST', '/v1/voice/transcribe', { audio_base64: 'AAAA' });
  assert.equal(asr.status, 503);
  assert.equal(asr.json.error, 'ASR_NOT_CONFIGURED');

  const reset = await api('POST', '/v1/demo/reset');
  assert.equal(reset.status, 200);
  const hist = await api('GET', '/v1/health/history');
  assert.equal(hist.json.days.length, 0);
});

function toMin(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function assertNoOverlaps(items) {
  const active = items.filter((it) => it.status !== 'skipped').sort((a, b) => toMin(a.start) - toMin(b.start));
  for (let i = 1; i < active.length; i += 1) {
    assert.ok(
      toMin(active[i].start) >= toMin(active[i - 1].end),
      `Schedule overlap: ${active[i - 1].title} (${active[i - 1].start}-${active[i - 1].end}) overlaps ${active[i].title} (${active[i].start}-${active[i].end})`,
    );
  }
}

test('E13 实时日程编排器 GET /v1/planner 返回无冲突时间轴并感知缺觉状态', async () => {
  await api('POST', '/v1/demo/reset');
  await api('POST', '/v1/health/snapshot', { sleep_hours: 5.0, steps: 4000, source: 'manual', replace: true });
  const res = await api('GET', '/v1/planner');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.json.plan.items) && res.json.plan.items.length >= 3);
  assertNoOverlaps(res.json.plan.items);
  const fit = res.json.plan.items.find((it) => it.category === 'fitness');
  assert.ok(fit && (fit.title.includes('低冲击') || fit.title.includes('拉伸')));
});

test('E14 自然语言统筹：截止时间 + 2小时任务 + 约束（不午睡、23点睡）自动排期无冲突', async () => {
  await api('POST', '/v1/demo/reset');
  const res = await api('POST', '/v1/planner/orchestrate', {
    utterance: '下午3点前写完2小时报告，中午不能午睡，晚上11点睡',
  });
  assert.equal(res.status, 200);
  const { plan } = res.json;
  assert.ok(plan.constraints.some((c) => c.includes('午睡')));
  assert.ok(plan.constraints.some((c) => c.includes('23:00')));
  const report = plan.items.find((it) => it.title.includes('报告'));
  assert.ok(report, 'Report block should be scheduled');
  assert.ok(toMin(report.end) <= 15 * 60, `Report should finish before 15:00, got ${report.end}`);
  assert.equal(toMin(report.end) - toMin(report.start), 120);
  assertNoOverlaps(plan.items);
});

test('E15 临时插单冲突自动化解：硬性会议插入已占时段时自动错峰并保持零重叠', async () => {
  const first = await api('POST', '/v1/planner/orchestrate', { utterance: '14:00安排45分钟深度方案编写' });
  assert.equal(first.status, 200);
  const second = await api('POST', '/v1/planner/orchestrate', { utterance: '14:00加个30分钟临时评审会' });
  assert.equal(second.status, 200);
  const { plan } = second.json;
  assert.ok(plan.conflicts_resolved >= 1, 'Expected at least 1 resolved conflict');
  assertNoOverlaps(plan.items);
});

test('E16 日程执行闭环：开始专注 → 顺延 15 分钟自动级联 → 标记完成', async () => {
  const init = await api('GET', '/v1/planner');
  const firstId = init.json.plan.items[0].id;
  const origStart = toMin(init.json.plan.items[0].start);

  const started = await api('POST', '/v1/planner/item', { id: firstId, action: 'start' });
  assert.equal(started.status, 200);
  assert.equal(started.json.plan.active_id, firstId);

  const snoozed = await api('POST', '/v1/planner/item', { id: firstId, action: 'snooze', minutes: 15 });
  assert.equal(snoozed.status, 200);
  const moved = snoozed.json.plan.items.find((it) => it.id === firstId);
  assert.ok(toMin(moved.start) >= origStart + 15);
  assertNoOverlaps(snoozed.json.plan.items);

  const done = await api('POST', '/v1/planner/item', { id: firstId, action: 'done' });
  assert.equal(done.status, 200);
  assert.equal(done.json.plan.items.find((it) => it.id === firstId).status, 'done');
  assert.equal(done.json.plan.active_id, null);
});
