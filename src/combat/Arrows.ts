import * as THREE from "three";
import type { Move } from "../data/characters";
import type { Element } from "../data/combat";
import type { CollisionWorld } from "../world/Collision";
import type { ActionName } from "./Fighter";
import type { Target } from "./Target";

/** Một mũi tên của người chơi. Giữ nguyên chỉ số lúc bắn, nên đổi người giữa chừng không sao. */
export interface Arrow {
  live: boolean;
  at: THREE.Vector3; before: THREE.Vector3; way: THREE.Vector3;
  left: number;
  move: Move; name: ActionName; element: Element;
  /** Nhân vào sát thương: kéo cung chưa căng thì yếu. */
  power: number;
  struck: Set<Target>;
}
export interface ArrowNews {
  hit(arrow: Arrow, foe: Target): void;
  /** Chạm tường, chạm địch (nếu không xuyên) hoặc hết tầm. */
  end(arrow: Arrow): void;
}

/** Đi từng đoạn ngắn hơn chừng này mét để không vọt qua địch. */
const STRIDE = 0.35;
const body = new THREE.Line3(), nearest = new THREE.Vector3();

/** Giữa thân một con địch. */
export const middle = (foe: Target, out: THREE.Vector3) => out.copy(foe.position).setY(foe.position.y + foe.spec.height * 0.55);

export class Arrows {
  readonly list: Arrow[] = [];
  constructor(private readonly most: number) {}

  fire(from: THREE.Vector3, to: THREE.Vector3, { move, name, element, power }: Pick<Arrow, "move" | "name" | "element" | "power">) {
    let arrow = this.list.find(each => !each.live);
    if (!arrow) {
      if (this.list.length >= this.most) return;
      this.list.push(arrow = { live: false, at: new THREE.Vector3(), before: new THREE.Vector3(), way: new THREE.Vector3(), left: 0, move, name, element, power, struck: new Set() });
    }
    Object.assign(arrow, { live: true, left: move.arrow!.range, move, name, element, power });
    arrow.at.copy(from);
    arrow.before.copy(from);
    arrow.way.subVectors(to, from).normalize();
    arrow.struck.clear();
  }

  step(dt: number, world: CollisionWorld, foes: readonly Target[], news: ArrowNews) {
    for (const arrow of this.list) {
      if (!arrow.live) continue;
      const spec = arrow.move.arrow!, far = Math.min(arrow.left, spec.speed * dt), parts = Math.max(1, Math.ceil(far / STRIDE));
      arrow.before.copy(arrow.at);
      for (let part = 0; part < parts && arrow.live; part += 1) {
        const wall = world.solidRay(arrow.at, arrow.way, far / parts + 0.05);
        arrow.at.addScaledVector(arrow.way, wall < 0 ? far / parts : wall);
        for (const foe of foes) {
          if (!foe.alive || arrow.struck.has(foe)) continue;
          body.start.copy(foe.position).y += Math.min(foe.spec.radius, 0.3);
          body.end.copy(foe.position).y += foe.spec.height;
          if (body.closestPointToPoint(arrow.at, true, nearest).distanceTo(arrow.at) > foe.spec.radius + spec.radius) continue;
          arrow.struck.add(foe);
          news.hit(arrow, foe);
          if (!spec.pierce) { arrow.live = false; break; }
        }
        if (wall >= 0) arrow.live = false;
      }
      arrow.left -= far;
      if (arrow.left <= 0) arrow.live = false;
      if (!arrow.live) news.end(arrow);
    }
  }

  settle() { for (const arrow of this.list) arrow.before.copy(arrow.at); }
  clear() { for (const arrow of this.list) arrow.live = false; }
}
