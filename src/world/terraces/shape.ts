import * as THREE from "three";
import { CAVE, LAKE, LAKES, PADDIES, PIER, ROPE_BRIDGE, STEPS, SUMMIT, TERRACE_ISLAND, TIERS, type LakeSpec } from "../../data/terraces";
import { insideRim } from "../Island";

/** Hình dạng ruộng: từ một điểm trên mặt bằng ra tầng, độ cao, có nước hay không. Không có hình ảnh. */

const { edges, rise, lip, dyke, foot, slope, riser } = TIERS, TOP = edges.length - 1;
const { clamp, lerp } = THREE.MathUtils;
export const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Mép ngoài của một tầng theo hướng, lượn nhẹ như bờ ruộng thật. a tính bằng radian. */
export function edgeAt(tier: number, a: number) {
  if (tier === 0) return edges[0];
  const soft = tier === TOP ? 0.35 : 1;
  return edges[tier] + soft * (0.8 * Math.sin(3 * a + tier * 1.7) + 0.45 * Math.sin(8 * a + tier * 2.3));
}
/** Chân bờ dốc phía trong của một tầng. */
const innerFoot = (tier: number, a: number) => (tier === TOP ? -1000 : edgeAt(tier + 1, a) + riser);

/** Điểm trên mặt bằng từ hướng (độ) và khoảng cách tới đỉnh. */
export const spot = (angle: number, out: number) => ({ x: SUMMIT.x + Math.sin(rad(angle)) * out, z: SUMMIT.z - Math.cos(rad(angle)) * out });
/** Góc quay để nhìn từ đỉnh ra ngoài, theo quy ước chung (0 nhìn về +z). */
export const outward = (angle: number) => Math.PI - rad(angle);

export const tierOf = (out: number, a: number) => { for (let tier = TOP; tier > 0; tier -= 1) if (out < edgeAt(tier, a)) return tier; return 0; };
/** Độ cao mặt bùn của một tầng. */
export const tierY = (tier: number) => tier * rise;

/** Lòng hồ sâu bao nhiêu tại một điểm: 0 ở bờ, 1 ở đáy. */
function bowl(lake: LakeSpec, out: number, a: number) {
  const across = ((a - rad(lake.angle)) * lake.out) / lake.wide, along = (out - lake.out) / lake.deep, far = Math.sqrt(across * across + along * along);
  return far >= 1 ? 0 : Math.min(1, ((1 - far) * Math.min(lake.wide, lake.deep)) / LAKE.shore);
}

const paddies = PADDIES.map(paddy => ({ ...paddy, from: rad(paddy.from), to: rad(paddy.to) }));
const tiers = edges.map((_, tier) => ({ paddies: paddies.filter(paddy => paddy.tier === tier), lakes: LAKES.filter(lake => lake.tier === tier) }));

/** Mọi thứ cần biết về một điểm. wet: 1 là giữa ruộng nước, 0 là trên bờ. */
export interface GroundInfo { y: number; tier: number; wet: number; lake: number; bank: number }
const info: GroundInfo = { y: 0, tier: 0, wet: 0, lake: 0, bank: 0 };

function floor(tier: number, out: number, a: number, x: number, z: number) {
  info.wet = info.lake = 0;
  for (const lake of tiers[tier].lakes) info.lake = Math.max(info.lake, bowl(lake, out, a));
  for (const { from, to } of tiers[tier].paddies) {
    if (a < from || a > to) continue;
    const inside = Math.min(out - innerFoot(tier, a) - foot, edgeAt(tier, a) - dyke - out, (a - from) * out, (to - a) * out);
    if (inside > 0) info.wet = clamp(Math.min(inside, insideRim(TERRACE_ISLAND, x, z) - 1.6) / slope, 0, 1);
  }
  // Bãi dưới cùng thoải xuống ở mép đảo, để đầu cầu dây nằm bằng mặt đất.
  const dip = tier === 0 ? 0.45 * (1 - THREE.MathUtils.smoothstep(insideRim(TERRACE_ISLAND, x, z), 0, 3.4)) : 0;
  return tierY(tier) + lip * (1 - info.wet) - (lip + LAKE.depth) * info.lake - dip;
}

