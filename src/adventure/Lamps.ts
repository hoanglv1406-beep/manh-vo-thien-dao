import type { Blow } from "../combat/Combat";
import { inShape, type Spot } from "../combat/Hits";
import { LAMPS } from "../data/adventure";

export type LampResult = "lit" | "wrong" | "solved" | null;

/** Bốn đèn đá, chỉ lửa của Nhiên thắp được và phải đúng thứ tự trên bia. */
export class Lamps {
  readonly lit = LAMPS.posts.map(() => false);
  /** Còn bao lâu nữa mới thắp lại được sau khi thắp sai. */
  wait = 0;

  constructor(private readonly spots: readonly Spot[]) {}

  get solved() { return this.lit.every(Boolean); }
  get count() { return this.lit.filter(Boolean).length; }
  finish() { this.lit.fill(true); this.wait = 0; }

  step(dt: number) {
    if (this.wait <= 0) return;
    this.wait -= dt;
    if (this.wait <= 0) this.lit.fill(false);
  }

  /** Mỗi nhịp đòn chỉ chạm một đèn gần nhất. Đèn đó đã sáng thì thôi, để đòn nhiều nhịp không lan sang đèn khác. */
  blow({ element, shape, from, facing }: Blow): { result: LampResult; index: number } {
    let index = -1, near = Infinity;
    if (element === "ember" && this.wait <= 0 && !this.solved) this.spots.forEach((spot, i) => {
      const far = Math.hypot(spot.x - from.x, spot.z - from.z);
      if (far < near && inShape(shape, from, facing, spot, LAMPS.radius)) { near = far; index = i; }
    });
    if (index < 0 || this.lit[index]) return { result: null, index };
    const right = LAMPS.posts[index].symbol === LAMPS.order[this.count];
    this.lit[index] = true;
    if (!right) { this.wait = LAMPS.wrongTime; return { result: "wrong", index }; }
    return { result: this.solved ? "solved" : "lit", index };
  }
}
