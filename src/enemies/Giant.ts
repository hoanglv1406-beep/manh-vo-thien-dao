import * as THREE from "three";
import { Marks } from "../combat/Elements";
import type { Burn, HitOptions, Weak } from "../combat/Target";
import { angleDelta, smooth } from "../core/random";
import type { GiantSpec, Yard } from "../data/boss";
import type { Chief } from "./Fight";

/** Trạng thái và tin báo mà trùm nào cũng có. Trùm nào có thêm thì ghi vào hai tham số Extra, More của Giant. */
export type GiantState = "asleep" | "rising" | "walk" | "windup" | "recover" | "stunned" | "breaking" | "dying";
export type GiantNews = "wake" | "windup" | /** Nứt thêm một phần, chưa đủ một vết. */ "chip" | "crack" | "stun" | "mend" | "break" | "second" | "down";

export interface GiantView<News> {
  player: THREE.Vector3;
  /** Người chơi còn đứng được để đánh. */
  open: boolean;
  news(what: News): void;
}
/** Từ trùm tới người chơi. */
export interface Way { dx: number; dz: number; far: number }

/**
 * Phần chung của mọi trùm: thức dậy, đi, chọn đòn, báo hiệu, giáp, vết nứt, choáng, giai đoạn 2, gục.
 * Số nằm trong GiantSpec, sân nằm trong Yard. Trùm mới chỉ viết đòn riêng: strike, và khi cần thì aim, approach, own.
 * Đi trên sân phẳng nên không cần va chạm. Không đụng tới hình ảnh.
 */
export abstract class Giant<Move extends string, Extra extends string = never, More extends string = never> implements Chief {
  readonly level: number;
  readonly position = new THREE.Vector3();
  readonly marks = new Marks();
  readonly heavy = true;
  readonly airborne = false;
  state: GiantState | Extra = "asleep";
  time = 0;
  facing = 0;
  hp: number;
  slow = 0;
  blind = 0;
  flash = 0;
  burn: Burn = { left: 0, damage: 0, next: 0, time: 0, spread: 0, hops: 0 };
  weak: Weak = { left: 0, more: 0, by: "clay" };
  /** Còn chừng này giây không ra đòn mới. */
  dazed = 0;
  /** Đòn đang vung hoặc vừa đánh. */
  move: Move;
  /** Số vết nứt trên giáp, có thể lẻ tới phần tư vết. */
  cracks = 0;
  /** Lần choáng này dài bao nhiêu giây. */
  stunTime: number;
  /** Đã qua giai đoạn 2. */
  second = false;
  travelled = 0;

  private readonly before = new THREE.Vector3();
  private beforeFacing = 0;
  private rest = 0;
  private waveRest = 0;
  private last: Move | null = null;
  private repeats = 0;
  private news: (GiantNews | More)[] = [];

  constructor(readonly spec: GiantSpec<Move>, protected readonly yard: Yard, private readonly random: () => number) {
    this.level = spec.level;
    this.hp = spec.hp;
    this.stunTime = spec.stun;
    [this.move] = Object.keys(spec.moves) as Move[];
    this.reset();
  }

  get alive() { return this.state !== "dying"; }
  get solid() { return this.alive; }
  /** Đang trong trận. */
  get active() { return this.alive && this.state !== "asleep"; }
  get armor() {
    if (!this.active || this.state === "rising" || this.state === "breaking") return 0;
    return this.state === "stunned" ? 1 : this.spec.armor[this.phase];
  }
  get phase() { return this.second ? 1 : 0; }
  /** Thời gian báo hiệu của đòn đang chọn, ở giai đoạn hiện tại. */
  get windup() {
    const { moves, second: { windup = 1, least = 0 } } = this.spec, base = moves[this.move].windup;
    return this.second ? Math.max(least, base * windup) : base;
  }
  get aimLocked() { return this.state === "windup" && this.time >= this.windup - this.spec.moves[this.move].lockAim; }

  reset() {
    this.place(this.yard.home);
    this.hp = this.spec.hp;
    this.marks.clear();
    this.burn.left = this.weak.left = this.blind = this.dazed = this.slow = this.flash = this.cracks = this.repeats = 0;
    this.second = false;
    this.last = null;
    this.rest = 0.6;
    this.waveRest = this.spec.wave.first;
    this.news.length = 0;
    this.enter("asleep");
  }
  /** Đã hạ từ trước (nạp bản lưu). */
  abstract finish(): void;

  settle() { this.before.copy(this.position); this.beforeFacing = this.facing; }
  renderPosition(alpha: number, target: THREE.Vector3) { return target.lerpVectors(this.before, this.position, alpha); }
  renderFacing(alpha: number) { return this.beforeFacing + angleDelta(this.beforeFacing, this.facing) * alpha; }

  /** Không gì đẩy được trùm. */
  nudge() {}

  hit(damage: number, _x: number, _z: number, _push: number, { quiet = false, daze = 0 }: HitOptions = {}): boolean {
    if (this.armor === 0) return false;
    if (!quiet) this.flash = 1;
    this.dazed = Math.max(this.dazed, daze);
    const half = this.spec.hp * this.spec.second.at;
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
    const { spec } = this, whole = Math.floor(this.cracks);
    // Phản ứng phá giáp nhanh thì trùm nghỉ mang dấu một lúc, để không bị choáng liên tục.
    if (count >= 1) this.marks.clear(spec.markRest);
    this.cracks = Math.min(spec.cracks, this.cracks + count);
    this.news.push(Math.floor(this.cracks) > whole ? "crack" : "chip");
    if (this.cracks >= spec.cracks) this.stagger(count >= 1 ? spec.stun : spec.worn);
  }

