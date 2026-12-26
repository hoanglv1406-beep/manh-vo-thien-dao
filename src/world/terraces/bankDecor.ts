import * as THREE from "three";
import { seeded } from "../../core/random";
import type { Slices } from "../../core/slices";
import { BANK_DECOR, CAVE, FALLS, STEPS, SUMMIT, TIERS } from "../../data/terraces";
import { COLORS } from "../../data/world";
import { drawNearPieces, type MergedPiece } from "../Place";
import { evenLeaves, fadeable, patch, toon, viewInfo } from "../toon";
import { edgeAt, rad, rimOut, terraceGround, tierY } from "./shape";
import { terraceBytes } from "./terrain";

const { lip, riser } = TIERS, { near, chunk } = BANK_DECOR;
const LEAVES = ["#5f9a3c", "#78b548", "#8cc653"], STRAND = "#6b5a34", ROOTS = ["#a07a52", "#876344"];
const color = new THREE.Color();

/** Một đoạn vách: hướng dọc bờ, hướng ra ngoài, và điểm trên mặt vách ở độ sâu share (0 là mép trên, 1 là chân). */
class Stretch {
  readonly points: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  constructor(readonly tier: number) {}

  /** Điểm trên vách tại hướng a, nhô ra khỏi mặt vách off mét. */
  at(a: number, share: number, off = 0, up = 0) {
    const edge = edgeAt(this.tier, a), x = SUMMIT.x + Math.sin(a) * (edge + riser + 0.02), z = SUMMIT.z - Math.cos(a) * (edge + riser + 0.02), top = tierY(this.tier) + lip, out = edge + riser * share + off;
    return new THREE.Vector3(SUMMIT.x + Math.sin(a) * out, top + (terraceGround(x, z) - top) * share + up, SUMMIT.z - Math.cos(a) * out);
  }

  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, normal: THREE.Vector3, tones: readonly [number, number, number][]) {
    for (const p of [a, b, c]) { this.points.push(p.x, p.y, p.z); this.normals.push(normal.x, normal.y, normal.z); }
    for (const tone of tones.length === 1 ? [tones[0], tones[0], tones[0]] : tones) this.colors.push(...tone);
  }
}
const tone = (hex: string, bright = 1): [number, number, number] => { color.set(hex); return [color.r * bright, color.g * bright, color.b * bright]; };
const dim = (rgb: readonly number[], by: number): [number, number, number] => [rgb[0] * by, rgb[1] * by, rgb[2] * by];
const outOf = (a: number) => new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
const SKYWARD = new THREE.Vector3(0, 1, 0), ball = new THREE.IcosahedronGeometry(1, 0).getAttribute("position");

/** Hòn đá cắm vào vách. Mặt nào chìm hẳn trong đất thì bỏ. */
function stone(into: Stretch, at: THREE.Vector3, size: number, a: number, random: () => number, hex: string, whole = false) {
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(random() * 6, random() * 6, 0)), stretch = new THREE.Vector3(1.15 + random() * 0.4, 0.75 + random() * 0.2, 0.95), out = outOf(a), base = tone(hex, 0.92 + random() * 0.14);
  const corner = Array.from({ length: ball.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(ball, i).applyMatrix4(turn).multiply(stretch).multiplyScalar(size));
  for (let i = 0; i < corner.length; i += 3) {
    const [p, q, r] = corner.slice(i, i + 3), middle = p.clone().add(q).add(r).divideScalar(3);
    if (whole ? middle.y < -size * 0.3 : middle.dot(out) < -size * 0.12) continue;
    into.face(p.clone().add(at), q.clone().add(at), r.clone().add(at), q.clone().sub(p).cross(r.clone().sub(p)).normalize(), [base]);
  }
}

/** Bụi cỏ mọc ở mép, lá vươn ra rồi rủ xuống. */
function tuft(into: Stretch, a: number, random: () => number) {
  const root = into.at(a, 0, -0.06, -0.02), out = outOf(a), along = new THREE.Vector3(-out.z, 0, out.x), [r, g, b] = terraceBytes(root.x, root.z), long = 0.75 + random() * 0.7;
  color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  const base = color.toArray(), low = dim(base, 0.8), tip = dim(base, 1.22);
  for (let blade = 0; blade < 6; blade += 1) {
    const aside = (random() - 0.5) * 0.44, lean = aside * 0.7 + (random() - 0.5) * 0.16, reach = (0.13 + random() * 0.15) * long, wide = 0.045 + random() * 0.02;
    const foot = root.clone().addScaledVector(along, aside), bend = foot.clone().addScaledVector(out, reach).addScaledVector(along, lean * 0.35).setY(root.y + 0.05 + random() * 0.1), end = bend.clone().addScaledVector(out, reach * 0.55).addScaledVector(along, lean * 0.3).setY(root.y - (0.2 + random() * 0.34) * long);
    const f1 = foot.clone().addScaledVector(along, wide), f2 = foot.clone().addScaledVector(along, -wide), b1 = bend.clone().addScaledVector(along, wide * 0.8), b2 = bend.clone().addScaledVector(along, -wide * 0.8);
    into.face(f1, f2, b1, SKYWARD, [low, low, base as [number, number, number]]);
    into.face(f2, b2, b1, SKYWARD, [low, base as [number, number, number], base as [number, number, number]]);
    into.face(b1, b2, end, SKYWARD, [base as [number, number, number], base as [number, number, number], tip]);
  }
}

