import { COMBAT } from "../data/combat";
import { angleDelta } from "../core/random";
import type { Shape } from "../data/characters";

export interface Spot { x: number; y: number; z: number }

/** Mục tiêu hình trụ (bán kính radius) có chạm vùng trúng không. from là bàn chân người đánh. */
export function inShape(shape: Shape, from: Spot, facing: number, target: Spot, radius: number): boolean {
  if (Math.abs(target.y - from.y) > COMBAT.reachUp) return false;
  const dx = target.x - from.x, dz = target.z - from.z, sin = Math.sin(facing), cos = Math.cos(facing);
  if (shape.kind === "circle") return Math.hypot(dx - sin * shape.ahead, dz - cos * shape.ahead) <= shape.reach + radius;
  if (shape.kind === "line") {
    const along = dx * sin + dz * cos, aside = Math.abs(dx * cos - dz * sin);
    return along >= -radius && along <= shape.reach + radius && aside <= shape.width / 2 + radius;
  }
  const far = Math.hypot(dx, dz);
  if (far > shape.reach + radius) return false;
  // Đứng sát thì luôn trúng: góc tới tâm lúc đó không còn ý nghĩa.
  if (far < radius + 0.35) return true;
  return Math.abs(angleDelta(facing, Math.atan2(dx, dz))) <= shape.angle / 2 + Math.asin(Math.min(1, radius / far));
}
