import * as THREE from "three";
import { toSun } from "../Shadows";
import { seeded } from "../../core/random";
import { PADDIES, SUMMIT, TERRACE_COLORS, TERRACE_ISLAND, TIERS } from "../../data/terraces";
import { COLORS } from "../../data/world";
import { facets, insideRim } from "../Island";
import { grassBytes } from "../Ground";
import { edgeAt, groundInfo, rad, rimOut, terraceGround } from "./shape";

const { edges, riser, foot, slope, dyke } = TIERS;
export const bytesOf = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const MUD = bytesOf(TERRACE_COLORS.mud), WET = bytesOf(TERRACE_COLORS.wetMud), BED = bytesOf(TERRACE_COLORS.lakeBed), ARENA = bytesOf(TERRACE_COLORS.arena);

/** Hướng của từng cột điểm: dày ở mặt bắc nơi có ruộng, thưa ở lưng núi, và thêm cột đúng chỗ bờ ngang. */
function columns(step: number, exact: boolean) {
  const list: number[] = [];
  for (let at = -180; at < 180;) { list.push(at); const side = Math.abs(at + 0.01); at += step * (side < 62 ? 1 : side < 110 ? 1.7 : 4.2); }
  if (exact) for (const { from, to, tier } of PADDIES) { const wide = (slope / edges[tier]) * (180 / Math.PI); list.push(from, from + wide, to - wide, to); }
  list.sort((a, b) => a - b);
  return list.filter((at, i) => i === 0 || at - list[i - 1] > 0.12).map(rad);
}

/** Các vòng điểm từ đỉnh ra mép, đặt đúng chỗ gãy của mặt ruộng. */
function rings(spacing: number, exact: boolean) {
  const list: ((a: number) => number)[] = [];
  for (let tier = edges.length - 1; tier >= 0; tier -= 1) {
    const start = (a: number) => (tier === edges.length - 1 ? 0 : edgeAt(tier + 1, a) + riser), end = (a: number) => edgeAt(tier, a);
    if (tier < edges.length - 1) list.push(start);
    if (exact) list.push(a => start(a) + foot, a => start(a) + foot + slope);
    const parts = Math.max(1, Math.round((edges[tier] - (edges[tier + 1] ?? 0) - 4.5) / spacing));
    for (let i = 1; i < parts; i += 1) list.push(a => { const low = start(a) + foot + slope, high = end(a) - dyke - slope; return low + ((high - low) * i) / parts; });
    if (exact) list.push(a => end(a) - dyke - slope, a => end(a) - dyke);
    list.push(end);
  }
  return list;
}

/** Xếp những mặt quay lưng lại nắng lên đầu. Tranh bóng chỉ vẽ mặt sau, nên lượt vẽ bóng chỉ cần gửi chừng đó. dark: số đỉnh của phần này. */
function shadedFirst(points: readonly number[], index: readonly number[]) {
  const dark: number[] = [], lit: number[] = [], [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(points, index[i] * 3); b.fromArray(points, index[i + 1] * 3).sub(a); c.fromArray(points, index[i + 2] * 3).sub(a);
    (b.cross(c).dot(toSun) <= 0 ? dark : lit).push(index[i], index[i + 1], index[i + 2]);
  }
  return { dark: dark.length, order: [...dark, ...lit] };
}

/**
 * Mặt ruộng và phần đá bên dưới, dùng chung đúng một vành mép nên khối kín.
 * Mỗi mặt một pháp tuyến, nên mép bờ sắc và bờ dốc không bị lem sáng tối.
 */