/** Dây leo: một sợi bò dọc vách, lá mọc so le. */
function vine(into: Stretch, a: number, random: () => number) {
  const edge = edgeAt(into.tier, a), out = outOf(a), along = new THREE.Vector3(-out.z, 0, out.x), long = 0.45 + random() * 0.42, parts = 5, sway = random() * 6, strand = tone(STRAND);
  const line = Array.from({ length: parts + 1 }, (_, i) => into.at(a + (Math.sin(sway + i * 1.1) * 0.13) / edge, (long * i) / parts, i ? 0.07 : 0.01, i ? 0 : -0.05));
  for (let i = 0; i < parts; i += 1) {
    const side = along.clone().multiplyScalar(0.018), [p, q] = [line[i], line[i + 1]];
    into.face(p.clone().sub(side), q.clone().sub(side), q.clone().add(side), out, [strand]);
    into.face(p.clone().sub(side), q.clone().add(side), p.clone().add(side), out, [strand]);
  }
  for (let i = 0; i < 11; i += 1) {
    const t = ((i + 0.6) / 11) * parts, from = Math.min(parts - 1, Math.floor(t)), stem = line[from].clone().lerp(line[from + 1], t - from), side = i % 2 ? 1 : -1, size = 0.085 + random() * 0.06, shade = tone(LEAVES[Math.floor(random() * 3)], 0.86 + random() * 0.22);
    const mid = stem.clone().addScaledVector(along, side * size * 0.95).addScaledVector(out, 0.05), end = stem.clone().addScaledVector(along, side * size * 1.7).addScaledVector(out, 0.03).setY(stem.y - size * 1.1);
    into.face(stem, mid.clone().setY(stem.y + size * 0.55), end, SKYWARD, [shade]);
    into.face(stem, mid.clone().setY(stem.y - size * 0.95), end, SKYWARD, [dim(shade, 0.84)]);
  }
}

/** Rễ cây thò ra khỏi đất: vài nhánh gồ, to ở gốc nhọn ở đầu. */
function roots(into: Stretch, a: number, random: () => number) {
  const edge = edgeAt(into.tier, a), out = outOf(a), along = new THREE.Vector3(-out.z, 0, out.x), count = 3 + Math.floor(random() * 2);
  for (let i = 0; i < count; i += 1) {
    const spread = (i / (count - 1) - 0.5) * 2, long = 0.4 + random() * 0.38, parts = 4, wide = 0.075 + random() * 0.04, sway = random() * 6, hex = tone(ROOTS[i % 2], 0.92 + random() * 0.16);
    const line = Array.from({ length: parts + 1 }, (_, j) => { const t = j / parts; return { at: into.at(a + (spread * (0.12 + t * 0.62) + Math.sin(sway + j * 1.7) * 0.06) / edge, 0.04 + long * t, t === 1 ? -0.02 : 0.015), wide: wide * (1 - t * 0.85) }; });
    for (let j = 0; j < parts; j += 1) {
      const [p, q] = [line[j], line[j + 1]], ridge = (at: typeof p) => at.at.clone().addScaledVector(out, at.wide * 1.25), rim = (at: typeof p, side: number) => at.at.clone().addScaledVector(along, at.wide * side);
      for (const side of [-1, 1]) {
        const normal = out.clone().addScaledVector(along, side * 0.8).normalize(), shade = [side < 0 ? hex : dim(hex, 0.82)];
        into.face(rim(p, side), ridge(p), rim(q, side), normal, shade);
        into.face(ridge(p), ridge(q), rim(q, side), normal, shade);
      }
    }
  }
}

/** Chỗ trên vách phải để trống: bậc đá, cửa hang. Thác thì để trống lòng, hai bên có đá kè. */
const busy = (tier: number, a: number, room: number) => {
  const edge = edgeAt(tier, a), away = (angle: number) => Math.abs(a - rad(angle)) * edge;
  return away(STEPS.angles[tier - 1]) < STEPS.width / 2 + 0.75 + room || (tier === 3 && away(CAVE.angle) < CAVE.width / 2 + 0.7 + room) || FALLS.some(fall => fall.tier === tier && away(fall.angle) < fall.wide / 2 + 0.2 + room);
};

