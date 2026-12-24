import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "../core/random";
import { COLORS, KITE_ISLAND, VEGETATION as PLAN, VILLAGE_ISLAND, type IslandSpec } from "../data/world";
import { paint } from "./Batch";
import type { CollisionWorld } from "./Collision";
import { groundHeight, insideRim } from "./Island";
import { sway, toon } from "./toon";

export interface Place { x: number; y: number; z: number; turn: number; scale: number }
export interface TreePlan { oaks: Place[]; palms: Place[]; bamboo: Place[] }

/** Chỗ trống: khoảng cách tới đường, nhà, vách... đều lớn hơn margin. */
export type OpenGround = (x: number, z: number, margin: number) => boolean;

interface TreeKind { count: number; gap: number; trunk: number; foot: number; sink: number }

/** Điểm đất thấp nhất quanh gốc, để cây trên dốc không hở chân ở phía thấp. */
function lowestAround(spec: IslandSpec, x: number, z: number, radius: number) {
  let low = groundHeight(spec, x, z);
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    low = Math.min(low, groundHeight(spec, x + Math.cos(angle) * radius, z + Math.sin(angle) * radius));
  }
  return low;
}

/** Chọn chỗ trồng cây và dựng khối va chạm cho thân. Chưa cần model nên test dùng được. */
export function planTrees(open: OpenGround, world: CollisionWorld): TreePlan {
  const random = seeded(PLAN.seed), taken: { x: number; z: number; gap: number }[] = [];
  const plant = ({ count, gap, trunk, foot, sink }: TreeKind, margin: number, tall: number, allowed: (spec: IslandSpec, x: number, z: number) => boolean) => {
    const places: Place[] = [];
    for (let tries = 0; places.length < count && tries < count * 200; tries += 1) {
      const spec = random() < 0.14 ? KITE_ISLAND : VILLAGE_ISLAND;
      const angle = random() * Math.PI * 2, far = Math.sqrt(random()) * spec.radius;
      const x = spec.x + Math.cos(angle) * far, z = spec.z + Math.sin(angle) * far;
      if (insideRim(spec, x, z) < 1.6 || !allowed(spec, x, z) || !open(x, z, margin)) continue;
      if (taken.some(other => Math.hypot(other.x - x, other.z - z) < Math.max(gap, other.gap))) continue;
      taken.push({ x, z, gap });
      places.push({ x, y: lowestAround(spec, x, z, foot) - sink, z, turn: random() * Math.PI * 2, scale: 0.82 + random() * 0.38 });
      world.add(new THREE.CylinderGeometry(trunk, trunk, tall, 8).translate(x, groundHeight(spec, x, z) + tall / 2 - 0.38, z), { camera: false });
    }
    return places;
  };
  const nearRim = (limit: number) => (spec: IslandSpec, x: number, z: number) => insideRim(spec, x, z) < limit;
  return {
    bamboo: plant(PLAN.bamboo, 1.6, 4, nearRim(13)),
    oaks: plant(PLAN.oaks, 2.6, 4, () => true),
    palms: plant(PLAN.palms, 2, 5, nearRim(9)),
  };
}

const up = new THREE.Vector3(0, 1, 0);

export function placeAll(mesh: THREE.InstancedMesh, places: readonly Place[]) {
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3();
  places.forEach((place, index) => {
    mesh.setMatrixAt(index, matrix.compose(at.set(place.x, place.y, place.z), turn.setFromAxisAngle(up, place.turn), size.setScalar(place.scale)));
  });
  mesh.computeBoundingSphere();
}

