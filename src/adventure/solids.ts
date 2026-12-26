import * as THREE from "three";
import { CHEST, type ChestSpec } from "../data/adventure";
import type { PersonSpec } from "../data/zones";
import { type Batch, THIN } from "../world/Batch";
import { chestSpots } from "./layout";

type Ground = (x: number, z: number) => number;
/** Khối va chạm của rương, gốc ở đáy, và của một người đứng yên. */
const CHEST_BOX = [CHEST.width, CHEST.height + 0.3, CHEST.depth, 0, (CHEST.height + 0.3) / 2, 0] as const, PERSON_BOX = [0.62, 1.7, 0.62, 0, 0.8, 0] as const;

const solid = ([w, h, d, x, y, z]: typeof CHEST_BOX | typeof PERSON_BOX, at: THREE.Vector3, turn = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z).applyMatrix4(new THREE.Matrix4().makeRotationY(turn).setPosition(at));
/** Cùng các khối đó nhưng rời ra, cho thứ bật tắt lúc chơi. */
export const chestSolid = (at: THREE.Vector3, turn: number) => solid(CHEST_BOX, at, turn);
export const personSolid = (at: THREE.Vector3) => solid(PERSON_BOX, at);

/** Khối va chạm của những rương có sẵn từ đầu. Rương hiện ra sau (`after`) thì ZoneRules lo. Gọi trong lúc dựng vùng. */
export function addChestSolids(batch: Batch, chests: readonly ChestSpec[], ground: Ground) {
  for (const { spec, at } of chestSpots(chests, ground)) if (!spec.after) batch.at(at.x, at.y, at.z, spec.turn, () => batch.ghostBox(...CHEST_BOX, THIN));
}

/** Khối va chạm của những người ở yên một chỗ. Người sẽ đi (`leaves`) thì ZoneRules lo. */
export function addFolkSolids(batch: Batch, people: readonly PersonSpec[], ground: Ground, round = false) {
  for (const { x, z, leaves } of people) if (!leaves) batch.at(x, ground(x, z), z, 0, () => {
    if (round) batch.ghost(new THREE.CylinderGeometry(0.33, 0.33, 1.6, 8).translate(0, 0.8, 0), THIN); else batch.ghostBox(...PERSON_BOX, THIN);
  });
}
