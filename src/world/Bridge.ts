import * as THREE from "three";
import { BRIDGE, COLORS, KITE_ISLAND, VILLAGE_ISLAND } from "../data/world";
import type { Batch } from "./Batch";
import { groundHeight, insideRim } from "./Island";

/** Hai đầu cầu, nằm lùi vào trong mép đảo một đoạn overlap. */
export function bridgeEnds() {
  const { z, overlap } = BRIDGE;
  let west = VILLAGE_ISLAND.x + VILLAGE_ISLAND.radius * 1.2, east = KITE_ISLAND.x - KITE_ISLAND.radius * 1.2;
  while (insideRim(VILLAGE_ISLAND, west, z) < overlap) west -= 0.05;
  while (insideRim(KITE_ISLAND, east, z) < overlap) east += 0.05;
  return {
    west: new THREE.Vector3(west, groundHeight(VILLAGE_ISLAND, west, z) + 0.06, z),
    east: new THREE.Vector3(east, groundHeight(KITE_ISLAND, east, z) + 0.06, z),
  };
}

export function addBridge(batch: Batch) {
  const { west, east } = bridgeEnds();
  const length = east.x - west.x, half = BRIDGE.width / 2;
  const at = (share: number, lift = 0, side = 0) => new THREE.Vector3(
    west.x + length * share,
    THREE.MathUtils.lerp(west.y, east.y, share) - BRIDGE.sag * 4 * share * (1 - share) + lift,
    BRIDGE.z + side * half);

  const planks = Math.round(length / BRIDGE.plank);
  for (let i = 0; i < planks; i += 1) {
    const share = (i + 0.5) / planks, here = at(share), ahead = at(share + 0.01);
    const slope = Math.atan2(ahead.y - here.y, ahead.x - here.x);
    batch.box((length / planks) * 0.86, 0.1, BRIDGE.width + (i % 3) * 0.08, here.x, here.y - 0.05, here.z, COLORS.plank[(i * 7) % 3], { rz: slope });
  }

  // Sàn đi được là chuỗi tấm dày, mỗi tấm gối lên tấm sau.
  for (let i = 0; i < BRIDGE.segments; i += 1) {
    const from = at(i / BRIDGE.segments), to = at((i + 1) / BRIDGE.segments);
    const slope = Math.atan2(to.y - from.y, to.x - from.x), long = from.distanceTo(to) + 0.12;
    const x = (from.x + to.x) / 2, y = (from.y + to.y) / 2;
    batch.ghostBox(long, BRIDGE.slab, BRIDGE.width + 0.3, x, y - BRIDGE.slab / 2, BRIDGE.z, { rz: slope });
    for (const side of [-1, 1]) {
      batch.ghostBox(long, BRIDGE.railHeight, 0.16, x, y + BRIDGE.railHeight / 2, BRIDGE.z + side * half, { rz: slope, camera: false });
    }
  }

  const posts = Math.round(length / BRIDGE.postEvery);
  for (const side of [-1, 1]) {
    for (let i = 0; i <= posts; i += 1) {
      const foot = at(i / posts, 0, side), end = i === 0 || i === posts;
      batch.post(end ? 0.13 : 0.06, end ? 2.6 : BRIDGE.railHeight + 0.4, foot.x, foot.y - (end ? 1 : 0.3), foot.z, end ? COLORS.woodDark : COLORS.wood);
      if (i === posts) continue;
      for (const lift of [BRIDGE.railHeight, BRIDGE.railHeight * 0.5]) {
        // Dây võng nhẹ giữa hai cọc.
        const next = at((i + 1) / posts, lift, side), here = at(i / posts, lift, side);
        const middle = here.clone().lerp(next, 0.5);
        middle.y -= 0.09;
        batch.beam(here, middle, 0.028, COLORS.rope, 4);
        batch.beam(middle, next, 0.028, COLORS.rope, 4);
      }
    }
    // Dầm uốn theo độ võng của cầu, nếu thẳng thì sẽ đâm lên qua mặt ván.
    for (let i = 0; i < BRIDGE.segments; i += 1) {
      batch.beam(at(i / BRIDGE.segments, -0.2, side * 0.8), at((i + 1) / BRIDGE.segments, -0.2, side * 0.8), 0.07, COLORS.woodDark);
    }
  }
}