/** Bụi tre: vài thân nghiêng ra ngoài, có đốt và chùm lá. */
export function bambooMesh(places: readonly Place[]) {
  const random = seeded(9), parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + random() * 0.6, foot = 0.12 + random() * 0.38, lean = 0.04 + random() * 0.13, tall = 4.6 + random() * 2.8, joints = 6;
    const at = (share: number) => new THREE.Vector3(
      Math.cos(angle) * (foot + lean * tall * share * share * 2), tall * share, Math.sin(angle) * (foot + lean * tall * share * share * 2));
    for (let j = 0; j < joints; j += 1) {
      const from = at(j / joints), to = at((j + 1) / joints), along = to.clone().sub(from);
      const stem = new THREE.CylinderGeometry(0.05, 0.062, along.length(), 5, 1, true)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize()))
        .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      parts.push(paint(stem, j % 2 ? COLORS.bamboo : "#a3c85a"));
      if (j < 2) continue;
      for (let leaf = 0; leaf < 5; leaf += 1) {
        const side = random() * Math.PI * 2, long = 0.6 + random() * 0.5;
        const blade = new THREE.PlaneGeometry(0.17, long).translate(0, -long / 2, 0);
        // Bóp hai góc dưới thành mũi lá.
        const tip = blade.getAttribute("position");
        for (const corner of [2, 3]) tip.setX(corner, 0);
        blade.rotateX(-1.0 - random() * 0.7).rotateY(side).translate(to.x, to.y, to.z);
        parts.push(paint(blade, leaf % 2 ? COLORS.bambooLeaf : COLORS.bamboo));
      }
    }
  }
  const mesh = new THREE.InstancedMesh(mergeGeometries(parts), sway(toon({ vertexColors: true, side: THREE.DoubleSide }), 0.018), places.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = "tre";
  placeAll(mesh, places);
  return mesh;
}

export interface GrassField { count: number; pick: (random: () => number) => { x: number; z: number }; height: (x: number, z: number) => number; open: (x: number, z: number) => boolean }

/** Cỏ và hoa: mỗi khóm vài lá, lay theo gió trong shader. */
export function grassMeshes(fields: GrassField[]) {
  const random = seeded(41), spots: { x: number; y: number; z: number }[] = [];
  for (const field of fields) {
    for (let made = 0, tries = 0; made < field.count && tries < field.count * 6; tries += 1) {
      const { x, z } = field.pick(random);
      if (!field.open(x, z)) continue;
      spots.push({ x, y: field.height(x, z) - 0.03, z });
      made += 1;
    }
  }
  const points: number[] = [], normals: number[] = [], colors: number[] = [], low = new THREE.Color(COLORS.grass[2]), tip = new THREE.Color(COLORS.grassTip), h = PLAN.grass.height;
  for (let blade = 0; blade < 5; blade += 1) {
    const angle = (blade / 5) * Math.PI * 2 + 0.4, x = Math.cos(angle) * 0.09, z = Math.sin(angle) * 0.09, tall = h * (0.7 + 0.3 * ((blade * 3) % 5) / 4);
    const wx = -Math.sin(angle) * 0.035, wz = Math.cos(angle) * 0.035;
    points.push(x - wx, 0, z - wz, x + wx, 0, z + wz, x * 2.1, tall, z * 2.1);
    // Pháp tuyến hướng lên, để cỏ bắt sáng giống mặt đất và không có nửa tối nửa sáng.
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    for (const color of [low, low, tip]) colors.push(color.r, color.g, color.b);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  tuft.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  tuft.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const grass = new THREE.InstancedMesh(tuft, sway(toon({ vertexColors: true, side: THREE.DoubleSide }), 0.16), spots.length);
  const place = (spot: { x: number; y: number; z: number }): Place => ({ ...spot, turn: random() * Math.PI * 2, scale: 0.7 + random() * 0.7 });
  placeAll(grass, spots.map(place));
  grass.receiveShadow = true;
  grass.name = "cỏ";

  const head = mergeGeometries([
    paint(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 3).translate(0, 0.18, 0), "#6aa344"),
    paint(new THREE.IcosahedronGeometry(0.075, 0).scale(1, 0.6, 1).translate(0, 0.38, 0), "#ffffff"),
  ]);
  const chosen = spots.filter((_, index) => index % Math.floor(spots.length / PLAN.flowers) === 0).slice(0, PLAN.flowers);
  const flowers = new THREE.InstancedMesh(head, sway(toon({ vertexColors: true }), 0.16), chosen.length);
  const color = new THREE.Color();
  placeAll(flowers, chosen.map(spot => place({ ...spot, x: spot.x + 0.1 })));
  chosen.forEach((_, index) => flowers.setColorAt(index, color.set(COLORS.flowers[index % COLORS.flowers.length])));
  flowers.name = "hoa";
  return [grass, flowers];
}