/** Từng đoạn vách, gần như đoạn nào cũng có vài món. Tách riêng để test đếm được. */
export function* bankStretches(): Slices<{ stretch: Stretch; a: number }[]> {
  const random = seeded(518), list: { stretch: Stretch; a: number }[] = [];
  for (let tier = 1; tier < TIERS.edges.length; tier += 1) {
    const wide = BANK_DECOR.wide[tier], count = Math.round((rad(wide * 2) * TIERS.edges[tier]) / chunk);
    for (let i = 0; i < count; i += 1) {
      if (i % 3 === 2) yield;
      const middle = rad(-wide) + (rad(wide * 2) * (i + 0.5)) / count, half = rad(wide) / count, stretch = new Stretch(tier);
      if (edgeAt(tier, middle) + riser + 1 > rimOut(middle)) continue;
      const pick = (room: number) => { const a = middle + (random() * 2 - 1) * half; return busy(tier, a, room) ? null : a; };
      // Cỏ rủ dày mỏng tùy đoạn, nên mép bờ chỗ rậm chỗ thưa
      const lush = 2 + Math.floor(random() * 5);
      for (let j = 0; j < lush; j += 1) { const a = pick(0.1); if (a !== null) tuft(stretch, a, random); }
      for (let j = Math.floor(random() * 3.4); j > 0; j -= 1) {
        const a = pick(0.3), size = 0.13 + random() ** 2 * 0.27;
        if (a !== null) stone(stretch, stretch.at(a, 0.22 + random() * 0.74, size * 0.1), size, a, random, COLORS.rock[j % 4]);
      }
      const what = random(), a = pick(0.5);
      if (a !== null && what < 0.34) for (let j = 0; j < 3; j += 1) vine(stretch, a + ((j - 1) * 0.34) / edgeAt(tier, a), random);
      else if (a !== null && what < 0.56) roots(stretch, a, random);
      if (stretch.points.length) list.push({ stretch, a: middle });
    }
  }
  // Đá kè hai bên miệng thác và quanh vũng nước dưới chân
  for (const { tier, angle, wide } of FALLS) {
    const a = rad(angle), edge = edgeAt(tier, a), stretch = new Stretch(tier);
    for (const side of [-1, 1]) {
      const b = (away: number) => a + (side * (wide / 2 + away)) / edge;
      stone(stretch, stretch.at(b(0.12), 0, 0.02, 0.02), 0.3 + random() * 0.08, b(0.12), random, COLORS.rock[1], true);
      stone(stretch, stretch.at(b(0.22), 0.42, 0.05), 0.3 + random() * 0.1, b(0.22), random, COLORS.rock[0]);
      stone(stretch, stretch.at(b(0.34), 1, 0.12, 0.05), 0.34 + random() * 0.1, b(0.34), random, COLORS.rock[3], true);
      stone(stretch, stretch.at(b(0.62), 1, 0.62 + random() * 0.2, 0), 0.2 + random() * 0.08, b(0.62), random, COLORS.rock[2], true);
    }
    list.push({ stretch, a });
  }
  return list;
}

/** Đá, rễ, dây leo, cỏ rủ trên các bờ dốc: một mesh, chỉ gửi những đoạn ở gần và quay mặt về phía camera. Chỉ để nhìn. */
export function* bankDecor() {
  const list = yield* bankStretches(), points: number[] = [], normals: number[] = [], colors: number[] = [];
  const pieces = list.map(({ stretch, a }): MergedPiece => {
    for (const value of stretch.points) points.push(value);
    for (const value of stretch.normals) normals.push(value);
    for (const value of stretch.colors) colors.push(value);
    return { at: stretch.at(a, 0.5), count: stretch.points.length / 3, reach: near, facing: outOf(a) };
  });
  yield;
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const reach = { value: near }, material = patch(fadeable(evenLeaves(toon({ vertexColors: true, side: THREE.DoubleSide }))), "đồ trên vách", shader => {
    shader.uniforms.decorReach = reach;
    // Tan bằng lưới chấm trước khi tới tầm vẽ, nên không thấy món nào đột ngột hiện ra
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float decorReach;")
      .replace("#include <map_fragment>", "#include <map_fragment>\nif (smoothstep(decorReach - 4.0, decorReach - 11.0, length(vFadeAt)) <= fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;");
  });
  const mesh = new THREE.Mesh(shape, material), sift = drawNearPieces(mesh, pieces);
  mesh.name = "đá và dây leo trên vách";
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return {
    mesh,
    update(eye: THREE.Vector3) {
      // Mức Thấp chỉ giữ những món ngay cạnh
      const share = viewInfo.scenery.value ? 1 : 0.6;
      reach.value = near * share;
      sift(eye, share);
    },
  };
}
