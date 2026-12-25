import * as THREE from "three";
import { Capsule } from "three/addons/math/Capsule.js";
import { Marks } from "../combat/Elements";
import type { Burn, HitOptions, Target, Weak } from "../combat/Target";
import { angleDelta, smooth } from "../core/random";
import { FOE_RULES as RULES, foeAt, type FoeKind, type FoeSpec } from "../data/enemies";
import type { WaterSource } from "../player/PlayerController";
import type { CollisionWorld, Contacts } from "../world/Collision";

export type FoeState = "idle" | "alert" | "chase" | "windup" | "recover" | "home" | "tossed" | "stunned" | "dying" | "dead";

export interface FoeView {
  /** Bàn chân người chơi, và có đánh được không (chưa gục, chưa đang hồi sinh). */
  player: THREE.Vector3;
  open: boolean;
  /** Xin lượt ra đòn. Cả trại chỉ có vài lượt cùng lúc. */
  takeTurn(foe: Enemy): boolean;
  /** Hồ sâu: địch không bơi, nên không bước xuống. */
  water?: WaterSource;
  /** Đòn vừa ra: cận chiến thì xét trúng, bắn xa thì tạo cầu tro. */
  strike(foe: Enemy): void;
}

const DOWN = new THREE.Vector3(0, -1, 0);
const probe = new THREE.Vector3(), shift = new THREE.Vector3();
const contacts: Contacts = { walkable: false, wall: false };

/** Một con địch: luật di chuyển và ra đòn. Không đụng tới hình ảnh. */
export class Enemy implements Target {
  readonly spec: FoeSpec;
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  readonly marks = new Marks();
  state: FoeState = "idle";
  /** Thời gian đã ở trong trạng thái này. */
  time = 0;
  facing: number;
  hp: number;
  /** Phần tốc độ bị giảm, đặt lại mỗi bước bởi các vùng làm chậm. */
  slow = 0;
  blind = 0;
  /** Chớp trắng khi trúng đòn, 1 về 0. */
  flash = 0;
  flinch = 0;
  burn: Burn = { left: 0, damage: 0, next: 0, time: 0, spread: 0, hops: 0 };
  weak: Weak = { left: 0, more: 0, by: "clay" };
  /** Quãng đường đã nhảy, để vẽ nhịp nhảy. */
  travelled = 0;

  /** Vết nứt trên mai, và còn bao lâu mai mọc lại. */
  private cracks = 0;
  bare = 0;
  private water?: WaterSource;
  private readonly capsule: Capsule;
  private readonly before = new THREE.Vector3();
  private beforeFacing: number;
  private readonly home: THREE.Vector3;
  private readonly homeFacing: number;
  private rest = 0;
  private stun = 0;
  private strafe = 1;
  private grounded = true;

  constructor(readonly kind: FoeKind, home: THREE.Vector3, facing: number, private readonly world: CollisionWorld, private readonly random: () => number, readonly level = 1) {
    this.spec = foeAt(kind, level);
    this.home = home.clone();
    this.facing = this.beforeFacing = this.homeFacing = facing;
    this.hp = this.spec.hp;
    this.capsule = new Capsule(new THREE.Vector3(), new THREE.Vector3(), this.spec.radius);
    this.reset();
  }

  get alive() { return this.state !== "dying" && this.state !== "dead"; }
  get airborne() { return this.state === "tossed"; }
  get hidden() { return this.state === "idle" && this.spec.ambush !== undefined; }
  /** Mai đang che phía trước. */
  get shelled() { return this.spec.shell !== undefined && this.bare <= 0; }
  through(x: number, z: number) {
    const { shell } = this.spec;
    if (!shell || this.bare > 0 || (!x && !z)) return 1;
    return Math.abs(angleDelta(this.facing, Math.atan2(-x, -z))) < shell.angle ? shell.share : 1;
  }
  /** Mai nứt thêm chừng này vết. Trả về true nếu vừa vỡ. */
  crack(count: number) {
    const { shell } = this.spec;
    if (!shell || this.bare > 0 || !this.alive) return false;
    this.cracks += count;
    if (this.cracks < 0.999) return false;
    this.cracks = 0;
    this.bare = shell.open;
    return true;
  }
  get awake() { return this.alive && this.state !== "idle" && this.state !== "home"; }
  /** Hướng đòn đã chốt: né lúc này thì đòn không đuổi theo nữa. */
  get aimLocked() { return this.state === "windup" && this.time >= this.spec.windup - this.spec.lockAim; }

