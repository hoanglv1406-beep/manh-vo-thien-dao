import * as THREE from "three";
import { Capsule } from "three/addons/math/Capsule.js";
import { angleDelta, smooth } from "../core/random";
import { PLAYER } from "../data/player";
import type { CollisionWorld, Contacts } from "../world/Collision";
import { Stamina } from "./Stamina";

export type PlayerState = "ground" | "air" | "climb" | "glide" | "swim";

export interface PlayerInput {
  /** -1..1: phải và tới trước, theo góc nhìn. */
  readonly x: number;
  readonly y: number;
  readonly jumpHeld: boolean;
  /** true đúng một lần cho mỗi lần bấm nhảy. */
  takeJumpPress(): boolean;
}

/** Cột gió: trong hình trụ này diều được nâng lên. */
export interface Updraft { x: number; z: number; radius: number; bottom: number; top: number; lift: number }

/** Nước sâu trong thế giới: độ cao mặt nước tại một điểm, null là không có hồ ở đó. */
export interface WaterSource { surface(x: number, z: number): number | null }

/** Đòn đánh, cú né hay cú bị hất đang điều khiển người chơi thay cho phím đi. */
export interface Drive {
  x: number;
  z: number;
  /** Hướng phải quay về, null thì giữ nguyên. */
  facing: number | null;
  /** Đang bận: bỏ qua phím nhảy. */
  holdJump: boolean;
}

export interface PlayerOptions {
  world: CollisionWorld;
  spawn: THREE.Vector3;
  facing?: number;
  /** Rơi thấp hơn độ cao này thì hồi sinh. */
  killY: number;
  updrafts?: readonly Updraft[];
  water?: WaterSource;
  onRespawn?: () => void;
  /** Vừa tiếp đất, kèm tốc độ rơi (m/s). */
  onLand?: (speed: number) => void;
}

const { body: BODY, move: MOVE, jump: JUMP, climb: CLIMB, glide: GLIDE, swim: SWIM, stamina: COST, respawn: RESPAWN } = PLAYER;
/** Dịch chuyển: dò từng đoạn, bước qua được bậc cao và chỗ hụt thấp chừng này mét. Gặp mép thì lùi lại vài đoạn. */
const BLINK = { stride: 0.25, step: 0.3, drop: 0.5, back: 2 };
const JUMP_SPEED = Math.sqrt(2 * JUMP.gravity * JUMP.height);
const DOWN = new THREE.Vector3(0, -1, 0);

/** Di chuyển của Lam. Không đụng tới DOM hay hình ảnh, nên test chạy được không cần trình duyệt. */
export class PlayerController {
  readonly stamina = new Stamina();
  readonly velocity = new THREE.Vector3();
  /** Pháp tuyến vách đang bám, hướng ra ngoài. */
  readonly wallNormal = new THREE.Vector3(0, 0, 1);
  /** Hướng leo hiện tại trên mặt vách: x ngang, y lên. Dùng cho chuyển động tay chân. */
  readonly climbMove = new THREE.Vector2();
  state: PlayerState = "ground";
  facing: number;
  respawns = 0;
  /** Khác null thì phím đi không có tác dụng. Chỉ dùng trên đất và trên không, khi leo và lượn thì bỏ qua. */
  drive: Drive | null = null;
  /** Phần tốc độ chạy còn lại, dưới 1 khi lội bùn. Né và lao theo đòn đi qua drive nên không bị chậm. */
  pace = 1;
  /** 0 khi không trèo lên mép, còn lại là tiến độ 0..1. */
  mantle = 0;

