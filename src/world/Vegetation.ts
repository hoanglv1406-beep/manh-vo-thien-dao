import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "../core/random";
import { COLORS, KITE_ISLAND, VEGETATION as PLAN, VILLAGE_ISLAND, type IslandSpec } from "../data/world";
import { paint } from "./Batch";
import type { Slices } from "../core/slices";
import type { Solids } from "./Collision";
import { groundHeight, insideRim } from "./Island";
import { addHull, outlineMaterial } from "./Outline";
import { placeAll, type Place } from "./Place";
import { fadeable, sway, toon } from "./toon";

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
export function* planTrees(open: OpenGround, world: Solids): Slices<TreePlan> {
  const random = seeded(PLAN.seed), taken: { x: number; z: number; gap: number }[] = [];
  const plant = function* ({ count, gap, trunk, foot, sink }: TreeKind, margin: number, tall: number, allowed: (spec: IslandSpec, x: number, z: number) => boolean): Slices<Place[]> {
    const places: Place[] = [];
    for (let tries = 0; places.length < count && tries < count * 200; tries += 1) {
      if (tries % 300 === 299) yield;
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
    bamboo: yield* plant(PLAN.bamboo, 1.6, 4, nearRim(13)),
    oaks: yield* plant(PLAN.oaks, 2.6, 4, () => true),
    palms: yield* plant(PLAN.palms, 2, 5, nearRim(9)),
  };
}

const up = new THREE.Vector3(0, 1, 0);

/** Bụi tre: vài thân nghiêng ra ngoài, có đốt và chùm lá. */
export function bambooMeshes(places: readonly Place[]) {
  const random = seeded(9), parts: THREE.BufferGeometry[] = [], stems: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + random() * 0.6, foot = 0.12 + random() * 0.38, lean = 0.04 + random() * 0.13, tall = 4.6 + random() * 2.8, joints = 6;
    const at = (share: number) => new THREE.Vector3(
      Math.cos(angle) * (foot + lean * tall * share * share * 2), tall * share, Math.sin(angle) * (foot + lean * tall * share * share * 2));
    for (let j = 0; j < joints; j += 1) {
      const from = at(j / joints), to = at((j + 1) / joints), along = to.clone().sub(from);
      const stem = new THREE.CylinderGeometry(0.05, 0.062, along.length(), 5, 1, true)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize()))
        .translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      stems.push(paint(stem, j % 2 ? COLORS.bamboo : "#a3c85a"));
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
  const culms = mergeGeometries(stems), mesh = new THREE.InstancedMesh(mergeGeometries([culms, ...parts]), fadeable(sway(toon({ vertexColors: true, side: THREE.DoubleSide }), 0.018)), places.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = "tre";
  const line = new THREE.InstancedMesh(addHull(culms), sway(outlineMaterial(), 0.018), places.length);
  for (const copy of [mesh, line]) placeAll(copy, places);
  return [mesh, line];
}
