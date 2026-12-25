import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { instances } from "../../core/models";
import { seeded } from "../../core/random";
import { HIDDEN_ISLE, MIST_ISLE } from "../../data/adventure";
import { TEMPLE, TEMPLE_ISLE } from "../../data/quest";
import { DETAIL, VILLAGE_REGION } from "../../data/regions";
import { COLORS, HOUSE, HOUSES, KITE_ISLAND, VEGETATION, VILLAGE_ISLAND } from "../../data/world";
import { paint } from "../Batch";
import { cliffGeometry } from "../Cliff";
import { islandGeometry } from "../Island";
import { hideFar } from "../Place";
import { signTexts } from "../Signs";
import { paintedMaterial } from "../toon";
import { ground, raiseVillage } from "../Village";
import type { RegionSpec } from "./Regions";

/** palms: hai model dừa CC0 đã nạp sẵn, vì hàm dựng không chờ mạng được. */
export const villageRegion = (palms: readonly THREE.Object3D[]): RegionSpec => ({
  id: "lang", ...VILLAGE_REGION, ground, detail: DETAIL.village,
  *raise() {
    const { group, solids, trees, fader, update } = yield* raiseVillage();
    for (const [kind, palm] of palms.entries()) {
      group.add(instances(palm, trees.palms.filter((_, i) => i % 2 === kind), {
        height: VEGETATION.palms.height * (kind ? 1.1 : 1), colors: { leafsGreen: COLORS.palmLeaf, woodBark: COLORS.bark }, tints: COLORS.palmTints, fader, crown: { y: 0.8, r: 0.24 },
      }));
      yield;
    }
    const texts = signTexts(ground), nearTexts = hideFar(texts);
    group.add(texts);
    return { group, solids, update: (time, dt, eye, lam, shade) => { update(time, dt, eye, lam, shade); nearTexts(eye); } };
  },
  far: farVillage,
});

/** Cây nhìn từ xa: một khối lá và thân bốn cạnh. */
export const farTree = (x: number, y: number, z: number, size: number, leaf: string) => [
  paint(new THREE.IcosahedronGeometry(2.4 * size, 0).scale(1, 0.85, 1).translate(x, y + 4.6 * size, z), leaf),
  paint(new THREE.CylinderGeometry(0.26 * size, 0.4 * size, 3.6 * size, 4, 1, true).translate(x, y + 1.5 * size, z), COLORS.barkDark),
];

/** Bóng dáng quần đảo nhìn từ xa: đảo, vách, mái nhà, vài tán cây. Một mesh, dưới 6.000 tam giác. */
export function farVillage() {
  const parts: THREE.BufferGeometry[] = [], random = seeded(17);
  for (const isle of [VILLAGE_ISLAND, KITE_ISLAND, HIDDEN_ISLE, MIST_ISLE, TEMPLE_ISLE]) {
    const { top, under } = islandGeometry({ ...isle, rings: 3, sides: 24 });
    parts.push(paint(top, COLORS.grass[0]), under);
    for (let i = 0; i < Math.round(isle.radius * 0.8); i += 1) {
      const angle = random() * Math.PI * 2, far = isle.radius * (0.55 + random() * 0.35), x = isle.x + Math.cos(angle) * far, z = isle.z + Math.sin(angle) * far;
      parts.push(...farTree(x, ground(x, z), z, 1, COLORS.leaves[i % 3]));
    }
  }
  parts.push(cliffGeometry());
  const roof = (x: number, z: number, wide: number, deep: number, high: number, color: string, wall: string) => {
    const y = ground(x, z);
    parts.push(paint(new THREE.BoxGeometry(wide * 0.8, high, deep * 0.8).translate(x, y + high / 2, z), wall), paint(new THREE.ConeGeometry(wide * 0.75, 2.6, 4).rotateY(Math.PI / 4).translate(x, y + high + 1.2, z), color));
  };
  for (const house of HOUSES) roof(house.x, house.z, HOUSE.width, HOUSE.depth, HOUSE.floor + HOUSE.wall, COLORS.thatch[house.roof], COLORS.bambooWall);
  roof(TEMPLE.court.x, TEMPLE.court.z - 10, 9, 5, 4, "#b23a2a", COLORS.rock[2]);
  const mesh = new THREE.Mesh(mergeGeometries(parts), paintedMaterial);
  mesh.name = "làng nhìn từ xa";
  return mesh;
}
