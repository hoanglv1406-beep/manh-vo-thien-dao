import * as THREE from "three";
import { Marks } from "../combat/Elements";
import type { Burn, HitOptions, Weak } from "../combat/Target";
import { angleDelta, smooth } from "../core/random";
import { BULL, BULL_DUEL, CHARGE, MUD_WAVE, type BullMoveName } from "../data/bull";
import type { Chief } from "./Fight";

export type BullState = "asleep" | "rising" | "walk" | "windup" | "charge" | "recover" | "stunned" | "breaking" | "dying" | "stroll" | "calm";
export type BullNews =
  | "wake" | "windup" | /** Bắt đầu lao. */ "charge" | /** Dậm xuống. */ "stomp" | /** Chạy tới mép đầm thì dừng. */ "halt"
  | "chip" | "crack" | "stun" | "mend" | "break" | "second" | "down";

export interface BullView {
  player: THREE.Vector3;
  open: boolean;
  /** Đẩy chỗ đứng ra khỏi cột đá lúc đi thường. */
  around(spot: THREE.Vector3): void;
  news(what: BullNews): void;
}

/** Trâu Bùn: luật đi, chọn đòn, lao thẳng, vỏ bùn và giai đoạn. Đụng cột, sóng và bùn ngập do BullDuel lo. */
export class Bull implements Chief {
  readonly spec = BULL;
  readonly level = BULL.level;
  readonly position = new THREE.Vector3();
  readonly marks = new Marks();
  readonly heavy = true;
  readonly airborne = false;
  state: BullState = "asleep";
  time = 0;
  facing = 0;
  hp: number = BULL.hp;
  slow = 0;
  blind = 0;
  flash = 0;
  burn: Burn = { left: 0, damage: 0, next: 0, time: 0, spread: 0, hops: 0 };
  weak: Weak = { left: 0, more: 0, by: "clay" };
  dazed = 0;
  move: BullMoveName = "charge";
  cracks = 0;
  stunTime: number = BULL.stun;
  second = false;
  travelled = 0;

  private readonly before = new THREE.Vector3();
  private beforeFacing = 0;
  private rest = 0;
  private waveRest = 0;
  private last: BullMoveName | null = null;
  private repeats = 0;
  private news: BullNews[] = [];

  constructor(private readonly random: () => number) { this.reset(); }

  /** Còn là trùm. Tỉnh rồi thì không đánh được nữa. */
  get alive() { return !["dying", "stroll", "calm"].includes(this.state); }
  get active() { return this.alive && this.state !== "asleep"; }
  /** Đang lao thì không đẩy người chơi, để lăn xuyên qua được. Tỉnh rồi vẫn là một con trâu to đứng đó. */
  get solid() { return this.state !== "charge"; }
  get armor() {
    if (!this.active || this.state === "rising" || this.state === "breaking") return 0;
    return this.state === "stunned" ? 1 : BULL.armor[this.phase];
  }
  get phase() { return this.second ? 1 : 0; }
  get windup() { return BULL.moves[this.move].windup; }
  get aimLocked() { return this.state === "charge" || (this.state === "windup" && this.time >= this.windup - BULL.moves[this.move].lockAim); }
  /** Chỗ cái đầu. */
  head(out: THREE.Vector3) { return out.set(this.position.x + Math.sin(this.facing) * CHARGE.ahead, this.position.y, this.position.z + Math.cos(this.facing) * CHARGE.ahead); }

  reset() {
    const { home, floor } = BULL_DUEL;
    this.place(home, floor);
    this.hp = BULL.hp;
    this.marks.clear();
    this.burn.left = this.weak.left = this.blind = this.dazed = this.slow = this.flash = this.cracks = this.repeats = 0;
    this.second = false;
    this.last = null;
    this.rest = 0.6;
    this.waveRest = 4;
    this.news.length = 0;
    this.enter("asleep");
  }

  /** Đã tỉnh từ trước (nạp bản lưu): nằm sẵn bên đầm. */
  finish() { this.reset(); this.hp = 0; this.place(BULL_DUEL.bed, BULL_DUEL.floor); this.enter("calm"); }

