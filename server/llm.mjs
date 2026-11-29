/**
 * DeepSeek (OpenAI-compatible) chat helper.
 * Returns null when no key / timeout / HTTP error — caller must fall back to rules.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readSSE } from "./stream.mjs";
import { assertFacts } from "../skills/rules/assert_facts.mjs";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const RUNTIME_CFG_PATH = path.join(DIR, "llm.config.json");

/** Load KEY=VAL from server/.env into process.env (does not override existing). */
export function loadEnv(file = path.join(DIR, ".env")) {
  try {
    const raw = fs.readFileSync(file, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const s = line.trim();
      if (!s || s.startsWith("#")) continue;
      const i = s.indexOf("=");
      if (i < 1) continue;
      const k = s.slice(0, i).trim();
      let v = s.slice(i + 1).trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {
    /* no .env is fine */
  }
}

loadEnv();

function readRuntimeConfig() {
  try {
    const raw = fs.readFileSync(RUNTIME_CFG_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function maskKey(key) {
  if (!key || key.length < 8) return "";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export function getLlmConfig() {
  const saved = readRuntimeConfig();
  const savedKey = typeof saved?.api_key === "string" ? saved.api_key.trim() : "";
  const envKey = (process.env.DEEPSEEK_API_KEY || process.env.LLM_API_KEY || "").trim();
  const key = savedKey || envKey;
  const baseUrl = (
    (typeof saved?.base_url === "string" && saved.base_url.trim()) ||
    process.env.DEEPSEEK_BASE_URL ||
    process.env.LLM_BASE_URL ||
    "https://api.deepseek.com"
  ).replace(/\/$/, "");
  const model = (
    (typeof saved?.model === "string" && saved.model.trim()) ||
    process.env.DEEPSEEK_MODEL ||
    process.env.LLM_MODEL ||
    "deepseek-flash"
  ).trim();
  const source = savedKey ? "ui" : envKey ? "env" : "none";
  return { apiKey: key, baseUrl, model, source };
}

export function saveLlmConfig({ api_key, base_url, model, clear } = {}) {
  if (clear) {
    try { fs.unlinkSync(RUNTIME_CFG_PATH); } catch {}
    return llmStatus();
  }
  const prev = readRuntimeConfig() || {};
  const nextKey = typeof api_key === "string" && api_key.trim() ? api_key.trim() : (prev.api_key || "");
  const nextBase = typeof base_url === "string" && base_url.trim() ? base_url.trim().replace(/\/$/, "") : (prev.base_url || "");
  const nextModel = typeof model === "string" && model.trim() ? model.trim() : (prev.model || "");
  const payload = {
    api_key: nextKey,
    base_url: nextBase,
    model: nextModel,
    updated_at: new Date().toISOString(),
  };
  fs.writeFileSync(RUNTIME_CFG_PATH, JSON.stringify(payload, null, 2));
  return llmStatus();
}

export function llmStatus() {
  const cfg = getLlmConfig();
  return {
    configured: Boolean(cfg.apiKey && cfg.apiKey.length >= 8),
    model: cfg.model,
    base_url: cfg.baseUrl,
    key_hint: maskKey(cfg.apiKey),
    source: cfg.source,
  };
}

export async function testLlmConnection(override = {}) {
  const current = getLlmConfig();
  const apiKey = (typeof override.api_key === "string" && override.api_key.trim()) || current.apiKey;
  const baseUrl = ((typeof override.base_url === "string" && override.base_url.trim()) || current.baseUrl).replace(/\/$/, "");
  const model = (typeof override.model === "string" && override.model.trim()) || current.model;
  if (!apiKey || apiKey.length < 8) {
    return { ok: false, message: "请先输入有效的 API Key。" };
  }
  const started = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 12000);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: "Reply with OK only." }],
        max_tokens: 12,
        temperature: 0,
      }),
      signal: ac.signal,
    });
    const latency_ms = Date.now() - started;
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 180);
      return { ok: false, latency_ms, model, message: `接口返回 HTTP ${res.status}：${detail || "请检查 API Key、Base URL 或模型名"}` };
    }
    const data = await res.json().catch(() => ({}));
    const reply = data?.choices?.[0]?.message?.content || "OK";
    return { ok: true, latency_ms, model, message: `连接成功（${latency_ms}ms · ${model}）`, preview: String(reply).slice(0, 40) };
  } catch (e) {
    return { ok: false, model, message: `连接失败：${e?.name === "AbortError" ? "请求超时（12s）" : (e?.message || "网络异常")}` };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {{ system?: string, user: string, json?: boolean, timeoutMs?: number, requireFinal?: boolean, signal?: AbortSignal, onDelta?: (text: string) => void }} opts
 * @returns {Promise<string|object|null>} null on missing key / failure
 */
export async function chat({ system, user, json = false, timeoutMs = 12000, requireFinal = false, signal, onDelta } = {}) {
  const cfg = getLlmConfig();
  const key = cfg.apiKey;
  if (!key || key.length < 8) return null;

  const base = cfg.baseUrl;
  const model = cfg.model;

  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: String(user || "") });

  const body = {
    model,
    messages,
    temperature: 0.4,
    max_tokens: Number(process.env.DEEPSEEK_MAX_TOKENS || 1024),
  };
  if (process.env.DEEPSEEK_REASONING_EFFORT) body.reasoning_effort = process.env.DEEPSEEK_REASONING_EFFORT;
  if (onDelta) body.stream = true;
  if (json) body.response_format = { type: "json_object" };

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([ac.signal, signal]) : ac.signal,
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      console.error(`[llm] HTTP ${res.status}: ${t.slice(0, 200)}`);
      return null;
    }
    let msg;
    if (onDelta) {
      if (!res.body) return null;
      let content = '', stopped = false;
      for await (const event of readSSE(res.body)) {
        if (event === '[DONE]') break;
        const chunk = JSON.parse(event);
        if (chunk.error) throw new Error('上游流式调用失败');
        const choice = chunk.choices?.[0];
        if (choice?.finish_reason) {
          if (choice.finish_reason !== 'stop') return null;
          stopped = true;
        }
        if (typeof choice?.delta?.content === 'string') {
          content += choice.delta.content;
          if (content.length > 50000) throw new Error('模型输出过长');
          onDelta(content);
        }
      }
      if (!stopped) return null;
      msg = { content };
    } else {
      const data = await res.json();
      msg = data?.choices?.[0]?.message || {};
    }
    // deepseek-flash may fill reasoning_content first; final answer is content when present
    let text = typeof msg.content === "string" ? msg.content.trim() : "";
    if (!text && !requireFinal && typeof msg.reasoning_content === "string") {
      // last resort: try to pull a JSON object or last non-empty line from reasoning
      const rc = msg.reasoning_content;
      const jm = rc.match(/\{[\s\S]*?\}/g);
      if (jm && jm.length) text = jm[jm.length - 1].trim();
      else {
        const lines = rc.split(/\n/).map((s) => s.trim()).filter(Boolean);
        text = lines.at(-1) || "";
      }
    }
    if (!text) return null;
    if (json) {
      try {
        return JSON.parse(text);
      } catch {
        const m = text.match(/\{[\s\S]*\}/);
        if (m) {
          try {
            return JSON.parse(m[0]);
          } catch {
            return null;
          }
        }
        return null;
      }
    }
    return text.trim();
  } catch (e) {
    console.error(`[llm] fail: ${e.name || ""} ${e.message || e}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Polish a meeting short line. Falls back to draft on any failure.
 * @returns {Promise<{short:string, full?:string, source:"llm"|"rule"}>}
 */
export async function polishSay({ role, phase, draftShort, draftFull, state = {} }) {
  const fallback = {
    short: draftShort,
    full: draftFull,
    source: "rule",
  };
  const st = {
    sleep_hours: state.sleep_hours,
    free_minutes: state.free_minutes,
    fridge: state.fridge,
  };
  const raw = await chat({
    system:
      "你是随身助手秘书团。只输出一行 JSON（不要 markdown）：" +
      '{"short":"主张｜依据","full":"完整一句"}。' +
      "short 必含全角｜，≤18 汉字；口语克制；不诊断、不承诺减重。" +
      "phase=want 原主张；revised 必须以「改成」开头；say 定稿。" +
      "只改措辞，保留分钟/睡眠/食材等事实数字。",
    user: JSON.stringify({
      role,
      phase: phase || "say",
      draft_short: draftShort,
      draft_full: draftFull || "",
      state: st,
    }),
    json: false,
    timeoutMs: 10000,
  });
  if (!raw || typeof raw !== "string") return fallback;
  let out = null;
  try {
    out = JSON.parse(raw);
  } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) {
      try { out = JSON.parse(m[0]); } catch { out = null; }
    }
  }
  if (!out || typeof out !== "object") return fallback;
  let short = String(out.short || "").trim();
  // allow half-width | and normalize
  short = short.replace(/\|/, "｜");
  if (!short || short.length > 28 || !short.includes("｜")) return fallback;
  let full = String(out.full || draftFull || "").trim() || draftFull;
  if (phase === "revised" && !short.startsWith("改成")) short = `改成${short}`;
  // Crea red line: numbers/facts must survive polish
  if (!assertFacts(draftShort, short)) return fallback;
  if (draftFull && full && !assertFacts(draftFull, full)) {
    full = draftFull;
  }
  return { short, full, source: "llm" };
}

/**
 * One boss line; fallback to rule string.
 */
export async function polishBoss({ kind, draft, context = {} }) {
  const out = await chat({
    system:
      "你是「头头」，用户唯一对话入口。只输出一句中文，不要引号、不要解释。" +
      "ack：说明拉了谁开会；line：以「我帮你定了：」开头 + 结论；ask：一句追问。" +
      "克制口语，≤28 字。",
    user: JSON.stringify({ kind, draft, context }),
    timeoutMs: 6000,
  });
  if (!out || typeof out !== "string") return { line: draft, source: "rule" };
  let line = out.replace(/^["「]|["」]$/g, "").trim();
  if (!line || line.length > 48) return { line: draft, source: "rule" };
  if (kind === "line" && !/我帮你定了/.test(line)) {
    line = draft.startsWith("我帮你定了") ? draft : `我帮你定了：${line}`;
  }
  if (kind === "ack" && !/拉/.test(line) && draft) {
    // keep model line if it still reads as recruiting; else fall back
    if (!/开会|来开|拉上|叫上/.test(line)) return { line: draft, source: "rule" };
  }
  if (draft && !assertFacts(draft, line)) return { line: draft, source: "rule" };
  return { line, source: "llm" };
}