  reset() {
    this.place(this.home);
    this.before.copy(this.position);
    this.velocity.set(0, 0, 0);
    this.facing = this.beforeFacing = this.homeFacing;
    this.hp = this.spec.hp;
    this.marks.clear();
    this.burn.left = this.weak.left = this.blind = this.slow = this.flash = this.flinch = this.stun = this.cracks = this.bare = 0;
    this.rest = this.nextRest() * 0.5;
    this.enter("idle");
  }

  /** Hiện ra ở chỗ mới và lao vào đánh ngay. Chỗ này thành nhà của nó. */
  appear(at: THREE.Vector3) {
    this.home.copy(at);
    this.reset();
    this.enter("alert");
  }
  /** Tan đi. now: biến mất luôn, không có đoạn ngã xuống. */
  vanish(now = false) {
    if (now) { this.reset(); this.hp = 0; this.enter("dead"); } else if (this.alive) { this.hp = 0; this.enter("dying"); }
  }

  renderPosition(alpha: number, target: THREE.Vector3) { return target.lerpVectors(this.before, this.position, alpha); }
  renderFacing(alpha: number) { return this.beforeFacing + angleDelta(this.beforeFacing, this.facing) * alpha; }
  settle() { this.before.copy(this.position); this.beforeFacing = this.facing; }

  wake() { if (this.state === "idle" || this.state === "home") this.enter("alert"); }

  /** Trúng đòn. (x, z) là hướng đẩy, dài 1. Trả về true nếu con này vừa chết. */
  hit(damage: number, x: number, z: number, push: number, { lift = 0, stagger = false, stun = 0, quiet = false }: HitOptions = {}): boolean {
    if (!this.alive) return false;
    // Bù nhìn giả bị đánh trước: lộ ra và choáng.
    if (this.hidden) stun = Math.max(stun, this.spec.ambush!.stun);
    this.hp = Math.max(0, this.hp - damage);
    this.wake();
    if (!quiet) {
      this.flash = 1;
      // Đang vung đòn thì chỉ đòn nặng mới ngắt được, nên không đè chết địch bằng đòn nhanh.
      if (lift > 0) {
        this.velocity.set(x * push, lift, z * push);
        this.grounded = false;
        this.stun = stun;
        this.enter("tossed");
      } else if (this.state === "tossed") {
        this.velocity.x += x * push * 0.4;
        this.velocity.z += z * push * 0.4;
      } else {
        if (stun > 0) { this.stun = stun; this.enter("stunned"); }
        if (this.state !== "windup" || stagger) {
          this.velocity.x = x * push;
          this.velocity.z = z * push;
          this.flinch = RULES.flinch * (stagger ? 1.6 : 1);
        }
        if (stagger && this.state === "windup") { this.enter("chase"); this.rest = this.nextRest() * 0.6; }
      }
    }
    if (this.hp > 0) return false;
    this.enter("dying");
    return true;
  }

