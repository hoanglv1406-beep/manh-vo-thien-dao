import * as THREE from "three";
import { DUEL } from "../data/boss";
import { seeded } from "../core/random";
import { FOE_RULES as RULES, type CampSpec, type FoeKind } from "../data/enemies";
import type { CollisionWorld } from "../world/Collision";
import { Enemy, type FoeView } from "./Enemy";

/** Một trại: cùng ngủ, cùng tỉnh, chia nhau lượt ra đòn. */
export class Camp {
  readonly foes: Enemy[];
  readonly center: THREE.Vector3;
  /** Người chơi ở đủ gần để trại phải tính toán và được vẽ. */
  near = false;

  /** onCall: trại của trùm, địch chỉ có mặt khi được gọi. */
  constructor(readonly spec: CampSpec, world: CollisionWorld, private readonly ground: (x: number, z: number) => number, seed = 7, private readonly onCall = false) {
    this.center = new THREE.Vector3(spec.x, ground(spec.x, spec.z), spec.z);
    const random = seeded(seed);
    this.foes = spec.foes.map(({ kind, x, z }) =>
      new Enemy(kind, new THREE.Vector3(x, ground(x, z) + 0.05, z), random() * Math.PI * 2, world, random, spec.level));
    if (onCall) this.reset();
  }

  get cleared() { return this.foes.every(foe => !foe.alive); }
  get fighting() { return this.foes.some(foe => foe.awake); }

  reset() { for (const foe of this.foes) if (this.onCall) foe.vanish(true); else foe.reset(); }

  /** Gọi cả trại ra quanh sân, ở phía xa người chơi. */
  summon(player: THREE.Vector3) {
    const { center: { x, z }, roam } = DUEL, away = Math.atan2(x - player.x, z - player.z);
    this.foes.forEach((foe, i) => {
      const angle = away + (i % 2 ? 1 : -1) * 0.9, sx = x + Math.sin(angle) * roam, sz = z + Math.cos(angle) * roam;
      foe.appear(new THREE.Vector3(sx, this.ground(sx, sz) + 0.15, sz));
    });
  }
  dismiss() { for (const foe of this.foes) foe.vanish(); }

  /** Còn lượt ra đòn cho loại này không. */
  canStrike(kind: FoeKind) {
    return this.foes.reduce((busy, foe) => busy + (foe.kind === kind && foe.state === "windup" ? 1 : 0), 0) < RULES.turns[kind];
  }

  step(dt: number, view: Omit<FoeView, "takeTurn">) {
    const { player } = view;
    this.near = Math.hypot(player.x - this.center.x, player.z - this.center.z) < RULES.sleepBeyond;
    if (!this.near) { if (this.fighting) this.reset(); return; }

    const tooFar = Math.hypot(player.x - this.center.x, player.z - this.center.z) > this.spec.leash + 4;
    if (view.open && !tooFar && this.foes.some(foe => foe.state === "idle" && !foe.hidden && Math.abs(player.y - foe.position.y) < 4
      && Math.hypot(player.x - foe.position.x, player.z - foe.position.z) < foe.spec.sight)) for (const foe of this.foes) if (!foe.hidden) foe.wake();
    // Bù nhìn giả nằm im tới khi có người vào sát, kể cả lúc đồng bọn đang đánh.
    if (view.open) for (const foe of this.foes) if (foe.hidden && foe.position.distanceTo(player) < foe.spec.ambush!.within) foe.wake();

    const full: FoeView = { ...view, takeTurn: foe => this.canStrike(foe.kind) };
    for (const foe of this.foes) {
      foe.step(dt, full);
      if (tooFar && foe.state === "chase") foe.enter("home");
    }
    this.spread();
  }

  settle() { for (const foe of this.foes) foe.settle(); }

  /** Địch không đứng chồng lên nhau. */
  private spread() {
    for (let i = 0; i < this.foes.length; i += 1) for (let j = i + 1; j < this.foes.length; j += 1) {
      const a = this.foes[i], b = this.foes[j];
      if (!a.alive || !b.alive || a.state === "tossed" || b.state === "tossed") continue;
      const x = b.position.x - a.position.x, z = b.position.z - a.position.z, far = Math.hypot(x, z) || 0.01;
      if (far >= RULES.space || Math.abs(b.position.y - a.position.y) > 1.5) continue;
      const push = Math.min(0.04, (RULES.space - far) / 2) / far;
      a.nudge(-x * push, -z * push);
      b.nudge(x * push, z * push);
    }
  }
}
