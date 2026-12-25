import { COMBAT } from "../data/combat";
import { angleDelta } from "../core/random";
import type { Target } from "./Target";
import type { Spot } from "./Hits";

const { lock: LOCK, assist: ASSIST } = COMBAT;
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** Góc hướng từ a tới b, cùng quy ước với facing. */
export const angleTo = (a: Spot, b: Spot) => Math.atan2(b.x - a.x, b.z - a.z);

/** Khóa mục tiêu và tự xoay nhẹ khi không khóa. */
export class Targeting {
  target: Target | null = null;

  /** view: góc camera. Hướng nhìn là view + PI. */
  toggle(foes: readonly Target[], from: Spot, view: number) {
    if (this.target) { this.target = null; return; }
    let best = Infinity;
    for (const foe of foes) {
      const away = far(from, foe.position);
      if (!foe.alive || foe.hidden || away > LOCK.reach) continue;
      const off = Math.abs(angleDelta(view + Math.PI, angleTo(from, foe.position)));
      // Con giữa màn hình được ưu tiên hơn con gần.
      const score = off * 9 + away;
      if (score < best) { best = score; this.target = foe; }
    }
  }

  /** Đổi sang con kế bên: side 1 là bên phải màn hình, -1 là bên trái. */
  flick(foes: readonly Target[], from: Spot, side: number) {
    if (!this.target) return;
    const now = angleTo(from, this.target.position);
    let best = Infinity, next: Target | null = null;
    for (const foe of foes) {
      if (!foe.alive || foe.hidden || foe === this.target || far(from, foe.position) > LOCK.reach) continue;
      // Quay sang phải là góc giảm.
      const off = -side * angleDelta(now, angleTo(from, foe.position));
      if (off > 0 && off < best) { best = off; next = foe; }
    }
    if (next) this.target = next;
  }

  step(foes: readonly Target[], from: Spot) {
    if (!this.target) return;
    if (this.target.alive && far(from, this.target.position) <= LOCK.lose) return;
    const died = !this.target.alive;
    this.target = null;
    if (!died) return;
    let best: number = LOCK.next;
    for (const foe of foes) {
      const away = far(from, foe.position);
      if (foe.alive && !foe.hidden && away < best) { best = away; this.target = foe; }
    }
  }

  /** Địch mà đòn đánh nên quay về, null thì đánh thẳng theo hướng facing. */
  aim(foes: readonly Target[], from: Spot, facing: number, reach: number = ASSIST.reach): Target | null {
    if (this.target) return this.target;
    let best = Infinity, found: Target | null = null;
    for (const foe of foes) {
      const away = far(from, foe.position), off = Math.abs(angleDelta(facing, angleTo(from, foe.position)));
      if (!foe.alive || foe.hidden || away > reach || (off > ASSIST.angle && away > 1.4)) continue;
      // Nhắm xa thì con đúng hướng quan trọng hơn con gần.
      const score = away + off * (reach > ASSIST.reach ? 9 : 1.5);
      if (score < best) { best = score; found = foe; }
    }
    return found;
  }
}
