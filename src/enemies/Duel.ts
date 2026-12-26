import * as THREE from "three";
import { seeded } from "../core/random";
import { BOSS, DUEL, GUARDS, WAVE } from "../data/boss";
import { PLAYER } from "../data/player";
import type { CollisionWorld } from "../world/Collision";
import { Boss, type BossNews } from "./Boss";
import { Camp } from "./Camp";
import { Bout, type FightView } from "./Fight";

export type DuelNews = BossNews | "wave" | "summon" | "reset";
type View = FightView<DuelNews>;

/** Trận trùm ở sân đền: pho tượng, sóng chuông và địch gọi ra. */
export class Duel extends Bout<Boss, DuelNews> {
  readonly id = "duel";
  readonly station = "den";
  readonly jolts = ["strike"] as const;
  /** Địch gọi ra, là một trại bình thường nhưng nằm im tới khi được gọi. */
  readonly guards: Camp;
  private call = 0;

  constructor(world: CollisionWorld, ground: (x: number, z: number) => number, seed = 31) {
    super(new Boss(seeded(seed)), DUEL, WAVE);
    this.guards = new Camp(GUARDS, world, ground, seed + 1, true);
  }

  strikes(spot: THREE.Vector3, radius: number) { return this.boss.reaches(spot, radius); }

  protected hear(what: DuelNews, view: View) {
    if (what === "strike") this.strike(view);
    if (what === "second") this.call = GUARDS.first;
    if (what === "down") this.guards.dismiss();
  }

  protected override during(dt: number, view: View) {
    super.during(dt, view);
    const { boss, guards } = this;
    if (!boss.second || boss.state === "breaking") return;
    this.call -= dt;
    if (this.call > 0 || !guards.cleared || !view.open) return;
    this.call = GUARDS.every;
    guards.summon(view.player);
    view.news("summon");
  }

  private strike(view: View) {
    const { boss } = this, { player } = view;
    if (boss.move === "wave") { this.launch(); view.news("wave"); return; }
    if (!boss.reaches(player, PLAYER.body.radius)) return;
    const dx = player.x - boss.position.x, dz = player.z - boss.position.z, far = Math.hypot(dx, dz) || 1;
    view.hurt(BOSS.moves[boss.move].damage, dx / far, dz / far, false);
  }

  protected override clear() {
    super.clear();
    this.guards.reset();
    this.call = 0;
  }
}