  settle() { this.before.copy(this.position); this.beforeFacing = this.facing; }
  renderPosition(alpha: number, target: THREE.Vector3) { return target.lerpVectors(this.before, this.position, alpha); }
  renderFacing(alpha: number) { return this.beforeFacing + angleDelta(this.beforeFacing, this.facing) * alpha; }

  nudge() {}

  hit(damage: number, _x: number, _z: number, _push: number, { quiet = false, daze = 0 }: HitOptions = {}): boolean {
    if (this.armor === 0) return false;
    if (!quiet) this.flash = 1;
    this.dazed = Math.max(this.dazed, daze);
    const half = BULL.hp * BULL.second.at;
    // Dừng đúng ở nửa máu: đòn mạnh tới đâu cũng không nhảy cóc qua giai đoạn 2.
    this.hp = Math.max(this.second ? 0 : half, this.hp - damage);
    if (!this.second && this.hp <= half) {
      this.second = true;
      this.cracks = 0;
      this.burn.left = 0;
      this.enter("breaking");
      this.news.push("break");
    } else if (this.hp <= 0) {
      this.burn.left = this.weak.left = 0;
      this.enter("dying");
      this.news.push("down");
      return true;
    }
    return false;
  }

  crack(count: number) {
    if (this.armor === 0 || this.state === "stunned") return;
    const whole = Math.floor(this.cracks);
    if (count >= 1) this.marks.clear(BULL.markRest);
    this.cracks = Math.min(BULL.cracks, this.cracks + count);
    this.news.push(Math.floor(this.cracks) > whole ? "crack" : "chip");
    if (this.cracks >= BULL.cracks) this.stagger(count >= 1 ? BULL.stun : BULL.worn);
  }

  /** Choáng: vì vỏ bùn vỡ, hoặc vì húc trúng cột đá. */
  stagger(seconds: number) {
    this.stunTime = seconds;
    this.enter("stunned");
    this.news.push("stun");
  }