/** Trả về cùng một đối tượng mỗi lần: đọc xong rồi mới hỏi điểm khác. */
export function groundInfo(x: number, z: number): GroundInfo {
  const dx = x - SUMMIT.x, dz = SUMMIT.z - z, out = Math.sqrt(dx * dx + dz * dz), a = Math.atan2(dx, dz), tier = tierOf(out, a);
  info.tier = tier;
  const start = innerFoot(tier, a);
  info.bank = 0;
  if (out >= start) { info.y = floor(tier, out, a, x, z); return info; }
  // Bờ dốc: từ mép tầng trên xuống chân.
  const low = floor(tier, start, a, x, z);
  info.bank = 1;
  info.wet = 0;
  info.y = lerp(tierY(tier + 1) + lip, low, (out - start + riser) / riser);
  return info;
}
export const terraceGround = (x: number, z: number) => groundInfo(x, z).y;

/** Điểm này nằm trong lòng hồ nào, -1 là không hồ nào. */
export function lakeAt(x: number, z: number) {
  const dx = x - SUMMIT.x, dz = SUMMIT.z - z, out = Math.sqrt(dx * dx + dz * dz);
  if (out > 80) return -1;
  const a = Math.atan2(dx, dz);
  return LAKES.findIndex(lake => bowl(lake, out, a) > 0);
}

/** Chân tường trong hang dưới bờ dốc Hồ Cạn, và mặt bệ đá giữa Hồ Bè. */
export const caveFoot = (() => { const out = edgeAt(3, rad(CAVE.angle)) + riser; return { ...spot(CAVE.angle, out), y: tierY(LAKES[0].tier) - LAKE.depth, out }; })();
export const pierTop = tierY(LAKES[1].tier) + LAKE.high + PIER.above;

/** Khoảng cách từ đỉnh tới mép đảo theo hướng a. */
export function rimOut(a: number) {
  const sin = Math.sin(a), cos = Math.cos(a);
  let low = 0, high = 130;
  for (let i = 0; i < 24; i += 1) {
    const middle = (low + high) / 2;
    if (insideRim(TERRACE_ISLAND, SUMMIT.x + sin * middle, SUMMIT.z - cos * middle) > 0) low = middle; else high = middle;
  }
  return low;
}

/** Bậc đá: đầu trên nằm ở mép tầng, đi xuống theo hướng ra ngoài. */
export const steps = STEPS.angles.map((angle, i) => {
  const tier = i + 1, top = edgeAt(tier, rad(angle));
  return { tier, angle, top, ...spot(angle, top), y: tierY(tier) + lip, foot: spot(angle, top + STEPS.run) };
});

/** Đường đất: đi trên bờ ngoài từng tầng, rồi băng vào chân bậc đá kế tiếp. */
export const roads: { x: number; z: number }[][] = [];
{
  const landing = { x: ROPE_BRIDGE.x, z: SUMMIT.z - rimOut(0) + 0.5 }, first = steps[0];
  roads.push([landing, spot(first.angle * 0.35, 95), first.foot]);
  for (let i = 0; i < steps.length - 1; i += 1) {
    const from = steps[i], to = steps[i + 1], line = [spot(from.angle, from.top)], parts = Math.ceil(Math.abs(to.angle - from.angle) / 3);
    for (let j = 0; j <= parts; j += 1) { const angle = lerp(from.angle, to.angle, j / parts); line.push(spot(angle, edgeAt(from.tier, rad(angle)) - dyke / 2)); }
    line.push(to.foot);
    roads.push(line);
  }
}
const pieces = roads.flatMap(line => line.slice(1).map((to, i) => { const from = line[i], dx = to.x - from.x, dz = to.z - from.z; return { ax: from.x, az: from.z, dx, dz, long: dx * dx + dz * dz }; }));
/** Nửa bề ngang đường đất. */
const ROAD = 0.85;
/** Khoảng cách tới mép đường, âm là đang trên đường. Chạy cho từng điểm ảnh nên không dùng Math.hypot. */
export function roadDistance(x: number, z: number) {
  let least = 400;
  for (const { ax, az, dx, dz, long } of pieces) {
    const px = x - ax, pz = z - az, along = (px * dx + pz * dz) / long, t = along < 0 ? 0 : along > 1 ? 1 : along, ox = px - dx * t, oz = pz - dz * t, away = ox * ox + oz * oz;
    if (away < least) least = away;
  }
  return Math.sqrt(least) - ROAD;
}
