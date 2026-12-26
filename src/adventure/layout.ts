import * as THREE from "three";
import { MIST_BRIDGE, MIST_ISLE, WIND_WAY, type ChestSpec } from "../data/adventure";
import { GATE, TEMPLE_ISLE } from "../data/quest";
import { VILLAGE_ISLAND } from "../data/world";
import { groundHeight, insideRim } from "../world/Island";

type Ground = (x: number, z: number) => number;

/** Góc mà chong chóng đón đúng gió: quay mặt về phía gió thổi tới. */
export const INTO_WIND = Math.atan2(-WIND_WAY.x, -WIND_WAY.z);

/** Chỗ đặt rương trong thế giới. Luật, hình ảnh và khối va chạm cùng dùng hàm này. */
export const chestSpots = (chests: readonly ChestSpec[], ground: Ground) => chests.map(spec => ({ spec, at: new THREE.Vector3(spec.x, spec.y ?? ground(spec.x, spec.z), spec.z) }));

/** Hai đầu cầu sương, mặt trên. Hướng đi từ mép làng sang tâm đảo. */
export function mistBridgeEnds() {
  const { start, overlap } = MIST_BRIDGE, way = new THREE.Vector2(MIST_ISLE.x - start.x, MIST_ISLE.z - start.z).normalize();
  let near = 0, far = Math.hypot(MIST_ISLE.x - start.x, MIST_ISLE.z - start.z);
  const at = (distance: number) => [start.x + way.x * distance, start.z + way.y * distance] as const;
  while (insideRim(VILLAGE_ISLAND, ...at(near)) > overlap) near += 0.05;
  while (insideRim(MIST_ISLE, ...at(far)) > overlap) far -= 0.05;
  const [ax, az] = at(near), [bx, bz] = at(far);
  return {
    from: new THREE.Vector3(ax, groundHeight(VILLAGE_ISLAND, ax, az) + 0.03, az),
    to: new THREE.Vector3(bx, groundHeight(MIST_ISLE, bx, bz) + 0.03, bz),
  };
}

/** Khung đặt vật dọc theo cầu: trục z chạy từ from sang to, gốc ở from, y = 0 là mặt cầu. */
export function mistBridgeFrame() { return spanFrame(mistBridgeEnds()); }

export function spanFrame({ from, to }: { from: THREE.Vector3; to: THREE.Vector3 }) {
  const along = to.clone().sub(from), length = along.length();
  along.normalize();
  const side = new THREE.Vector3(0, 1, 0).cross(along).normalize();
  return { frame: new THREE.Matrix4().makeBasis(side, along.clone().cross(side), along).setPosition(from), length };
}

/** Cầu đá từ sau cổng, trên đỉnh vách, sang đảo đền. */
export function stoneBridgeFrame() {
  const { x, y, bridge } = GATE;
  return spanFrame({ from: new THREE.Vector3(x, y + 0.02, bridge.fromZ), to: new THREE.Vector3(x, TEMPLE_ISLE.y + 0.03, bridge.toZ) });
}
