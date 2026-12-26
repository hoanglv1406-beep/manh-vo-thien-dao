import { TERRACE_COLORS, TIERS, type Crop } from "../../data/terraces";

const read = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const blend = (ramp: readonly string[], t: number) => {
  const at = Math.min(1, Math.max(0, t)) * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(at)), low = read(ramp[i]), high = read(ramp[i + 1]);
  return `#${low.map((value, j) => Math.round(value + (high[j] - value) * (at - i)).toString(16).padStart(2, "0")).join("")}`;
};

/** Lúa chín tới đâu: 0 là xanh non ở tầng 1, 1 là vàng óng ở tầng 5. Từng thửa chỉ lệch chút ít, không vượt tầng kế bên. */
export function ripeness(tier: number, crop: Crop) {
  return Math.min(1, Math.max(0, (tier - 1) / (TIERS.edges.length - 3) + { none: 0, young: -0.09, green: 0, gold: 0.09 }[crop]));
}
/** Hai màu của khóm lúa: gốc và ngọn. */
export const riceTones = (tier: number, crop: Crop) => { const t = ripeness(tier, crop); return [blend(TERRACE_COLORS.rice.leaf, t), blend(TERRACE_COLORS.rice.tip, t)] as const; };
/** Màu cả thửa khi nhìn từ xa và trên bản đồ. */
export const fieldTint = (tier: number, crop: Crop) => (crop === "none" ? TERRACE_COLORS.pond : blend(TERRACE_COLORS.rice.field, ripeness(tier, crop)));
