import * as THREE from "three";
import { seeded } from "../core/random";
import { BOSS, DUEL, GUARDS, WAVE } from "../data/boss";
import { PLAYER } from "../data/player";
import type { CollisionWorld } from "../world/Collision";
import { Boss, type BossNews } from "./Boss";
import { Camp } from "./Camp";

/** Một vòng sóng chuông. wait: còn chừng này giây mới chạy. */
export interface Wave { live: boolean; at: THREE.Vector3; radius: number; before: number; wait: number; spent: boolean }

export type DuelNews = BossNews | "wave" | "summon" | "reset";
export interface DuelView {
  player: THREE.Vector3;
  open: boolean;
  /** Trả về true nếu người chơi thật sự mất máu. sure: né không tránh được. */
  hurt(damage: number, x: number, z: number, sure: boolean): boolean;
  news(what: DuelNews): void;
}

/** Trận trùm ở sân đền: pho tượng, sóng chuông, địch gọi ra, bắt đầu, đặt lại và kết thúc. */
export class Duel {
  readonly boss: Boss;
  /** Địch gọi ra, là một trại bình thường nhưng nằm im tới khi được gọi. */
  readonly guards: Camp;
  readonly waves: Wave[] = Array.from({ length: 4 }, () => ({ live: false, at: new THREE.Vector3(), radius: 0, before: 0, wait: 0, spent: false }));
  beaten = false;
  private away = 0;
  /** Còn chừng này giây được coi là vừa bị đánh văng. */
  private struck = 0;
  private call = 0;

  constructor(world: CollisionWorld, ground: (x: number, z: number) => number, seed = 31) {
    this.boss = new Boss(seeded(seed));
    this.guards = new Camp(GUARDS, world, ground, seed + 1, true);
  }

  get active() { return this.boss.active; }

  /** Trùm về chỗ cũ, đầy máu. Đã hạ rồi thì không sống lại. */
  reset() {
    if (this.beaten) this.boss.finish(); else this.boss.reset();
    this.clear();
  }

  /** Nạp bản lưu mà trùm đã bị hạ. */
  finish() { this.beaten = true; this.reset(); }

  settle() {
    this.boss.settle();
    for (const wave of this.waves) wave.before = wave.radius;
  }

  step(dt: number, outer: DuelView) {
    const { boss, guards } = this, { player } = outer;
    const view: DuelView = {
      ...outer,
      hurt: (...blow) => {
        const landed = outer.hurt(...blow);
        if (landed) this.struck = DUEL.pushed;
        return landed;
      },
    };
    this.struck = Math.max(0, this.struck - dt);
    const news = (what: BossNews) => {
      view.news(what);
      if (what === "strike") this.strike(view);
      if (what === "break") this.stopWaves();
      if (what === "second") this.call = GUARDS.first;
      if (what === "down") { this.beaten = true; this.stopWaves(); guards.dismiss(); }
    };
    const wasActive = boss.active;
    boss.step(dt, { player, open: view.open, news });
    if (!wasActive) this.away = 0;
    if (!boss.active) return;

    this.stepWaves(dt, view);
    if (boss.second && boss.state !== "breaking") {
      this.call -= dt;
      if (this.call <= 0 && guards.cleared && view.open) {
        this.call = GUARDS.every;
        guards.summon(player);
        view.news("summon");
      }
    }
    const far = (spot: { x: number; z: number }) => Math.hypot(player.x - spot.x, player.z - spot.z);
    const fled = (far(DUEL.center) > DUEL.leave && far(boss.position) > DUEL.clear) || player.y < DUEL.floor - 3;
    this.away = !fled ? 0 : this.struck > 0 ? this.away : this.away + dt;
    if (this.away > DUEL.wait && view.open) { this.reset(); view.news("reset"); }
  }

  private strike(view: DuelView) {
    const { boss } = this, { player } = view;
    if (boss.move === "wave") {
      for (let i = 0; i <= boss.phase; i += 1) this.launch(i * WAVE.second);
      view.news("wave");
      return;
    }
    if (!boss.reaches(player, PLAYER.body.radius)) return;
    const dx = player.x - boss.position.x, dz = player.z - boss.position.z, far = Math.hypot(dx, dz) || 1;
    view.hurt(BOSS.moves[boss.move].damage, dx / far, dz / far, false);
  }

  private launch(wait: number) {
    const wave = this.waves.find(each => !each.live);
    if (wave) Object.assign(wave, { live: true, radius: WAVE.from, before: WAVE.from, wait, spent: false }).at.copy(this.boss.position);
  }

  private stepWaves(dt: number, view: DuelView) {
    const { player } = view;
    for (const wave of this.waves) {
      if (!wave.live) continue;
      wave.before = wave.radius;
      if (wave.wait > 0) { wave.wait -= dt; wave.at.copy(this.boss.position); continue; }
      wave.radius += WAVE.speed * dt;
      if (wave.radius > WAVE.to) { wave.live = false; continue; }
      const dx = player.x - wave.at.x, dz = player.z - wave.at.z, far = Math.hypot(dx, dz) || 1, pad = WAVE.thick / 2 + 0.1;
      // Mỗi vòng chỉ trúng một lần. Bàn chân đủ cao thì vòng chạy qua bên dưới.
      if (wave.spent || !view.open || far < wave.before - pad || far > wave.radius + pad || player.y - wave.at.y > WAVE.clear) continue;
      wave.spent = view.hurt(BOSS.moves.wave.damage, dx / far, dz / far, true);
    }
  }

  private stopWaves() { for (const wave of this.waves) wave.live = false; }
  private clear() {
    this.stopWaves();
    this.guards.reset();
    this.away = this.call = this.struck = 0;
  }
}