  private readonly world: CollisionWorld;
  private readonly options: PlayerOptions;
  private readonly capsule = new Capsule(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), BODY.radius);
  private readonly feet = new THREE.Vector3();
  private readonly before = new THREE.Vector3();
  private beforeFacing: number;
  private readonly safe = new THREE.Vector3();
  private safeFacing: number;

  private coyote = 0;
  private jumpBuffer = 0;
  private airPress = false;
  private airTime = 0;
  private fallTime = 0;
  private climbCooldown = 0;
  private boost = 0;
  private safeTimer = 0;
  private hold = 0;
  private readonly mantleFrom = new THREE.Vector3();
  private readonly mantleTo = new THREE.Vector3();

  /** Hướng người chơi đang muốn đi trên mặt bằng, dài tối đa 1. */
  readonly wish = new THREE.Vector3();
  // Bộ nhớ dùng lại, để mỗi bước không sinh rác.
  private readonly contacts: Contacts = { walkable: false, wall: false };
  private readonly probe = new Capsule(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), BODY.radius);
  private readonly origin = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly shift = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly climbUp = new THREE.Vector3();

  constructor(options: PlayerOptions) {
    this.options = options;
    this.world = options.world;
    this.facing = this.beforeFacing = this.safeFacing = options.facing ?? Math.PI;
    this.teleport(options.spawn, this.facing);
  }

  /** Vị trí bàn chân. */
  get position(): THREE.Vector3 {
    return this.feet.copy(this.capsule.start).setY(this.capsule.start.y - BODY.radius);
  }

  /** Vị trí nội suy giữa hai bước luật. Thiếu nó, màn hình 120 hay 144 Hz sẽ thấy giật. */
  renderPosition(alpha: number, target: THREE.Vector3) {
    return target.lerpVectors(this.before, this.position, alpha);
  }
  renderFacing(alpha: number) {
    return this.beforeFacing + angleDelta(this.beforeFacing, this.facing) * alpha;
  }

  /** Chỗ đứng được gần nhất, để lưu game: đang đứng trên đất thì là chỗ này, đang bay hay leo thì là chỗ an toàn vừa qua. */
  get restingPlace() {
    return this.state === "ground" ? { point: this.position.clone(), facing: this.facing } : { point: this.safe.clone(), facing: this.safeFacing };
  }

  /** Đứng hình: bỏ đoạn nội suy đang dở, nếu không khung hình sẽ chạy tới chạy lui giữa hai bước luật. */
  settle() {
    this.before.copy(this.position);
    this.beforeFacing = this.facing;
  }

  /** Đặt Lam vào chỗ mới ngay lập tức. Chỗ đó cũng thành chỗ hồi sinh. */
  teleport(point: THREE.Vector3, facing = this.facing) {
    this.place(this.capsule, point);
    this.before.copy(point);
    this.safe.copy(point);
    this.facing = this.beforeFacing = this.safeFacing = facing;
    this.velocity.set(0, 0, 0);
    this.state = "air";
    this.coyote = this.jumpBuffer = this.airTime = this.fallTime = 0;
    this.climbCooldown = this.boost = this.mantle = this.safeTimer = 0;
    this.airPress = false;
    this.climbMove.set(0, 0);
  }

  /**
   * Hiện ra ở chỗ khác ngay lập tức, men theo mặt đất về phía một điểm: dừng trước tường, trước mép vực và chỗ dốc đứng.
   * Không đổi chỗ hồi sinh. Trả về quãng đường đã đi, 0 là không nhích được.
   */
  blink(to: { x: number; z: number }): number {
    const start = this.position.clone(), dx = to.x - start.x, dz = to.z - start.z, far = Math.hypot(dx, dz);
    if (far < 0.05 || this.state !== "ground") return 0;
    const steps = Math.ceil(far / BLINK.stride), x = dx / far, z = dz / far, path = [this.capsule.clone()];
    this.probe.copy(this.capsule);
    let gone = 0;
    for (let i = 0; i < steps; i += 1) {
      // Nhấc lên một chút để bước qua bậc thềm, rồi hạ xuống đúng mặt đất.
      this.probe.translate(this.shift.set(dx / steps, BLINK.step, dz / steps));
      this.world.resolve(this.probe, null, true, this.contacts);
      const along = (this.probe.start.x - start.x) * x + (this.probe.start.z - start.z) * z;
      if (along - gone < BLINK.stride * 0.3) break;
      const down = this.world.solidRay(this.origin.copy(this.probe.start), DOWN, BODY.radius + BLINK.step + BLINK.drop, this.normal);
      if (down < 0 || this.normal.y < MOVE.walkableNormalY) { path.length = Math.max(1, path.length - BLINK.back); break; }
      this.probe.translate(this.shift.set(0, BODY.radius - down, 0));
      gone = along;
      path.push(this.probe.clone());
    }
    this.capsule.copy(path[path.length - 1]);
    this.world.resolve(this.capsule, null, true, this.contacts);
    this.velocity.set(0, 0, 0);
    this.before.copy(this.position);
    return this.before.distanceTo(start);
  }

  /** Bị vật to đẩy ngang. Tường vẫn chặn. */
  nudge(x: number, z: number) {
    this.capsule.translate(this.shift.set(x, 0, z));
    this.world.resolve(this.capsule, null, true, this.contacts);
  }

  step(dt: number, input: PlayerInput, viewAngle: number) {
    this.before.copy(this.position);
    this.beforeFacing = this.facing;

    const sin = Math.sin(viewAngle), cos = Math.cos(viewAngle);
    this.wish.set(input.x * cos - input.y * sin, 0, -input.x * sin - input.y * cos);
    if (this.hold > 0) {
      this.hold -= dt;
      this.wish.set(0, 0, 0);
    }
    const drive = this.state === "ground" || this.state === "air" ? this.drive : null;
    if (drive) this.wish.set(0, 0, 0);
    if (input.takeJumpPress() && !drive?.holdJump) {
      this.jumpBuffer = JUMP.bufferTime;
      if (this.state === "air" && this.coyote <= 0) this.airPress = true;
    } else {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }
    this.climbCooldown = Math.max(0, this.climbCooldown - dt);

    if (this.options.water && this.mantle === 0) this.enterWater(this.options.water);

    if (this.state === "swim") this.stepSwim(dt, this.options.water!);
    else if (this.state === "ground") this.stepGround(dt);
    else if (this.state === "air") this.stepAir(dt, input);
    else if (this.state === "glide") this.stepGlide(dt, input);
    else this.stepClimb(dt, input);

    this.stamina.update(dt, this.state === "ground" || this.state === "swim");
    this.rememberSafePlace(dt);
    if (this.position.y < this.options.killY) this.respawn();
  }

  respawn() {
    // Quay lưng lại vực vừa rơi: camera đứng sau lưng nên "tới trước" là đi vào trong đảo.
    const at = this.position, x = this.safe.x - at.x, z = this.safe.z - at.z;
    this.teleport(this.safe.clone(), Math.hypot(x, z) > 0.5 ? Math.atan2(x, z) : this.safeFacing);
    this.hold = RESPAWN.holdTime;
    this.stamina.refill();
    this.respawns += 1;
    this.options.onRespawn?.();
  }

  // --- Nước ---

  /** Chân đã hổng khỏi đáy thì nổi lên bơi. Đang rơi hay lượn thì chỉ cần chạm nước mà bên dưới còn sâu. */
  private enterWater(water: WaterSource) {
    if (this.state === "swim" || (this.state === "air" && this.velocity.y > 0)) return;
    const at = this.position, surface = water.surface(at.x, at.z);
    if (surface === null) return;
    const depth = surface - at.y;
    if (depth <= SWIM.deep) {
      if (this.state === "ground" || depth < 0.3) return;
      this.origin.copy(at).y += 0.1;
      if (this.world.solidRay(this.origin, DOWN, SWIM.deep - depth + 0.1) >= 0) return;
    }
    this.state = "swim";
    this.jumpBuffer = this.coyote = this.airTime = this.fallTime = 0;
    this.airPress = false;
    this.climbMove.set(0, 0);
  }

  private stepSwim(dt: number, water: WaterSource) {
    const at = this.position, surface = water.surface(at.x, at.z);
    if (surface === null) { this.state = "air"; this.stepAirMove(dt); return; }
    this.steer(dt, SWIM.speed, SWIM.grip, SWIM.turnRate);
    // Bật khỏi mặt nước cao bằng nhảy từ đất, nên trèo được lên bè và bờ thấp.
    if (this.jumpBuffer > 0 && surface - at.y < SWIM.deep + 0.15) { this.jump(); this.stepAirMove(dt); return; }
    const want = THREE.MathUtils.clamp((surface - SWIM.float - at.y) * SWIM.lift, -SWIM.liftMost, SWIM.liftMost);
    this.velocity.y += (want - this.velocity.y) * smooth(SWIM.liftGrip, dt);
    this.move(dt, false);
    if (this.contacts.walkable && surface - this.position.y < SWIM.deep) this.land();
  }

  // --- Đất ---

  private stepGround(dt: number) {
    this.steer(dt, MOVE.runSpeed * this.pace, MOVE.groundGrip);
    if (this.jumpBuffer > 0) { this.jump(); this.stepAirMove(dt); return; }
    if (this.tryClimb()) return;

    this.velocity.y = 0;
    this.move(dt, true);
    if (!this.snapToGround()) {
      this.state = "air";
      this.coyote = JUMP.coyoteTime;
      this.airTime = this.fallTime = 0;
      this.airPress = false;
    }
  }

  private jump() {
    this.velocity.y = JUMP_SPEED;
    this.state = "air";
    this.jumpBuffer = this.coyote = this.airTime = this.fallTime = 0;
    this.airPress = false;
  }

  /**
   * Bám xuống sàn khi đi xuống dốc hay cầu thang, thay vì nảy từng bậc.
   * Hạ từng nấc nhỏ và dừng ở lần chạm đầu tiên: hạ một lần cả đoạn sẽ lún vào mép bậc rồi bị đẩy ngang ra.
   */
  private snapToGround(): boolean {
    this.probe.copy(this.capsule);
    const parts = Math.ceil(MOVE.snapDown / (BODY.radius * 0.2));
    for (let part = 0; part < parts; part += 1) {
      this.probe.translate(this.shift.set(0, -MOVE.snapDown / parts, 0));
      this.world.resolve(this.probe, null, true, this.contacts);
      if (!this.contacts.walkable) continue;
      this.capsule.copy(this.probe);
      return true;
    }
    return false;
  }

  // --- Trên không ---

  private stepAir(dt: number, input: PlayerInput) {
    if (this.coyote > 0) {
      this.coyote -= dt;
      if (this.jumpBuffer > 0) this.jump();
    }
    this.steer(dt, MOVE.runSpeed * this.pace, MOVE.airGrip);
    this.airTime += dt;
    this.fallTime = this.velocity.y < 0 ? this.fallTime + dt : 0;
    if (this.tryClimb()) return;
    if (this.wantsGlide(input)) {
      this.state = "glide";
      this.jumpBuffer = 0;
      return;
    }
    const cut = this.velocity.y > 0 && !input.jumpHeld ? JUMP.shortHopGravity : 1;
    this.velocity.y = Math.max(-JUMP.maxFallSpeed, this.velocity.y - JUMP.gravity * cut * dt);
    this.stepAirMove(dt);
  }

  private stepAirMove(dt: number) {
    const speed = -this.velocity.y;
    this.move(dt, false);
    if (this.contacts.walkable && speed >= 0) { this.land(); this.options.onLand?.(speed); }
  }

  private land() {
    this.state = "ground";
    this.velocity.y = 0;
    this.airPress = false;
    this.airTime = this.fallTime = 0;
  }

  // --- Lượn ---

  private wantsGlide(input: PlayerInput): boolean {
    if (!input.jumpHeld || this.stamina.exhausted || this.coyote > 0) return false;
    if (this.updraft() && this.airTime > 0.15) return true;
    if (this.velocity.y >= 0) return false;
    if (this.airPress) return this.clearance(GLIDE.pressClearance);
    return this.fallTime > GLIDE.holdDelay && this.clearance(GLIDE.holdClearance);
  }

  private clearance(height: number): boolean {
    this.origin.copy(this.position).y += 0.1;
    return this.world.solidRay(this.origin, DOWN, height + 0.1) < 0;
  }

  private updraft(): Updraft | undefined {
    const at = this.position;
    return this.options.updrafts?.find(wind =>
      at.y >= wind.bottom && at.y <= wind.top && Math.hypot(at.x - wind.x, at.z - wind.z) <= wind.radius);
  }

  get inUpdraft() { return this.state === "glide" && this.updraft() !== undefined; }

  private stepGlide(dt: number, input: PlayerInput) {
    if (!input.jumpHeld || this.stamina.exhausted) {
      this.state = "air";
      this.airPress = false;
      this.airTime = this.fallTime = 0;
      return;
    }
    if (this.tryClimb()) return;

    const wind = this.updraft();
    if (this.wish.lengthSq() > 0.01) {
      this.steer(dt, GLIDE.speed, GLIDE.grip, GLIDE.turnRate);
    } else {
      const grip = smooth(GLIDE.grip, dt);
      const at = this.position;
      if (wind) this.shift.set(wind.x - at.x, 0, wind.z - at.z).multiplyScalar(GLIDE.windCentering).clampLength(0, GLIDE.speed);
      else this.shift.set(Math.sin(this.facing), 0, Math.cos(this.facing)).multiplyScalar(GLIDE.driftSpeed);
      this.velocity.x += (this.shift.x - this.velocity.x) * grip;
      this.velocity.z += (this.shift.z - this.velocity.z) * grip;
    }

    let rise: number = -GLIDE.sinkSpeed;
    if (wind) {
      // Gần đỉnh cột thì lực nâng yếu dần, diều lơ lửng thay vì nảy lên xuống.
      const share = THREE.MathUtils.clamp((wind.top - this.position.y) / 2.5, 0, 1);
      rise += (wind.lift + GLIDE.sinkSpeed) * share;
    } else {
      this.stamina.drain(COST.glide * dt);
    }
    this.velocity.y += (rise - this.velocity.y) * smooth(GLIDE.liftGrip, dt);

    this.stepAirMove(dt);
  }

  // --- Leo ---

  private tryClimb(): boolean {
    if (this.climbCooldown > 0 || this.stamina.exhausted || this.wish.lengthSq() < 0.09) return false;
    this.origin.copy(this.position).y += CLIMB.chestHeight;
    this.dir.copy(this.wish).normalize();
    const reach = BODY.radius + CLIMB.reach;
    if (this.world.climbRay(this.origin, this.dir, reach, this.normal) < 0) return false;
    if (Math.abs(this.normal.y) > CLIMB.maxNormalY) return false;
    this.normal.setY(0).normalize();
    if (-this.normal.dot(this.dir) < CLIMB.minFacing) return false;

    this.state = "climb";
    this.wallNormal.copy(this.normal);
    this.velocity.set(0, 0, 0);
    this.boost = 0;
    this.jumpBuffer = 0;
    return true;
  }

  private release(pushOut: number) {
    this.state = "air";
    this.velocity.set(this.wallNormal.x * pushOut, 0, this.wallNormal.z * pushOut);
    this.climbCooldown = CLIMB.releaseCooldown;
    this.coyote = this.airTime = this.fallTime = this.boost = 0;
    this.airPress = false;
    this.climbMove.set(0, 0);
  }

  /** Dò vách theo hướng đang bám, ở độ cao cho trước tính từ bàn chân. */
  private feelWall(height: number, reach: number): number {
    this.origin.copy(this.position).y += height;
    return this.world.climbRay(this.origin, this.dir.set(-this.wallNormal.x, 0, -this.wallNormal.z).normalize(), reach, this.normal);
  }

  private stepClimb(dt: number, input: PlayerInput) {
    if (this.mantle > 0) { this.stepMantle(dt); return; }

    if (this.jumpBuffer > 0) {
      this.jumpBuffer = 0;
      if (input.y < -0.3) { this.release(CLIMB.releasePush); return; }
      if (this.stamina.spend(COST.climbJump)) this.boost = CLIMB.boostTime;
    }
    this.boost = Math.max(0, this.boost - dt);

    const moving = this.boost > 0 || Math.hypot(input.x, input.y) > 0.1;
    this.stamina.drain((moving ? COST.climbMove : COST.climbHang) * dt);
    if (this.stamina.exhausted) { this.release(CLIMB.releasePush * 0.5); return; }

    const reach = BODY.radius + 0.7;
    let gap = this.feelWall(CLIMB.chestHeight, reach);
    if (gap < 0 || Math.abs(this.normal.y) > CLIMB.maxNormalY) gap = this.feelWall(0.4, reach);
    if (gap < 0 || Math.abs(this.normal.y) > CLIMB.maxNormalY) gap = this.feelWall(CLIMB.headHeight, reach);
    if (gap < 0 || Math.abs(this.normal.y) > CLIMB.maxNormalY) { this.release(0); return; }
    this.normal.setY(0).normalize();
    this.wallNormal.lerp(this.normal, smooth(12, dt)).setY(0).normalize();

    let climbY = this.boost > 0 ? CLIMB.boostSpeed : input.y * CLIMB.speed;
    if (climbY > 0 && this.feelWall(CLIMB.headHeight, BODY.radius + 0.95) < 0) {
      if (this.startMantle()) return;
      climbY = 0;
    }

    this.climbUp.set(0, 1, 0);
    this.right.set(-this.wallNormal.x, 0, -this.wallNormal.z).cross(this.climbUp);
    this.velocity.set(0, climbY, 0).addScaledVector(this.right, input.x * CLIMB.speed);
    // Giữ khoảng cách đều với mặt vách lồi lõm.
    const correction = THREE.MathUtils.clamp((gap - BODY.radius - CLIMB.wallGap) * 10, -2.5, 2.5);
    this.velocity.addScaledVector(this.wallNormal, -correction);
    this.climbMove.set(input.x, climbY / CLIMB.speed);

    const target = Math.atan2(-this.wallNormal.x, -this.wallNormal.z);
    this.facing += angleDelta(this.facing, target) * smooth(MOVE.turnRate, dt);

    this.move(dt, false);
    if (this.contacts.walkable && climbY < 0) {
      this.climbMove.set(0, 0);
      this.climbCooldown = 0.2;
      this.land();
    }
  }

  /** Tới mép trên: tìm chỗ đứng phía trong mép, chỉ trèo khi đủ chỗ cho cả người. */
  private startMantle(): boolean {
    const at = this.position;
    const inward = BODY.radius + CLIMB.mantleForward;
    this.origin.set(at.x - this.wallNormal.x * inward, at.y + BODY.height + 0.6, at.z - this.wallNormal.z * inward);
    const down = this.world.solidRay(this.origin, DOWN, BODY.height + 0.6, this.normal);
    if (down < 0 || this.normal.y < MOVE.walkableNormalY) return false;

    this.mantleTo.copy(this.origin).y -= down - 0.02;
    this.place(this.probe, this.mantleTo);
    this.world.resolve(this.probe, null, false, this.contacts);
    if (this.contacts.wall) return false;

    this.mantleFrom.copy(at);
    this.mantle = 1e-4;
    this.velocity.set(0, 0, 0);
    this.climbMove.set(0, 0);
    return true;
  }

  private stepMantle(dt: number) {
    this.mantle = Math.min(1, this.mantle + dt / CLIMB.mantleTime);
    // Lên trước, vào sau, nên người không cắt qua góc đá.
    const rise = THREE.MathUtils.smoothstep(this.mantle, 0, 0.7);
    const into = THREE.MathUtils.smoothstep(this.mantle, 0.4, 1);
    this.shift.set(
      THREE.MathUtils.lerp(this.mantleFrom.x, this.mantleTo.x, into),
      THREE.MathUtils.lerp(this.mantleFrom.y, this.mantleTo.y, rise),
      THREE.MathUtils.lerp(this.mantleFrom.z, this.mantleTo.z, into),
    );
    this.place(this.capsule, this.shift);
    if (this.mantle < 1) return;
    this.mantle = 0;
    this.climbCooldown = 0.2;
    this.land();
    this.snapToGround();
  }

  // --- Dùng chung ---

  private steer(dt: number, speed: number, gripRate: number, turnRate: number = MOVE.turnRate) {
    if (this.drive && this.state !== "glide") {
      this.velocity.x = this.drive.x;
      this.velocity.z = this.drive.z;
      if (this.drive.facing !== null) this.facing += angleDelta(this.facing, this.drive.facing) * smooth(MOVE.driveTurnRate, dt);
      return;
    }
    const grip = smooth(gripRate, dt);
    this.velocity.x += (this.wish.x * speed - this.velocity.x) * grip;
    this.velocity.z += (this.wish.z * speed - this.velocity.z) * grip;
    if (this.wish.lengthSq() > 0.01) {
      this.facing += angleDelta(this.facing, Math.atan2(this.wish.x, this.wish.z)) * smooth(turnRate, dt);
    }
  }

  /** Đi từng đoạn ngắn hơn nửa bán kính, nên không tốc độ nào xuyên qua được sàn hay tường. */
  private move(dt: number, grounded: boolean) {
    let walkable = false, wall = false;
    const parts = Math.max(1, Math.ceil((this.velocity.length() * dt) / (BODY.radius * 0.4)));
    for (let part = 0; part < parts; part += 1) {
      this.capsule.translate(this.shift.copy(this.velocity).multiplyScalar(dt / parts));
      this.world.resolve(this.capsule, this.velocity, grounded, this.contacts);
      walkable ||= this.contacts.walkable;
      wall ||= this.contacts.wall;
    }
    this.contacts.walkable = walkable;
    this.contacts.wall = wall;
  }

  private place(capsule: Capsule, feet: THREE.Vector3) {
    capsule.start.set(feet.x, feet.y + BODY.radius, feet.z);
    capsule.end.set(feet.x, feet.y + BODY.height - BODY.radius, feet.z);
  }

  private rememberSafePlace(dt: number) {
    if (this.state !== "ground") { this.safeTimer = 0; return; }
    this.safeTimer += dt;
    if (this.safeTimer < RESPAWN.checkEvery) return;
    this.safeTimer = 0;
    const at = this.position;
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      this.origin.set(at.x + Math.sin(angle) * RESPAWN.edgeDistance, at.y + 1, at.z + Math.cos(angle) * RESPAWN.edgeDistance);
      if (this.world.solidRay(this.origin, DOWN, 2, this.normal) < 0 || this.normal.y < MOVE.walkableNormalY) return;
    }
    this.safe.copy(at);
    this.safeFacing = this.facing;
  }
}
