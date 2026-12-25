import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "../core/random";
import { COLORS } from "../data/world";
import { paint } from "./Batch";
import type { Slices } from "../core/slices";
import type { Fader } from "./Fade";
import { addHull, outlineMaterial } from "./Outline";
import { placeAll, type Place } from "./Place";
import { evenLeaves, fadeable, toon } from "./toon";

type Vec = [x: number, y: number, z: number];
interface Puff { at: Vec; r: number; flat?: number; tone?: number }
interface TreeShape {
  /** Thân và cành: các điểm giữa thân kèm bán kính. */
  limbs: { points: Vec[]; radii: number[] }[];
  puffs: Puff[];
  leaves: readonly string[];
  /** Hoa rải trên mặt tán. */
  blossom?: string;
  /** Quả cầu ước lượng cả tán, để mờ dần. */
  crown: { y: number; r: number };
}

const { smoothstep, lerp } = THREE.MathUtils;

/** Ống thon dần đi qua các điểm. */
export function tube(points: Vec[], radii: number[], sides: number, color: string, flare = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point))), steps = (points.length - 1) * 3;
  const vertex: number[] = [], index: number[] = [], tangent = new THREE.Vector3(), side = new THREE.Vector3(), front = new THREE.Vector3(), at = new THREE.Vector3();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps, place = t * (radii.length - 1), low = Math.min(radii.length - 2, Math.floor(place));
    curve.getPoint(t, at);
    curve.getTangent(t, tangent);
    side.crossVectors(tangent, front.set(0.13, 0.02, 1)).normalize();
    front.crossVectors(side, tangent);
    for (let j = 0; j < sides; j += 1) {
      const angle = (j / sides) * Math.PI * 2;
      // Bạnh gốc: vài múi rễ phình ra ở chân.
      const root = flare * Math.max(0, 1 - at.y / 0.9) ** 2 * (0.6 + 0.6 * Math.cos(angle * 3 + 0.5));
      const r = lerp(radii[low], radii[low + 1], place - low) + root;
      vertex.push(at.x + (side.x * Math.cos(angle) + front.x * Math.sin(angle)) * r, at.y + (side.y * Math.cos(angle) + front.y * Math.sin(angle)) * r, at.z + (side.z * Math.cos(angle) + front.z * Math.sin(angle)) * r);
      if (i === steps) continue;
      const a = i * sides + j, b = i * sides + ((j + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(vertex, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return paint(shape, color);
}

/** Một cụm lá: khối tròn lồi lõm, đỉnh sáng đáy sẫm. */
function puffGeometry({ at: [x, y, z], r, flat = 0.82, tone = 0 }: Puff, leaves: readonly string[], seed: number, blossom?: string) {
  const ball = paint(new THREE.IcosahedronGeometry(1, 1), "#ffffff"), points = ball.getAttribute("position"), normals = ball.getAttribute("normal"), colors = ball.getAttribute("color");
  const n = new THREE.Vector3(), low = new THREE.Color(leaves[2]), mid = new THREE.Color(leaves[0]), high = new THREE.Color(blossom ?? leaves[1]), color = new THREE.Color();
  for (let i = 0; i < points.count; i += 1) {
    n.fromBufferAttribute(points, i).normalize();
    const bump = 1 + 0.1 * Math.sin(n.x * 5.1 + seed) * Math.sin(n.y * 4.3 + seed * 2) + 0.07 * Math.sin(n.z * 7.7 + seed * 3 + n.y * 3);
    points.setXYZ(i, x + n.x * r * bump, y + n.y * r * flat * bump, z + n.z * r * bump);
    normals.setXYZ(i, n.x, n.y, n.z);
    color.copy(low).lerp(mid, smoothstep(n.y, -0.75, 0.05)).lerp(high, smoothstep(n.y, blossom ? 0.42 : 0.15, 0.9) * 0.85).multiplyScalar(1 + tone);
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  return ball;
}

/** Lá rời chìa ra quanh cụm, làm viền tán răng cưa như lá thật thay vì tròn vo. */
function leafFringe({ at: [x, y, z], r, flat = 0.82 }: Puff, leaves: readonly string[], blossom: string | undefined, random: () => number) {
  const points: number[] = [], normals: number[] = [], colors: number[] = [], d = new THREE.Vector3(), t = new THREE.Vector3(), tip = new THREE.Vector3(), wide = new THREE.Vector3(), color = new THREE.Color();
  const count = Math.round((blossom ? 52 : 34) * r);
  for (let i = 0; i < count; i += 1) {
    const h = 1 - ((i + 0.5) / count) * 1.75, angle = i * 2.39996 + random();
    d.set(Math.cos(angle) * Math.sqrt(1 - h * h), h, Math.sin(angle) * Math.sqrt(1 - h * h));
    t.set(-d.z, 0, d.x).normalize();
    const long = 0.2 + random() * 0.16, bloom = blossom && h > 0.05 && random() < 0.8;
    const bx = x + d.x * r * 0.96, by = y + d.y * r * flat * 0.96, bz = z + d.z * r * 0.96;
    tip.copy(d).multiplyScalar(0.75).addScaledVector(t, random() - 0.5).setY(d.y * 0.6 - 0.35).normalize().multiplyScalar(long);
    wide.crossVectors(tip, d).normalize().multiplyScalar(long * 0.34);
    const mx = bx + tip.x * 0.45 + d.x * 0.05, my = by + tip.y * 0.45 + d.y * 0.05, mz = bz + tip.z * 0.45 + d.z * 0.05;
    points.push(bx, by, bz, mx + wide.x, my + wide.y, mz + wide.z, bx + tip.x, by + tip.y, bz + tip.z, bx, by, bz, bx + tip.x, by + tip.y, bz + tip.z, mx - wide.x, my - wide.y, mz - wide.z);
    color.set(bloom ? blossom : leaves[h > 0.35 ? 1 : h > -0.2 ? 0 : 2]).multiplyScalar(0.94 + random() * 0.16);
    for (let k = 0; k < 6; k += 1) { normals.push(d.x, d.y, d.z); colors.push(color.r, color.g, color.b); }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  shape.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return shape;
}

const ring = (count: number, out: number, y: number, r: number, turn: number, extra: Partial<Puff> = {}): Puff[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + turn, wave = Math.sin(i * 2.7 + turn * 5);
    return { at: [Math.cos(angle) * out * (1 + wave * 0.12), y + wave * 0.22, Math.sin(angle) * out * (1 + wave * 0.12)] as Vec, r: r * (1 + 0.13 * Math.cos(i * 1.9 + turn)), tone: wave * 0.06, ...extra };
  });

/** Ba dáng cây tán lá. Dừa là hai model CC0, tre dựng riêng trong Vegetation.ts. Cao tính bằng mét, gốc ở y = 0. */
const SHAPES: Record<"round" | "tiered" | "flame", TreeShape> = {
  // Tán tròn sum suê
  round: {
    limbs: [
      { points: [[0, 0, 0], [0.06, 1.3, 0.03], [-0.04, 2.7, 0], [0.05, 4.4, 0.05]], radii: [0.34, 0.27, 0.23, 0.12] },
      { points: [[-0.02, 2.4, 0], [0.7, 3.2, 0.3], [1.3, 4.1, 0.5]], radii: [0.17, 0.12, 0.06] },
      { points: [[-0.02, 2.6, 0], [-0.7, 3.3, 0.35], [-1.2, 4.2, 0.6]], radii: [0.16, 0.11, 0.06] },
      { points: [[-0.02, 2.5, 0], [0.05, 3.3, -0.7], [0.1, 4.1, -1.3]], radii: [0.16, 0.11, 0.06] },
    ],
    puffs: [...ring(6, 1.5, 4.25, 1.02, 0.4), ...ring(4, 0.95, 5.25, 0.98, 1.1), { at: [0.05, 6.05, 0], r: 0.95 }, { at: [0, 4.7, 0], r: 1.25 }],
    leaves: COLORS.leaves, crown: { y: 4.95, r: 2.3 },
  },
  // Cây tầng, từng lớp tán dẹt
  tiered: {
    limbs: [
      { points: [[0, 0, 0], [-0.05, 2, 0.04], [0.06, 4.2, 0], [0, 7, 0]], radii: [0.3, 0.22, 0.16, 0.05] },
      ...[0.3, 2.4, 4.5].map(angle => ({ points: [[0, 3, 0], [Math.cos(angle) * 0.8, 3.25, Math.sin(angle) * 0.8], [Math.cos(angle) * 1.6, 3.6, Math.sin(angle) * 1.6]] as Vec[], radii: [0.12, 0.08, 0.04] })),
    ],
    puffs: [...ring(6, 1.45, 3.7, 0.86, 0.3, { flat: 0.5 }), { at: [0, 3.85, 0], r: 1, flat: 0.5 }, ...ring(5, 1, 5.1, 0.78, 1, { flat: 0.52 }), ...ring(3, 0.5, 6.35, 0.66, 0.2, { flat: 0.58 }), { at: [0, 7.15, 0], r: 0.52, flat: 0.8 }],
    leaves: COLORS.tieredLeaves, crown: { y: 5, r: 2.2 },
  },
  // Phượng: tán xòe như dù, hoa đỏ phủ mặt trên
  flame: {
    limbs: [
      { points: [[0, 0, 0], [0.1, 1.1, 0], [0, 2.3, 0.06]], radii: [0.33, 0.26, 0.22] },
      ...[0.5, 2.1, 3.7, 5.2].map((angle, i) => ({ points: [[0, 2.1, 0.05], [Math.cos(angle) * 0.75, 3.1, Math.sin(angle) * 0.75], [Math.cos(angle) * 1.75, 4.15 + (i % 2) * 0.2, Math.sin(angle) * 1.75]] as Vec[], radii: [0.17, 0.12, 0.06] })),
    ],
    puffs: [...ring(8, 2.05, 4.4, 0.88, 0.2, { flat: 0.55 }), ...ring(5, 1.05, 4.95, 0.95, 0.9, { flat: 0.55 }), { at: [0, 5.2, 0], r: 0.95, flat: 0.55 }],
    leaves: COLORS.flameLeaves, blossom: COLORS.blossom, crown: { y: 4.65, r: 2.6 },
  },
};
export type TreeName = keyof typeof SHAPES;

function* treeMesh(name: TreeName, places: readonly Place[], fader: Fader): Slices<THREE.InstancedMesh[]> {
  const { limbs, puffs, leaves, blossom, crown } = SHAPES[name], random = seeded(name.length * 31);
  const wood = limbs.map(({ points, radii }, i) => tube(points, radii, i ? 5 : 9, i ? COLORS.bark : COLORS.barkDark, i ? 0 : 0.42));
  const solid = mergeGeometries([...wood, ...puffs.map((puff, i) => puffGeometry(puff, leaves, i * 1.7, blossom))]);
  yield;
  const full = mergeGeometries([solid, ...puffs.map(puff => leafFringe(puff, leaves, blossom, random))]);
  yield;
  const mesh = new THREE.InstancedMesh(full, fadeable(evenLeaves(toon({ vertexColors: true, side: THREE.DoubleSide })), { each: true }), places.length);
  const line = new THREE.InstancedMesh(addHull(solid), outlineMaterial({ each: true }), places.length), tint = new THREE.Color();
  for (const copy of [mesh, line]) {
    placeAll(copy, places);
    places.forEach((_, i) => copy.setColorAt(i, tint.setHSL(0.17 + (i % 4) * 0.02, 0.25, 0.9 + (i % 3) * 0.035)));
  }
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = `cây ${name}`;
  fader.add(places.map(({ x, y, z, scale, stretch = 1 }) => new THREE.Sphere(new THREE.Vector3(x, y + crown.y * scale * stretch, z), crown.r * scale)), 0.5, mesh, line);
  return [mesh, line];
}

/** Chia đều các chỗ trồng cho ba dáng cây, mỗi cây một cỡ và độ cao riêng. */
export function* treeMeshes(places: readonly Place[], fader: Fader): Slices<THREE.InstancedMesh[]> {
  const names = Object.keys(SHAPES) as TreeName[], varied = places.map((place, i) => ({ ...place, stretch: 0.92 + ((i * 7) % 5) * 0.055 }));
  const meshes: THREE.InstancedMesh[] = [];
  for (const [kind, name] of names.entries()) meshes.push(...yield* treeMesh(name, varied.filter((_, i) => i % names.length === kind), fader));
  return meshes;
}
