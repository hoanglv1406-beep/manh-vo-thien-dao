import { PADDIES, SUMMIT, TIERS } from "../../data/terraces";
import { edgeAt, rad, roadDistance, tierOf } from "./shape";

const { dyke, foot, riser } = TIERS;
/** Nửa bề ngang lối mòn trên bờ ngoài, và trên bờ ngang giữa hai thửa. */
const WIDE = 0.46, NARROW = 0.3;
/** Hai thửa cách nhau chưa tới chừng này độ thì giữa chúng là một bờ ngang. */
const GAP = 2.2;

const tiers = TIERS.edges.map((_, tier) => {
  const list = PADDIES.filter(paddy => paddy.tier === tier).sort((a, b) => a.from - b.from);
  return {
    from: list.length ? rad(list[0].from - 1.5) : 1, to: list.length ? rad(list.at(-1)!.to + 1.5) : -1,
    across: list.slice(1).flatMap(({ from }, i) => (from - list[i].to < GAP ? [rad((from + list[i].to) / 2)] : [])),
  };
});

/**
 * Khoảng cách tới mép lối mòn trên bờ ruộng, âm là đang ở trên lối. Chỉ để vẽ đất và chừa cỏ:
 * luật chơi, đá, cây vẫn hỏi `roadDistance`. Chạy cho từng điểm ảnh nên không dùng Math.hypot.
 */
export function trailDistance(x: number, z: number) {
  const dx = x - SUMMIT.x, dz = SUMMIT.z - z, out = Math.sqrt(dx * dx + dz * dz);
  // Quá nửa bức tranh nền là chỗ không có thửa nào: bỏ ngay cho nhanh
  if (out > TIERS.edges[1] + 2 || out < TIERS.edges[6] - 1 || dz < -0.2 * out) return 400;
  const a = Math.atan2(dx, dz), tier = tierOf(out, a), { from, to, across } = tiers[tier];
  if (from > to) return 400;
  const past = a < from ? (from - a) * out : a > to ? (a - to) * out : 0, rim = edgeAt(tier, a), side = out - (rim - dyke / 2);
  let least = Math.sqrt(side * side + past * past) - WIDE;
  const low = edgeAt(tier + 1, a) + riser + foot * 0.4, high = rim - dyke / 2;
  for (const middle of across) {
    const off = (a - middle) * out, beyond = out < low ? low - out : out > high ? out - high : 0;
    least = Math.min(least, Math.sqrt(off * off + beyond * beyond) - NARROW);
  }
  return least;
}

/** Mép đất trần gần nhất: đường chính hoặc lối mòn. */
export const dirtEdge = (x: number, z: number) => Math.min(roadDistance(x, z), trailDistance(x, z));