  /** Choáng: vì vỡ giáp, hoặc vì lý do riêng của từng trùm. */
  stagger(seconds: number) {
    this.stunTime = seconds;
    this.enter("stunned");
    this.news.push("stun");
  }

  step(dt: number, view: GiantView<GiantNews | More>) {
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

    const { position, state, spec, yard: { center } } = this, { player, open } = view, dx = player.x - position.x, dz = player.z - position.z, far = Math.hypot(dx, dz) || 0.01, way = { dx, dz, far };
    let face: number | null = null, turn = spec.turnRate * (this.second ? spec.second.turn : 1);
    if (state === "asleep") {
      const away = Math.hypot(player.x - center.x, player.z - center.z);
      if (open && Math.min(far, away) < spec.sight && Math.abs(player.y - position.y) < 3) { this.enter("rising"); view.news("wake"); }
    } else if (state === "rising") {
      if (this.time >= spec.rise) this.enter("walk");
    } else if (state === "walk") {
      if (this.dazed <= 0) {
        face = Math.atan2(dx, dz);
        if (open) this.approach(way, spec.speed * (this.second ? spec.second.speed : 1) * (1 - this.slow * 0.5) * dt, player);
        if (open && this.rest <= 0 && Math.abs(angleDelta(this.facing, face)) < 0.6 && this.choose(far)) { this.enter("windup"); view.news("windup"); }
      }
    } else if (state === "windup") {
      // Mù thì đòn chốt hướng ngay từ lúc vung.
      if (!this.aimLocked && (this.blind <= 0 || this.time <= dt * 1.5)) { face = Math.atan2(dx, dz); turn = spec.aimTurn ?? turn; this.aim(far); }
      if (this.time >= this.windup) this.strike(view);
    } else if (state === "recover") {
      if (this.time >= spec.moves[this.move].recover * (this.second ? 0.8 : 1)) this.pause();
    } else if (state === "stunned") {
      // Choáng mà giáp chưa vỡ (trâu húc cột) thì những vết đã nứt vẫn còn.
      if (this.time >= this.stunTime) { if (this.cracks >= spec.cracks) this.cracks = 0; this.pause(); view.news("mend"); }
    } else if (state === "breaking") {
      if (this.time >= spec.second.breaking) { this.pause(); view.news("second"); }
    } else face = this.own(dt, view);
    if (face !== null) this.facing += angleDelta(this.facing, face) * smooth(turn, dt);
  }

  // --- Phần riêng của từng trùm ---

  /** Hết báo hiệu: ra đòn đang chọn, đổi trạng thái và báo tin. */
  protected abstract strike(view: GiantView<GiantNews | More>): void;
  /** Đang báo hiệu và còn đuổi theo người chơi. */
  protected aim(_far: number) {}
  /** Trạng thái riêng, kể cả "dying". Trả về hướng muốn quay về. */
  protected abstract own(dt: number, view: GiantView<GiantNews | More>): number | null;
  /** Đi về phía người chơi một đoạn dài gone. */
  protected approach({ dx, dz, far }: Way, gone: number, _player: THREE.Vector3) {
    if (far > this.spec.stopAt) this.walk((dx / far) * gone, (dz / far) * gone);
  }

  protected enter(state: GiantState | Extra) { this.state = state; this.time = 0; }

  protected place({ x, z, facing }: { x: number; z: number; facing: number }) {
    this.position.set(x, this.yard.floor, z);
    this.facing = facing;
    this.settle();
  }

  /** Đi một đoạn, không ra quá most mét tính từ tâm sân. */
  protected walk(x: number, z: number, most = this.yard.roam) {
    const { position, yard: { center } } = this;
    position.x += x;
    position.z += z;
    const ox = position.x - center.x, oz = position.z - center.z, out = Math.hypot(ox, oz);
    // Đang đứng ngoài tầm (trâu vừa húc xong) thì chỉ không cho ra xa thêm.
    const limit = Math.max(most, Math.hypot(ox - x, oz - z));
    if (out > limit) { position.x = center.x + (ox / out) * limit; position.z = center.z + (oz / out) * limit; }
    this.travelled += Math.hypot(x, z);
  }

  private pause() {
    const [low, high] = this.spec.rest[this.phase];
    this.rest = low + (high - low) * this.random();
    this.enter("walk");
  }

  /** Chọn đòn hợp khoảng cách. Không ra một đòn quá hai lần liền. */
  private choose(far: number): boolean {
    const { moves, wave } = this.spec;
    const fits = (Object.keys(moves) as Move[]).filter(name => {
      const { from, to } = moves[name];
      return far >= from && far <= to && !(name === wave.move && this.waveRest > 0) && !(name === this.last && this.repeats >= 2);
    });
    if (!fits.length) return false;
    let left = this.random() * fits.reduce((sum, name) => sum + moves[name].weight, 0);
    this.move = fits.find(name => (left -= moves[name].weight) <= 0) ?? fits[0];
    this.repeats = this.move === this.last ? this.repeats + 1 : 1;
    this.last = this.move;
    if (this.move === wave.move) this.waveRest = wave.every[this.phase];
    return true;
  }
}
