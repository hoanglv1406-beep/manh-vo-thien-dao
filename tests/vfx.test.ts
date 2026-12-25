import * as THREE from "three";
import { expect, test } from "vitest";
import { CombatVfx } from "../src/combat/CombatVfx";
import type { CombatEvent } from "../src/combat/Combat";
import { REACTIONS } from "../src/data/combat";
import { arena } from "./combatHelpers";

test("hiệu ứng của mọi phản ứng chạy được từ đầu tới cuối", () => {
  const { combat } = arena(), vfx = new CombatVfx(combat, () => 0), at = new THREE.Vector3(0, 0, 10), feet = new THREE.Vector3(0, 0, 15);
  expect(REACTIONS).toHaveLength(6);
  for (const spec of REACTIONS) {
    vfx.handle({ type: "reaction", spec, at } as unknown as CombatEvent, feet);
    for (let i = 0; i < 90; i += 1) vfx.update(1 / 60, 0, feet);
  }
});
