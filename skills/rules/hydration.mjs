import { sanitizeProposal } from "./forbidden.mjs";

/**
 * Hydration secretary (recruited role, v0.3).
 * Deterministic hydration guidance based on recorded steps / training / water_ml.
 * Never makes medical or detox claims.
 */
export function proposeHydration(st = {}) {
  const steps = Number(st.steps);
  const water = Number(st.water_ml);
  const done = st.training_done === true;
  const sleepy = Number.isFinite(Number(st.sleep_hours)) && Number(st.sleep_hours) < 6;
  const active = done || (Number.isFinite(steps) && steps >= 6000);

  let raw;
  if (Number.isFinite(water) && water >= 0) {
    const target = active ? 2000 : 1600;
    const left = Math.max(0, target - Math.round(water));
    raw = {
      role: "hydration",
      action:
        left === 0
          ? `今天已记录饮水 ${Math.round(water)} ml，日常参考已够；晚间口渴再少量补水，睡前 1 小时别猛灌`
          : `今天已记 ${Math.round(water)} ml，距离日常参考还差约 ${left} ml；分次喝完，睡前 1 小时减量`,
      duration_min: 0,
      veto: [],
      confidence: 0.8,
      tags: ["hydration"],
    };
  } else if (active) {
    raw = {
      role: "hydration",
      action: sleepy
        ? "今天活动较多且睡眠偏少：下午分次补温水，傍晚后减少咖啡因与大量饮水，别打扰睡眠"
        : "今天活动量不低：运动前后分次补水，不要一次猛灌，睡前 1 小时适当减少饮水",
      duration_min: 0,
      veto: [],
      confidence: 0.72,
      tags: ["hydration", "active"],
    };
  } else {
    raw = {
      role: "hydration",
      action: "手边放一杯水，每小时顺手喝几口；还没记录饮水量，口渴时优先补水，睡前 1 小时减量",
      duration_min: 0,
      veto: [],
      confidence: 0.55,
      tags: ["hydration"],
    };
  }
  return sanitizeProposal(raw);
}
