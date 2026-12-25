import * as THREE from "three";
import { Marks } from "../combat/Elements";
import { inShape } from "../combat/Hits";
import type { Burn, HitOptions, Weak } from "../combat/Target";
import { angleDelta, smooth } from "../core/random";
import type { Chief } from "./Fight";
import { BOSS, DUEL, SLAM, SWEEP, WAVE, type BossMoveName } from "../data/boss";

export type BossState = "asleep" | "rising" | "walk" | "windup" | "recover" | "stunned" | "breaking" | "dying" | "gone";
export type BossNews = "wake" | "windup" | "strike" | /** Nứt thêm một phần, chưa đủ một vết. */ "chip" | "crack" | "stun" | "mend" | "break" | "second" | "down";

export interface BossView {
  player: THREE.Vector3;
  /** Người chơi còn đứng được để đánh. */
  open: boolean;
  news(what: BossNews): void;
}

const { clamp } = THREE.MathUtils;

/** Pho tượng: luật đi, chọn đòn, giáp và giai đoạn. Đi trên sân phẳng nên không cần va chạm. Không đụng tới hình ảnh. */
export class Boss implements Chief {
  readonly spec = BOSS;
  readonly level = BOSS.level;
  readonly position = new THREE.Vector3();
  readonly marks = new Marks();
  readonly heavy = true;
  readonly airborne = false;
  state: BossState = "asleep";
  time = 0;
  facing = 0;
  hp: number = BOSS.hp;
  slow = 0;
  blind = 0;
  flash = 0;
  burn: Burn = { left: 0, damage: 0, next: 0, time: 0, spread: 0, hops: 0 };
  weak: Weak = { left: 0, more: 0, by: "clay" };
  /** Còn chừng này giây không ra đòn mới. */
  dazed = 0;
  /** Đòn đang vung hoặc vừa đánh. */
  move: BossMoveName = "slam";
  /** Số vết nứt trên giáp, có thể lẻ tới phần tư vết. */
  cracks = 0;
  /** Lần choáng này dài bao nhiêu giây. */
  stunTime: number = BOSS.stun;
  /** Đã vỡ vỏ. */
  second = false;
  /** Đập tay: tâm vòng trúng cách chân tượng chừng này mét. */
  ahead = SLAM.nearest;
  travelled = 0;

  private readonly before = new THREE.Vector3();
  private beforeFacing = 0;
  private rest = 0;
  private waveRest = 0;
  private last: BossMoveName | null = null;
  private repeats = 0;
  private news: BossNews[] = [];

  constructor(private readonly random: () => number) { this.reset(); }

  get alive() { return this.state !== "dying" && this.state !== "gone"; }
  get solid() { return this.alive; }
  /** Đang trong trận. */
  get active() { return this.alive && this.state !== "asleep"; }
  get armor() {
    if (!this.active || this.state === "rising" || this.state === "breaking") return 0;
    return this.state === "stunned" ? 1 : BOSS.armor[this.phase];
  }
  get phase() { return this.second ? 1 : 0; }
  /** Thời gian báo hiệu của đòn đang chọn, ở giai đoạn hiện tại. */
  get windup() {
    const { windup } = BOSS.moves[this.move];
    return this.second ? Math.max(BOSS.second.least, windup * BOSS.second.windup) : windup;
  }
  get aimLocked() { return this.state === "windup" && this.time >= this.windup - BOSS.moves[this.move].lockAim; }

  reset() {
    this.position.set(DUEL.home.x, DUEL.floor, DUEL.home.z);
    this.before.copy(this.position);
    this.facing = this.beforeFacing = DUEL.home.facing;
    this.hp = BOSS.hp;
    this.marks.clear();
    this.burn.left = this.weak.left = this.blind = this.dazed = this.slow = this.flash = this.cracks = this.repeats = 0;
    this.second = false;
    this.last = null;
    this.rest = 0.6;
    this.waveRest = 5;
    this.news.length = 0;
    this.enter("asleep");
  }

  /** Đã hạ từ trước (nạp bản lưu). */
  finish() { this.reset(); this.hp = 0; this.enter("gone"); }

  settle() { this.before.copy(this.position); this.beforeFacing = this.facing; }
  renderPosition(alpha: number, target: THREE.Vector3) { return target.lerpVectors(this.before, this.position, alpha); }
  renderFacing(alpha: number) { return this.beforeFacing + angleDelta(this.beforeFacing, this.facing) * alpha; }

  /** Không gì đẩy được pho tượng. */
  nudge() {}

  hit(damage: number, _x: number, _z: number, _push: number, { quiet = false, daze = 0 }: HitOptions = {}): boolean {
    if (this.armor === 0) return false;
    if (!quiet) this.flash = 1;
    this.dazed = Math.max(this.dazed, daze);
    const half = BOSS.hp * BOSS.second.at;
    // Dừng đúng ở nửa máu: đòn mạnh tới đâu cũng không nhảy cóc qua giai đoạn 2.
    this.hp = Math.max(this.second ? 0 : half, this.hp - damage);
    if (!this.second && this.hp <= half) {
      this.second = true;
      this.cracks = 0;
      this.burn.left = 0;
      this.enter("breaking");
      this.news.push("break");
    } else if (this.hp <= 0) {
      this.enter("dying");
      this.news.push("down");
      return true;
    }
    return false;
  }