  step(dt: number, view: BullView) {
    this.settle();
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.marks.step(dt);
    this.rest = Math.max(0, this.rest - dt);
    this.waveRest = Math.max(0, this.waveRest - dt);
    this.dazed = Math.max(0, this.dazed - dt);
    this.blind = Math.max(0, this.blind - dt);
    for (const what of this.news.splice(0)) view.news(what);

    const { position, state } = this, { center, bed } = BULL_DUEL, dx = view.player.x - position.x, dz = view.player.z - position.z, far = Math.hypot(dx, dz) || 0.01;
    let face: number | null = null, turn = BULL.turnRate * (this.second ? 1.2 : 1);
    if (state === "asleep") {
      const away = Math.hypot(view.player.x - center.x, view.player.z - center.z);
      if (view.open && Math.min(far, away) < BULL.sight && Math.abs(view.player.y - position.y) < 3) { this.enter("rising"); view.news("wake"); }
    } else if (state === "rising") {
      if (this.time >= BULL.rise) this.enter("walk");
    } else if (state === "walk" && this.dazed <= 0) {
      face = Math.atan2(dx, dz);
      const speed = BULL.speed * (this.second ? BULL.second.speed : 1) * (1 - this.slow * 0.5);
      const ox = position.x - center.x, oz = position.z - center.z, out = Math.hypot(ox, oz);
      // Người chơi ở giữa trâu và vòng đá: lùi vào trong, để không ép người ta kẹt vào đá hay cửa nước.
      if (view.open && out > BULL_DUEL.roam && Math.hypot(view.player.x - center.x, view.player.z - center.z) > out) this.walk((-ox / out) * speed * dt, (-oz / out) * speed * dt, BULL_DUEL.roam);
      else if (view.open && far > BULL.stopAt) { this.walk((dx / far) * speed * dt, (dz / far) * speed * dt, BULL_DUEL.roam); view.around(position); }
      if (view.open && this.rest <= 0 && Math.abs(angleDelta(this.facing, face)) < 0.6 && this.choose(far)) { this.enter("windup"); view.news("windup"); }
    } else if (state === "windup") {
      // Mù thì đòn chốt hướng ngay từ lúc vung.
      if (!this.aimLocked && (this.blind <= 0 || this.time <= dt * 1.5)) { face = Math.atan2(dx, dz); turn = 6; }
      if (this.time >= this.windup) {
        const charging = this.move === "charge";
        this.enter(charging ? "charge" : "recover");
        view.news(charging ? "charge" : "stomp");
      }
    } else if (state === "charge") {
      const ox = position.x - center.x, oz = position.z - center.z, sin = Math.sin(this.facing), cos = Math.cos(this.facing);
      // Đang ở sát mép mà quay vào trong thì vẫn chạy; chỉ dừng khi đang chạy ra.
      if (Math.hypot(ox, oz) >= CHARGE.roam - 0.05 && ox * sin + oz * cos > 0) { this.enter("recover"); view.news("halt"); }
      else this.walk(sin * CHARGE.speed * dt, cos * CHARGE.speed * dt, CHARGE.roam);
    } else if (state === "recover") {
      if (this.time >= BULL.moves[this.move].recover * (this.second ? 0.8 : 1)) this.pause();
    } else if (state === "stunned") {
      // Choáng vì húc cột thì những vết đã nứt vẫn còn.
      if (this.time >= this.stunTime) { if (this.cracks >= BULL.cracks) this.cracks = 0; this.pause(); view.news("mend"); }
    } else if (state === "breaking") {
      if (this.time >= BULL.second.breaking) { this.pause(); view.news("second"); }
    } else if (state === "dying") {
      if (this.time >= BULL.dying) this.enter("stroll");
    } else if (state === "stroll") {
      const bx = bed.x - position.x, bz = bed.z - position.z, left = Math.hypot(bx, bz);
      if (left > 0.15) { face = Math.atan2(bx, bz); this.walk((bx / left) * BULL.stroll * dt, (bz / left) * BULL.stroll * dt, BULL_DUEL.roam); view.around(position); }
      else { face = bed.facing; if (Math.abs(angleDelta(this.facing, bed.facing)) < 0.05) this.enter("calm"); }
    }
    if (face !== null) this.facing += angleDelta(this.facing, face) * smooth(turn, dt);
  }

  private enter(state: BullState) { this.state = state; this.time = 0; }
  private place({ x, z, facing }: { x: number; z: number; facing: number }, y: number) {
    this.position.set(x, y, z);
    this.facing = facing;
    this.settle();
  }

  private pause() {
    const [low, high] = BULL.rest[this.phase];
    this.rest = low + (high - low) * this.random();
    this.enter("walk");
  }

  private walk(x: number, z: number, most: number) {
    const { position } = this, { center } = BULL_DUEL;
    position.x += x;
    position.z += z;
    const ox = position.x - center.x, oz = position.z - center.z, out = Math.hypot(ox, oz);
    // Vừa húc xong thì đứng ngoài tầm đi thường: chỉ không cho ra xa thêm.
    const limit = Math.max(most, Math.hypot(ox - x, oz - z));
    if (out > limit) { position.x = center.x + (ox / out) * limit; position.z = center.z + (oz / out) * limit; }
    this.travelled += Math.hypot(x, z);
  }

  /** Chọn đòn hợp khoảng cách. Không ra một đòn quá hai lần liền. */
  private choose(far: number): boolean {
    const fits = (Object.keys(BULL.moves) as BullMoveName[]).filter(name => {
      const { from, to } = BULL.moves[name];
      return far >= from && far <= to && !(name === "stomp" && this.waveRest > 0) && !(name === this.last && this.repeats >= 2);
    });
    if (!fits.length) return false;
    let left = this.random() * fits.reduce((sum, name) => sum + BULL.moves[name].weight, 0);
    this.move = fits.find(name => (left -= BULL.moves[name].weight) <= 0) ?? fits[0];
    this.repeats = this.move === this.last ? this.repeats + 1 : 1;
    this.last = this.move;
    if (this.move === "stomp") this.waveRest = MUD_WAVE.every[this.phase];
    return true;
  }
}