  step(dt: number, view: FoeView) {
    this.settle();
    this.time += dt;
    this.water = view.water;
    this.bare = Math.max(0, this.bare - dt);
    this.flash = Math.max(0, this.flash - dt * 7);
    if (this.state === "dead") return;
    if (this.state === "dying") { if (this.time >= RULES.dying) this.enter("dead"); this.fall(dt); return; }
    this.marks.step(dt);
    this.rest = Math.max(0, this.rest - dt);
    this.flinch = Math.max(0, this.flinch - dt);
    this.blind = Math.max(0, this.blind - dt);

    const { spec, position } = this;
    const dx = view.player.x - position.x, dz = view.player.z - position.z, far = Math.hypot(dx, dz);
    const pace = spec.speed * (1 - this.slow);
    let goX = 0, goZ = 0, speed = 0, face: number | null = null;

    if (this.state === "tossed") {
      this.fall(dt);
      if (this.grounded && this.time > 0.1) this.enter(this.stun > 0 ? "stunned" : "chase");
      return;
    }
    if (this.state === "stunned") {
      if (this.time >= this.stun) { this.stun = 0; this.enter("chase"); }
    } else if (this.state === "alert") {
      face = Math.atan2(dx, dz);
      if (this.time >= RULES.alert) this.enter("chase");
    } else if (this.state === "home") {
      const hx = this.home.x - position.x, hz = this.home.z - position.z, left = Math.hypot(hx, hz);
      // Bị kẹt trên đường về thì đặt thẳng về chỗ cũ.
      if (this.time > 14) { this.reset(); return; }
      if (left < 0.4) { this.hp = spec.hp; this.enter("idle"); } else { goX = hx / left; goZ = hz / left; speed = spec.speed; face = Math.atan2(goX, goZ); }
    } else if (this.state === "chase") {
      if (!view.open) this.enter("home");
      else if (this.flinch <= 0) {
        face = Math.atan2(dx, dz);
        const nx = dx / Math.max(0.01, far), nz = dz / Math.max(0.01, far), ready = this.rest <= 0;
        const outer = ready ? spec.far : Math.max(spec.far, RULES.waitAt);
        if (far > outer) { goX = nx; goZ = nz; speed = pace; }
        else if (far < Math.max(spec.near, ready ? 0 : 2.4)) { goX = -nx; goZ = -nz; speed = pace * 0.75; }
        else if (!ready) { goX = -nz * this.strafe; goZ = nx * this.strafe; speed = pace * 0.4; }
        const facingIt = Math.abs(angleDelta(this.facing, face)) < 0.5;
        if (ready && this.blind <= 0 && facingIt && far <= spec.strikeFrom && Math.abs(view.player.y - position.y) < 2.6 && view.takeTurn(this)) this.enter("windup");
      }
    } else if (this.state === "windup") {
      if (!this.aimLocked) { if (this.blind <= 0) face = Math.atan2(dx, dz); }
      else if (spec.arc) { goX = Math.sin(this.facing); goZ = Math.cos(this.facing); speed = spec.arc.lunge / spec.lockAim; }
      if (this.time >= spec.windup) {
        view.strike(this);
        // Bị đỡ đúng lúc thì đã khựng lại ngay trong strike.
        if (this.state === "windup") this.enter("recover");
      }
    } else if (this.state === "recover" && this.time >= spec.recover) {
      this.rest = this.nextRest();
      this.strafe = this.random() < 0.5 ? -1 : 1;
      this.enter("chase");
    }

    if (face !== null) this.facing += angleDelta(this.facing, face) * smooth(spec.turnRate, dt);
    if (this.flinch > 0) speed = 0;
    if (speed > 0 && !this.groundAhead(goX, goZ)) { speed = 0; this.strafe *= -1; }
    const grip = smooth(this.flinch > 0 ? 7 : 11, dt);
    this.velocity.x += (goX * speed - this.velocity.x) * grip;
    this.velocity.z += (goZ * speed - this.velocity.z) * grip;
    this.fall(dt);
  }

  /** Dời ngang để không chồng lên người khác, vẫn không xuyên tường. */
  nudge(x: number, z: number) {
    this.capsule.translate(shift.set(x, 0, z));
    this.world.resolve(this.capsule, null, true, contacts);
    this.read();
  }

  enter(state: FoeState) { this.state = state; this.time = 0; }

  private nextRest() { const [low, high] = this.spec.rest; return low + (high - low) * this.random(); }

  private groundAhead(x: number, z: number) {
    probe.set(this.position.x + x * RULES.edge, this.position.y + 0.8, this.position.z + z * RULES.edge);
    const far = this.world.solidRay(probe, DOWN, 2.2);
    return far >= 0 && (this.water?.surface(probe.x, probe.z) ?? -1000) - (probe.y - far) < RULES.wade;
  }

  private fall(dt: number) {
    if (this.state !== "tossed" && this.state !== "dying") this.velocity.y = Math.min(this.velocity.y, 0);
    this.velocity.y -= RULES.gravity * dt;
    const parts = Math.max(1, Math.ceil((this.velocity.length() * dt) / (this.spec.radius * 0.4)));
    let walkable = false;
    for (let part = 0; part < parts; part += 1) {
      this.capsule.translate(shift.copy(this.velocity).multiplyScalar(dt / parts));
      this.world.resolve(this.capsule, this.velocity, this.grounded, contacts);
      walkable ||= contacts.walkable;
    }
    this.grounded = walkable;
    if (walkable && this.state === "tossed") { this.velocity.x *= 0.8; this.velocity.z *= 0.8; }
    const { x, z } = this.position;
    this.read();
    this.travelled += Math.hypot(this.position.x - x, this.position.z - z);
    if (this.position.y < RULES.fallY && this.alive) { this.hp = 0; this.enter("dead"); }
  }

  private read() { this.position.copy(this.capsule.start).y -= this.spec.radius; }

  private place(feet: THREE.Vector3) {
    this.capsule.start.set(feet.x, feet.y + this.spec.radius, feet.z);
    this.capsule.end.set(feet.x, feet.y + this.spec.height - this.spec.radius, feet.z);
    this.read();
  }
}
