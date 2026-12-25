import * as THREE from "three";
import type { Progress } from "../adventure/Progress";
import { smooth } from "../core/random";
import { PLAYER } from "../data/player";
import { RAFT } from "../data/terraces";
import type { PlayerController } from "../player/PlayerController";
import type { CollisionWorld, Toggle } from "../world/Collision";
import { outward, rad, spot, terraceGround } from "../world/terraces/shape";
import type { Water } from "./Water";

const { from, to, out, long, wide, thick, above, speed: SPEED, grip, drag, reach } = RAFT, { radius, height } = PLAYER.body;
const TRACK = rad(to - from) * out, UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);

/** Bè tre: nổi theo mực nước, trượt trên một cung cố định, đẩy từ hai đầu. Đứng lên được. Nước cạn thì nằm trên bùn, không đẩy được. */
export class Raft {
  /** Mặt trên của bè ở giữa bè. */
  readonly at = new THREE.Vector3();
  readonly before = new THREE.Vector3();
  turn = 0;
  private speed = 0;
  private readonly toggle: Toggle;
  private readonly frame = new THREE.Matrix4();
  private readonly spin = new THREE.Quaternion();

  constructor(world: CollisionWorld, private readonly water: Water, private readonly progress: Progress) {
    this.toggle = world.addToggle(new THREE.BoxGeometry(long, thick, wide).translate(0, -thick / 2, 0), { camera: false, on: true });
    this.settle();
  }

  get docked() { return this.progress.raft >= 1; }
  /** Nước đủ đỡ bè lên khỏi đáy. */
  get afloat() { const { x, z } = this.at; return (this.water.surface(x, z) ?? -100) > terraceGround(x, z) + thick - above; }

  settle() { this.speed = 0; this.lay(); this.before.copy(this.at); }

  private lay() {
    const angle = from + (to - from) * this.progress.raft, { x, z } = spot(angle, out);
    this.at.set(x, Math.max(terraceGround(x, z) + thick, (this.water.surface(x, z) ?? -100) + above), z);
    // Cạnh dài nằm dọc theo cung.
    this.turn = outward(angle);
    this.toggle.place(this.frame.compose(this.at, this.spin.setFromAxisAngle(UP, this.turn), ONE));
  }

  /** Trả về true đúng lúc bè vừa cập bệ đá. */
  step(dt: number, player: PlayerController): boolean {
    this.before.copy(this.at);
    const { position, wish } = player, a = rad(from + (to - from) * this.progress.raft), dx = position.x - this.at.x, dz = position.z - this.at.z;
    const along = dx * Math.cos(a) + dz * Math.sin(a), across = dx * Math.sin(a) - dz * Math.cos(a), way = wish.x * Math.cos(a) + wish.z * Math.sin(a);
    const level = position.y < this.at.y - 0.1 && position.y + height > this.at.y - thick, beside = level && Math.abs(across) < wide / 2 + radius * 0.6;
    const { afloat } = this, touching = Math.abs(along) < long / 2 + radius + reach && Math.abs(along) > long / 2;
    // Cập bệ rồi thì mắc luôn vào đó: bơi quanh để tìm chỗ trèo lên không làm bè trôi ngược ra.
    const push = !this.docked && afloat && beside && touching && way * -Math.sign(along) > 0.3 ? way : 0;
    this.speed += (push * SPEED - this.speed) * smooth(push ? grip : drag, dt);
    if (!afloat || Math.abs(this.speed) < 0.01) this.speed = 0;
    const was = this.progress.raft;
    this.progress.raft = THREE.MathUtils.clamp(was + (this.speed * dt) / TRACK, 0, 1);
    if (this.progress.raft === was) this.speed = 0;
    const riding = player.state === "ground" && Math.abs(position.y - this.at.y) < 0.15 && Math.abs(along) < long / 2 + 0.1 && Math.abs(across) < wide / 2 + 0.1;
    this.lay();
    // Đứng trên bè thì trôi theo bè.
    if (riding) player.nudge(this.at.x - this.before.x, this.at.z - this.before.z);
    return was < 1 && this.progress.raft >= 1;
  }
}