export function terraceGeometry(step = 1.1, spacing = 2, exact = true) {
  const angles = columns(step, exact), circles = rings(spacing, exact), sides = angles.length, points: number[] = [], index: number[] = [], size = TERRACE_ISLAND.radius * 2.4;
  const rims = angles.map(rimOut), rim: THREE.Vector3[] = [];
  points.push(SUMMIT.x, terraceGround(SUMMIT.x, SUMMIT.z), SUMMIT.z);
  for (const circle of circles) angles.forEach((a, side) => {
    const out = Math.min(circle(a), rims[side]), x = SUMMIT.x + Math.sin(a) * out, z = SUMMIT.z - Math.cos(a) * out;
    // Đúng mép tầng thì lấy độ cao của tầng trên, nên lùi vào một chút.
    const near = Math.max(0, out - 1e-4);
    points.push(x, terraceGround(SUMMIT.x + Math.sin(a) * near, SUMMIT.z - Math.cos(a) * near), z);
  });
  angles.forEach((_, side) => { const at = 1 + (circles.length - 1) * sides + side; rim.push(new THREE.Vector3(points[at * 3], points[at * 3 + 1], points[at * 3 + 2])); });
  const at = (ring: number, side: number) => (ring === 0 ? 0 : 1 + (ring - 1) * sides + (side % sides));
  const same = (a: number, b: number) => Math.abs(points[a * 3] - points[b * 3]) < 1e-5 && Math.abs(points[a * 3 + 2] - points[b * 3 + 2]) < 1e-5;
  const face = (a: number, b: number, c: number) => { if (!same(a, b) && !same(b, c) && !same(a, c)) index.push(a, b, c); };
  for (let side = 0; side < sides; side += 1) {
    face(0, at(1, side + 1), at(1, side));
    for (let ring = 1; ring < circles.length; ring += 1) {
      const a = at(ring, side), b = at(ring, side + 1), c = at(ring + 1, side), d = at(ring + 1, side + 1);
      face(a, b, c);
      face(b, d, c);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  const { dark, order } = shadedFirst(points, index);
  shape.setIndex(order);
  const top = shape.toNonIndexed(), place = top.getAttribute("position"), uv = new Float32Array(place.count * 2);
  top.computeVertexNormals();
  for (let i = 0; i < place.count; i += 1) { uv[i * 2] = (place.getX(i) - TERRACE_ISLAND.x) / size + 0.5; uv[i * 2 + 1] = (place.getZ(i) - TERRACE_ISLAND.z) / size + 0.5; }
  top.setAttribute("uv", new THREE.BufferAttribute(uv, 2));

  const random = seeded(77), layers = exact ? 7 : 4, loops: THREE.Vector3[][] = [rim], { x: cx, z: cz, depth } = TERRACE_ISLAND;
  // Mép đảo dày hơn ở lưng núi, nên các tầng đá bám theo độ cao của mép rồi mới thu về đáy.
  for (let layer = 1; layer <= layers; layer += 1) {
    const t = layer / layers, last = layer === layers;
    loops.push(rim.map(edge => {
      const shrink = last ? 0 : Math.pow(1 - t, 0.7) * (0.94 + random() * 0.1), drop = last ? 1 : Math.pow(t, 1.1) * (0.9 + random() * 0.18);
      return new THREE.Vector3(cx + (edge.x - cx) * shrink, THREE.MathUtils.lerp(edge.y, -depth, Math.min(1, drop)), cz + (edge.z - cz) * shrink);
    }));
  }
  const under = facets(loops, (_, layer) => { const list = layer === 0 ? COLORS.soil : COLORS.rock; return list[Math.floor(random() * list.length)]; });
  return { top, under, dark };
}

/** Màu mặt đất tại một điểm, sRGB 0-255. */
export function terraceBytes(x: number, z: number, out: number[] = []) {
  const { tier, wet, lake } = groundInfo(x, z), arena = tier === 6 ? THREE.MathUtils.smoothstep(16.5 - Math.sqrt((x - SUMMIT.x) ** 2 + (z - SUMMIT.z) ** 2), 0, 1.4) : 0;
  const soak = THREE.MathUtils.smoothstep(lake, 0.02, 0.2), wave = Math.sin(x * 1.3 + Math.sin(z * 0.9)) * Math.sin(z * 1.1) * 0.5 + 0.5;
  grassBytes(TERRACE_ISLAND, x, z, out);
  for (let i = 0; i < 3; i += 1) {
    out[i] += (MUD[i] - out[i]) * Math.min(1, wet * 3);
    out[i] += (WET[i] + (BED[i] - WET[i]) * wave - out[i]) * soak;
    out[i] += (ARENA[i] * (0.93 + wave * 0.1) - out[i]) * arena;
  }
  return out;
}

/** Bãi cỏ: đất khô, không trên đường, không sát mép. */
export function grassy(x: number, z: number) {
  if (insideRim(TERRACE_ISLAND, x, z) < 0.5) return false;
  const { wet, lake, bank, tier } = groundInfo(x, z);
  return !wet && lake < 0.03 && !bank && (tier < 6 || Math.hypot(x - SUMMIT.x, z - SUMMIT.z) > 16);
}
