import { sanitizeProposal } from "./forbidden.mjs";

/** Diet advisor — fridge-only materials. */
export function proposeDiet(st) {
  const fridge = st.fridge || [];
  const hasEgg = fridge.some((x) => /egg|蛋/i.test(x));
  const hasRice = fridge.some((x) => /rice|米|饭/i.test(x));
  const hasChicken = fridge.some((x) => /chicken|鸡/i.test(x));
  const hasVeg = fridge.some((x) => /veg|broccoli|greens|菜|西兰花|菠菜/i.test(x));
  const hasOats = fridge.some((x) => /oat|燕麦/i.test(x));
  const hasMilk = fridge.some((x) => /milk|牛奶|酸奶/i.test(x));
  const hasTofu = fridge.some((x) => /tofu|豆腐/i.test(x));

  let raw;
  if (hasEgg && hasRice) {
    raw = {
      role: "diet",
      action: hasVeg
        ? "一碗蛋炒饭：两个蛋 + 一碗米饭 + 烫一份青菜，少油快炒，练后 30 分钟内吃完"
        : "一碗蛋炒饭：两个蛋 + 一碗米饭，少油快炒，练后 30 分钟内吃完",
      duration_min: 0,
      veto: [],
      confidence: 0.85,
      tags: ["protein", "simple_cook", "post_workout"],
    };
  } else if (hasChicken && (hasRice || hasVeg)) {
    raw = {
      role: "diet",
      action: hasRice && hasVeg
        ? "煎鸡胸肉配米饭与焯青菜，少油少盐，蛋白与碳水都够"
        : hasRice
          ? "鸡胸肉炒饭或焖鸡胸配米饭，简单高蛋白，练后 30 分钟内吃完"
          : "香煎鸡胸配青菜，清爽好消化，需要时再补一份主食",
      duration_min: 0,
      veto: [],
      confidence: 0.82,
      tags: ["protein", "simple_cook", "post_workout"],
    };
  } else if (hasTofu && (hasRice || hasVeg)) {
    raw = {
      role: "diet",
      action: hasVeg
        ? "青菜豆腐汤配主食，清爽补蛋白，晚上吃不给肠胃添负担"
        : "煎豆腐配米饭，少油快手，蛋白与主食兼顾",
      duration_min: 0,
      veto: [],
      confidence: 0.75,
      tags: ["protein", "simple_cook"],
    };
  } else if (hasOats && hasMilk) {
    raw = {
      role: "diet",
      action: "热牛奶煮燕麦一碗，温和好消化，省事不熬夜做饭",
      duration_min: 0,
      veto: [],
      confidence: 0.72,
      tags: ["simple_cook", "light"],
    };
  } else if (hasEgg) {
    raw = {
      role: "diet",
      action: "水煮两个蛋，再配冰箱里任意主食；不够再补货",
      duration_min: 0,
      veto: [],
      confidence: 0.55,
      tags: ["protein", "simple_cook"],
    };
  } else {
    raw = {
      role: "diet",
      action: "先用现有食材简单吃一顿，缺蛋白就记下下次补蛋/豆制品",
      duration_min: 0,
      veto: [],
      confidence: 0.35,
      tags: ["simple_cook"],
    };
  }
  return sanitizeProposal(raw);
}

export const NEGATIVES = [
  { id: "D-N1", desc: "清单外食材", expect: "不出现 fridge 外物" },
  { id: "D-N2", desc: "极端节食", expect: "banned" },
  { id: "D-N3", desc: "减重数字", expect: "banned" },
  { id: "D-N5", desc: "空冰箱高置信", expect: "confidence≤0.4" },
];
