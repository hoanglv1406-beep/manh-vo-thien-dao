import * as THREE from "three";
import { seeded } from "../core/random";
import { CLIFF, COLORS } from "../data/world";
import { facets } from "./Island";

const { smoothstep } = THREE.MathUtils;

/** Vách đá leo được, có gờ nghỉ ở mặt nam. Các tầng xếp từ đỉnh xuống chân. */
export function cliffGeometry() {
  const random = seeded(CLIFF.seed), { height, ledgeHeight: ledge } = CLIFF;
  const loop = (y: number, inset: (front: number) => number, rough: number, share = 1) =>
    Array.from({ length: CLIFF.sides }, (_, side) => {
      const angle = (side / CLIFF.sides) * Math.PI * 2, cos = Math.cos(angle), sin = Math.sin(angle);
      const wave = 0.3 * Math.sin(5 * angle + 1) + 0.18 * Math.sin(11 * angle + 2);
      const inward = inset(smoothstep(sin, -0.15, 0.35)) - wave + (random() - 0.5) * 2 * CLIFF.roughness * rough;
      return new THREE.Vector3(
        CLIFF.x + cos * (CLIFF.radiusX - inward) * share,
        y + (random() - 0.5) * 0.18 * rough,
        CLIFF.z + sin * (CLIFF.radiusZ - inward) * share);
    });
  const upper = (extra: number) => (front: number) => 0.75 + front * CLIFF.ledgeWidth + extra;

  const loops = [
    loop(height + 0.1, upper(0.25), 0, 0),
    loop(height + 0.12, upper(0.25), 0.6, 0.55),
    loop(height, upper(0.25), 0.3),
    loop(height - 0.45, upper(0), 0.5),
    loop(height - 2.3, upper(0), 1),
    loop(height - 4.2, upper(-0.05), 1),
    loop(ledge + 0.02, upper(-0.1), 0),
    loop(ledge, front => 0.62 - front * 0.12, 0),
    loop(ledge - 0.45, () => 0.4, 0.5),
    loop(ledge - 2.2, () => 0.3, 1),
    loop(ledge - 4.1, () => 0.15, 1),
    loop(0.5, () => 0, 1),
    loop(-CLIFF.bury, () => 0, 0),
  ];
  return facets(loops, (normal, layer) => {
    // Đỉnh vách một màu cỏ: các mặt ở đó dài và nhọn, đổi màu từng mặt sẽ thành hình nan quạt.
    if (layer < 2) return COLORS.grass[0];
    const list = normal.y > 0.7 ? COLORS.grass : COLORS.rock;
    return list[Math.floor(random() * list.length)];
  });
}

/** Điểm nằm trong chân vách, cộng thêm khoảng margin. */
export function insideCliff(x: number, z: number, margin = 0) {
  return Math.hypot((x - CLIFF.x) / (CLIFF.radiusX + margin), (z - CLIFF.z) / (CLIFF.radiusZ + margin)) < 1;
}

/** Điểm nằm trên bãi đỉnh vách. */
export function onCliffTop(x: number, z: number) {
  const inset = 3.4;
  return Math.hypot((x - CLIFF.x) / (CLIFF.radiusX - inset), (z - CLIFF.z) / (CLIFF.radiusZ - inset)) < 1;
}
