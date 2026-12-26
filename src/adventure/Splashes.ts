import * as THREE from "three";
import type { CombatVfx } from "../combat/CombatVfx";
import { PLAYER } from "../data/player";
import { WAKES } from "../data/scenery";
import { TIERS } from "../data/terraces";
import type { Water } from "../water/Water";
import { groundInfo, tierY } from "../world/terraces/shape";
import { Wading, Wakes } from "../world/terraces/Wakes";
import { viewInfo } from "../world/toon";
import { type Wader, type ZoneFrame } from "./ZoneView";
import { rand } from "../core/random";

export const FOAM = "#f4fffb";

/** Nước bắn và vòng gợn khi người chơi, địch lội hoặc bơi. */
export class Splashes {
  private readonly wakes = new Wakes();
  private readonly wading = new Wading();
  private readonly at = new THREE.Vector3();
  private drip = 0;
  private wasSwimming = false;

  constructor(private readonly water: Water, private readonly vfx: CombatVfx) {}

  /** Vòng gợn, chỉ vẽ khi có người lội. */
  get mesh() { return this.wakes.mesh; }

  splash(x: number, y: number, z: number, count: number, wide: number) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, Math.PI * 2), v = rand(0.4, 1.6) * wide; this.vfx.puffs.add(x + Math.sin(a) * 0.3, y, z + Math.cos(a) * 0.3, Math.sin(a) * v, rand(1, 3), Math.cos(a) * v, { size: rand(0.07, 0.16), life: rand(0.4, 0.8), color: FOAM, gravity: 8, drag: 0.8 }); }
  }

  /** Mặt nước tại một điểm, null là chỗ khô. */
  private surface(x: number, z: number) {
    const pool = this.water.surface(x, z);
    if (pool !== null) return pool;
    const { wet, tier } = groundInfo(x, z);
    return wet > 0.3 ? tierY(tier) + TIERS.water : null;
  }

  /** Người chơi và địch lội nước: vòng gợn theo bước chân, chạy thì bắn nước. */
  wade({ dt, alpha, player, feet, eye, foes }: ZoneFrame) {
    const { at, wading, wakes } = this;
    this.drip += dt;
    const drops = this.drip > 0.07 ? Math.min(3, Math.floor(this.drip / 0.07)) : 0;
    this.drip -= drops * 0.07;
    const one = (who: object, { x, y, z }: THREE.Vector3, size: number, swimming: boolean) => {
      const top = this.surface(x, z), news = wading.step(who, x, z, top !== null && (swimming || (y < top - 0.02 && y > top - 1.4)), dt);
      if (!news || top === null) return;
      if (news.ring) wakes.add(x, top, z, news.ring * size);
      if (swimming) return;
      if (news.entered) this.splash(x, top, z, viewInfo.scenery.value ? 9 : 4, 0.8);
      else if (news.pace > WAKES.splash) for (let i = 0; i < drops * (viewInfo.scenery.value ? 2 : 1); i += 1) {
        const a = rand(0, Math.PI * 2), v = rand(0.3, 1.1);
        this.vfx.puffs.add(x + Math.sin(a) * 0.22, top + 0.03, z + Math.cos(a) * 0.22, Math.sin(a) * v, rand(1.3, 2.9), Math.cos(a) * v, { size: rand(0.04, 0.1), life: rand(0.35, 0.6), color: i % 3 ? FOAM : "#bfe8ea", gravity: 9, drag: 0.6 });
      }
    };
    one(player, feet, 1, player.state === "swim");
    for (const foe of foes) {
      if (!foe.alive) continue;
      foe.renderPosition(alpha, at);
      if (at.distanceToSquared(eye) < WAKES.reach * WAKES.reach) one(foe, at, 0.75 + foe.spec.radius * 0.7, false);
    }
    wading.forget(who => who === player || foes.includes(who as Wader));
    wakes.update(dt);
  }

  /** Xuống nước, lên bờ, và hai vệt sóng hai bên lúc bơi. */
  swim({ dt, player, feet }: ZoneFrame, tick: boolean) {
    const swimming = player.state === "swim";
    if (swimming !== this.wasSwimming) { if (dt > 0) this.splash(feet.x, feet.y + (swimming ? PLAYER.swim.float : 0.3), feet.z, swimming ? 16 : 7, 1); this.wasSwimming = swimming; }
    if (swimming && tick) {
      const pace = Math.hypot(player.velocity.x, player.velocity.z), y = feet.y + PLAYER.swim.float + 0.02;
      for (const side of [-1, 1]) this.vfx.puffs.add(feet.x + Math.cos(player.facing) * 0.3 * side, y, feet.z - Math.sin(player.facing) * 0.3 * side, Math.cos(player.facing) * side * 0.6, 0.05, -Math.sin(player.facing) * side * 0.6, { size: 0.1 + pace * 0.03, life: 0.7, color: FOAM, alpha: 0.75, drag: 1.4 });
    }
  }
}
