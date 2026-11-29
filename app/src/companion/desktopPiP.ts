/**
 * OS-level Always-on-Top Desktop Floating Window via Document Picture-in-Picture API.
 * Works natively in Chrome / Edge (macOS & Windows) so J.A.R.V.I.S. stays floating above
 * all desktop windows with live focus countdown and 1-click task actions.
 */
import { Platform } from 'react-native';
import type { PlanItem } from './plannerClient';

export type DesktopHudState = {
  focusRunning: boolean;
  secondsLeft: number;
  currentItem: PlanItem | null;
  nextItem: PlanItem | null;
  summary: string;
};

export type DesktopHudCallbacks = {
  onToggleFocus: () => void;
  onCompleteCurrent: () => void;
  onSnoozeCurrent: () => void;
  onClosed?: () => void;
};

type DocumentPiP = {
  requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
  window?: Window | null;
};

let pipWindow: Window | null = null;
let activeCallbacks: DesktopHudCallbacks | null = null;

function getPiP(): DocumentPiP | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { documentPictureInPicture?: DocumentPiP };
  return w.documentPictureInPicture ?? null;
}

export function isDesktopPiPSupported(): boolean {
  return Boolean(getPiP()?.requestWindow);
}

export function isDesktopPiPOpen(): boolean {
  return Boolean(pipWindow && !pipWindow.closed);
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderIntoPiP(win: Window, state: DesktopHudState) {
  const doc = win.document;
  const titleEl = doc.getElementById('j-title');
  const timeEl = doc.getElementById('j-time');
  const timerEl = doc.getElementById('j-timer');
  const nextEl = doc.getElementById('j-next');
  const toggleBtn = doc.getElementById('j-toggle');
  const orbEl = doc.getElementById('j-orb');

  if (titleEl) titleEl.textContent = state.currentItem ? state.currentItem.title : '今日安排已全部完成';
  if (timeEl) timeEl.textContent = state.currentItem ? `${state.currentItem.start} – ${state.currentItem.end}` : '随时吩咐新安排';
  if (timerEl) timerEl.textContent = fmtClock(state.secondsLeft);
  if (nextEl) {
    nextEl.textContent = state.nextItem
      ? `下一项 ${state.nextItem.start} · ${state.nextItem.title}`
      : '后续暂无待办，保持节奏';
  }
  if (toggleBtn) toggleBtn.textContent = state.focusRunning ? '暂停专注' : '开始专注';
  if (orbEl) orbEl.className = state.focusRunning ? 'orb active' : 'orb';
}

export async function openDesktopFloatingHud(state: DesktopHudState, callbacks: DesktopHudCallbacks): Promise<boolean> {
  const pip = getPiP();
  if (!pip) return false;
  activeCallbacks = callbacks;

  if (pipWindow && !pipWindow.closed) {
    renderIntoPiP(pipWindow, state);
    pipWindow.focus();
    return true;
  }

  try {
    const win = await pip.requestWindow({ width: 332, height: 272 });
    pipWindow = win;
    const doc = win.document;
    doc.title = 'J.A.R.V.I.S. 悬浮伴侣';
    doc.head.innerHTML = `<style>
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif; }
      body { background: #05060A; color: #F5F5F7; padding: 14px; height: 100vh; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; user-select: none; }
      .top { display: flex; align-items: center; justify-content: space-between; }
      .brand { display: flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 700; letter-spacing: 1.6px; color: #A1A1AA; }
      .orb { width: 14px; height: 14px; border-radius: 99px; background: radial-gradient(circle at 35% 30%, #FFFFFF, #A5B4FC 55%, #5856D6); box-shadow: 0 0 12px rgba(125, 122, 255, 0.55); }
      .orb.active { animation: pulse 2s ease-in-out infinite; }
      @keyframes pulse { 0%, 100% { transform: scale(1); opacity: 0.9; } 50% { transform: scale(1.22); opacity: 1; } }
      .badge { font-size: 10.5px; color: #30D158; background: rgba(48,209,88,0.16); padding: 3px 8px; border-radius: 99px; font-weight: 600; }
      .card { background: #1C1C1E; border: 1px solid rgba(255,255,255,0.09); border-radius: 18px; padding: 14px; display: flex; flex-direction: column; gap: 6px; }
      .row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
      .title { font-size: 15px; font-weight: 600; color: #F5F5F7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .time { font-size: 11.5px; color: #A1A1AA; }
      .timer { font-size: 32px; font-weight: 700; letter-spacing: -1px; font-variant-numeric: tabular-nums; color: #FFFFFF; line-height: 1.1; margin-top: 2px; }
      .next { font-size: 11.5px; color: #8E8E93; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .actions { display: flex; gap: 8px; margin-top: 2px; }
      button { flex: 1; border: none; border-radius: 12px; height: 36px; font-size: 12.5px; font-weight: 600; cursor: pointer; transition: opacity 0.15s; }
      button:active { opacity: 0.7; }
      .primary { background: #FFFFFF; color: #000000; }
      .secondary { background: #2C2C2E; color: #F5F5F7; }
      .done { background: rgba(48, 209, 88, 0.20); color: #30D158; }
    </style>`;

    doc.body.innerHTML = `
      <div class="top">
        <div class="brand"><div id="j-orb" class="orb"></div>J.A.R.V.I.S. LIVE</div>
        <div class="badge">实时置顶</div>
      </div>
      <div class="card">
        <div class="row">
          <div id="j-title" class="title">${escapeHtml(state.currentItem?.title || '今日安排已就绪')}</div>
          <div id="j-time" class="time">${escapeHtml(state.currentItem ? `${state.currentItem.start} – ${state.currentItem.end}` : '')}</div>
        </div>
        <div id="j-timer" class="timer">${fmtClock(state.secondsLeft)}</div>
        <div id="j-next" class="next"></div>
      </div>
      <div class="actions">
        <button id="j-toggle" class="primary">开始专注</button>
        <button id="j-done" class="done">完成 ✓</button>
        <button id="j-snooze" class="secondary">+15m</button>
      </div>
    `;

    doc.getElementById('j-toggle')?.addEventListener('click', () => activeCallbacks?.onToggleFocus());
    doc.getElementById('j-done')?.addEventListener('click', () => activeCallbacks?.onCompleteCurrent());
    doc.getElementById('j-snooze')?.addEventListener('click', () => activeCallbacks?.onSnoozeCurrent());
    win.addEventListener('pagehide', () => {
      pipWindow = null;
      activeCallbacks?.onClosed?.();
    });

    renderIntoPiP(win, state);
    return true;
  } catch {
    pipWindow = null;
    return false;
  }
}

export function updateDesktopFloatingHud(state: DesktopHudState) {
  if (!pipWindow || pipWindow.closed) return;
  renderIntoPiP(pipWindow, state);
}

export function closeDesktopFloatingHud() {
  if (pipWindow && !pipWindow.closed) {
    pipWindow.close();
  }
  pipWindow = null;
}