  crack(count: number) {
    if (this.armor === 0 || this.state === "stunned") return;
    const whole = Math.floor(this.cracks);
    // Phản ứng phá giáp nhanh thì trùm nghỉ mang dấu một lúc, để không bị choáng liên tục.
    if (count >= 1) this.marks.clear(BOSS.markRest);
    this.cracks = Math.min(BOSS.cracks, this.cracks + count);
    this.news.push(Math.floor(this.cracks) > whole ? "crack" : "chip");
    if (this.cracks < BOSS.cracks) return;
    this.stunTime = count >= 1 ? BOSS.stun : BOSS.worn;
    this.enter("stunned");
    this.news.push("stun");
  }

  /** Đòn tay đang ra có trúng chỗ này không. */
  reaches(spot: THREE.Vector3, radius: number) {
    return this.move === "slam" ? inShape({ kind: "circle", reach: SLAM.reach, ahead: this.ahead }, this.position, this.facing, spot, radius)
      : this.move === "sweep" && inShape(SWEEP, this.position, this.facing, spot, radius);
  }

  step(dt: number, view: BossView) {
    this.settle();
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 7);
    this.marks.step(dt);
    this.rest = Math.max(0, this.rest - dt);
    this.waveRest = Math.max(0, this.waveRest - dt);
    this.dazed = Math.max(0, this.dazed - dt);
    this.blind = Math.max(0, this.blind - dt);
    // Việc xảy ra giữa hai bước (trúng đòn, nứt giáp) được báo ở đây, theo đúng thứ tự.
    for (const what of this.news.splice(0)) view.news(what);

    const { position, state } = this, dx = view.player.x - position.x, dz = view.player.z - position.z, far = Math.hypot(dx, dz);
    let face: number | null = null;
    if (state === "asleep") {
      const away = Math.hypot(view.player.x - DUEL.center.x, view.player.z - DUEL.center.z);
      if (view.open && Math.min(far, away) < BOSS.sight && Math.abs(view.player.y - position.y) < 3) { this.enter("rising"); view.news("wake"); }
    } else if (state === "rising") {
      if (this.time >= BOSS.rise) this.enter("walk");
    } else if (state === "walk" && this.dazed <= 0) {
      face = Math.atan2(dx, dz);
      const speed = BOSS.speed * (this.second ? BOSS.second.speed : 1) * (1 - this.slow * 0.5);
      if (view.open && far > BOSS.stopAt) this.walk((dx / far) * speed * dt, (dz / far) * speed * dt);
      if (view.open && this.rest <= 0 && Math.abs(angleDelta(this.facing, face)) < 0.6 && this.choose(far)) { this.enter("windup"); view.news("windup"); }
    } else if (state === "windup") {
      // Mù thì đòn chốt hướng ngay từ lúc vung.
      if (!this.aimLocked && (this.blind <= 0 || this.time <= dt * 1.5)) {
        face = Math.atan2(dx, dz);
        this.ahead = clamp(far, SLAM.nearest, SLAM.farthest);
      }
      if (this.time >= this.windup) { this.enter("recover"); view.news("strike"); }
    } else if (state === "recover") {
      if (this.time >= BOSS.moves[this.move].recover * (this.second ? 0.8 : 1)) this.pause();
    } else if (state === "stunned") {
      if (this.time >= this.stunTime) { this.cracks = 0; this.pause(); view.news("mend"); }
    } else if (state === "breaking") {
      if (this.time >= BOSS.second.breaking) { this.pause(); view.news("second"); }
    } else if (state === "dying" && this.time >= BOSS.dying) this.enter("gone");
    if (face !== null) this.facing += angleDelta(this.facing, face) * smooth(BOSS.turnRate * (this.second ? 1.25 : 1), dt);
  }

  private enter(state: BossState) { this.state = state; this.time = 0; }

  private pause() {
    const [low, high] = BOSS.rest[this.phase];
    this.rest = low + (high - low) * this.random();
    this.enter("walk");
  }

  private walk(x: number, z: number) {
    const { position } = this, { center, roam } = DUEL;
    position.x += x;
    position.z += z;
    const ox = position.x - center.x, oz = position.z - center.z, out = Math.hypot(ox, oz);
    if (out > roam) { position.x = center.x + (ox / out) * roam; position.z = center.z + (oz / out) * roam; }
    this.travelled += Math.hypot(x, z);
  }

  /** Chọn đòn hợp khoảng cách. Không ra một đòn quá hai lần liền. */
  private choose(far: number): boolean {
    const fits = (Object.keys(BOSS.moves) as BossMoveName[]).filter(name => {
      const { from, to } = BOSS.moves[name];
      return far >= from && far <= to && !(name === "wave" && this.waveRest > 0) && !(name === this.last && this.repeats >= 2);
    });
    if (!fits.length) return false;
    let left = this.random() * fits.reduce((sum, name) => sum + BOSS.moves[name].weight, 0);
    this.move = fits.find(name => (left -= BOSS.moves[name].weight) <= 0) ?? fits[0];
    this.repeats = this.move === this.last ? this.repeats + 1 : 1;
    this.last = this.move;
    if (this.move === "wave") this.waveRest = WAVE.every[this.phase];
    return true;
  }
}
