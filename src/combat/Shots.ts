import * as THREE from "three";
import { PLAYER } from "../data/player";
import type { Enemy } from "../enemies/Enemy";
import type { CollisionWorld } from "../world/Collision";

export interface Shot { live: boolean; at: THREE.Vector3; before: THREE.Vector3; way: THREE.Vector3; speed: number; radius: number; left: number; damage: number; dodged: boolean }

/** Nhắm vào ngực. */
const CHEST = 0.95;
const segment = new THREE.Line3(), nearest = new THREE.Vector3();

/** Đạn của địch, dùng lại từ một nhóm có sẵn. */
export class Shots {
  readonly list: Shot[] = Array.from({ length: 8 }, () => ({ live: false, at: new THREE.Vector3(), before: new THREE.Vector3(), way: new THREE.Vector3(), speed: 0, radius: 0, left: 0, damage: 0, dodged: false }));

  fire({ spec, position, facing }: Enemy, target: THREE.Vector3) {
    const shot = spec.shot && this.list.find(each => !each.live);
    if (!shot || !spec.shot) return;
    const flat = Math.hypot(target.x - position.x, target.z - position.z);
    shot.live = true;
    shot.dodged = false;
    shot.at.set(position.x + Math.sin(facing) * 0.6, position.y + spec.shot.height, position.z + Math.cos(facing) * 0.6);
    shot.before.copy(shot.at);
    // Hướng ngang đã chốt từ lúc báo hiệu, chỉ độ cao là ngắm theo người chơi.
    shot.way.set(Math.sin(facing), (target.y + CHEST - shot.at.y) / Math.max(1, flat), Math.cos(facing)).normalize();
    Object.assign(shot, { speed: spec.shot.speed, radius: spec.shot.radius, left: spec.shot.life, damage: spec.damage });
  }

  /** hit: trúng người chơi, trả về true nếu mất máu. safe: người chơi đang né. gone: viên đạn vừa tan. */
  step(dt: number, world: CollisionWorld, position: THREE.Vector3, { hit, safe, gone }: { hit(shot: Shot): boolean; safe(): boolean; gone(shot: Shot): void }) {
    const { body } = PLAYER;
    segment.start.set(position.x, position.y + 0.3, position.z);
    segment.end.set(position.x, position.y + body.height - 0.2, position.z);
    for (const shot of this.list) {
      if (!shot.live) continue;
      shot.before.copy(shot.at);
      shot.left -= dt;
      const far = shot.speed * dt, wall = world.solidRay(shot.at, shot.way, far + shot.radius);
      shot.at.addScaledVector(shot.way, far);
      segment.closestPointToPoint(shot.at, true, nearest);
      let spent = shot.left <= 0 || wall >= 0;
      if (nearest.distanceTo(shot.at) < shot.radius + body.radius && !shot.dodged) {
        const dodging = safe();
        if (hit(shot)) spent = true; else shot.dodged = dodging;
      }
      if (!spent) continue;
      shot.live = false;
      gone(shot);
    }
  }

  clear() { for (const shot of this.list) shot.live = false; }
  settle() { for (const shot of this.list) shot.before.copy(shot.at); }
}
