import * as THREE from "three";
import { WALL } from "../data/combat";
import type { CollisionWorld, Toggle } from "../world/Collision";
import type { Spot } from "./Hits";

const up = new THREE.Vector3(0, 1, 0);

/** Bức tường gốm của Thạch: mỗi lúc một bức. Chặn người, địch và đạn thật sự, vì nó là khối va chạm. */
export class ClayWall {
  readonly at = new THREE.Vector3();
  facing = 0;
  width = 1;
  /** Còn đứng chừng này giây. */
  left = 0;
  /** Đã đứng chừng này giây. */
  age = 0;
  private toggle: Toggle | null = null;
  private readonly frame = new THREE.Matrix4();

  constructor(private readonly world: CollisionWorld) {}

  get live() { return this.left > 0; }

  raise(at: THREE.Vector3, facing: number, { width, time }: { width: number; time: number }) {
    this.toggle ??= this.world.addToggle(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), { camera: false });
    this.at.copy(at);
    Object.assign(this, { facing, width, left: time, age: 0 });
    // Chân tường cắm sâu xuống đất để không hở trên dốc.
    this.toggle.place(this.frame.compose(new THREE.Vector3(at.x, at.y - WALL.sink, at.z), new THREE.Quaternion().setFromAxisAngle(up, facing), new THREE.Vector3(width, WALL.height + WALL.sink, WALL.thick)));
    this.toggle.on = true;
  }

  /** Trả về true đúng lúc tường hết giờ. */
  step(dt: number): boolean {
    if (!this.live) return false;
    this.left -= dt;
    this.age += dt;
    if (this.left > 0) return false;
    this.clear();
    return true;
  }
  clear() { this.left = 0; if (this.toggle) this.toggle.on = false; }

  /** Làm một việc như thể không có tường: tên của Vy bay qua được tường của bạn mình. */
  ignore<T>(run: () => T): T {
    if (!this.toggle) return run();
    const { on } = this.toggle;
    this.toggle.on = false;
    const result = run();
    this.toggle.on = on && this.live;
    return result;
  }

  /** Đoạn thẳng nối hai chỗ đứng có bị tường chắn không. */
  between(a: Spot, b: Spot): boolean {
    if (!this.live) return false;
    const p = this.local(a), q = this.local(b);
    if (p.along * q.along > 0) return false;
    const share = p.along / (p.along - q.along || 1);
    return Math.abs(p.aside + (q.aside - p.aside) * share) < this.width / 2 + 0.15 && Math.min(a.y, b.y) < this.at.y + WALL.height && Math.max(a.y, b.y) > this.at.y - 1.5;
  }
  /** Có vật tròn bán kính radius chạm tường không. */
  touches(spot: Spot, radius: number): boolean {
    if (!this.live) return false;
    const { along, aside } = this.local(spot);
    return Math.hypot(Math.max(0, Math.abs(along) - WALL.thick / 2), Math.max(0, Math.abs(aside) - this.width / 2)) < radius;
  }
  private local({ x, z }: Spot) {
    const dx = x - this.at.x, dz = z - this.at.z, sin = Math.sin(this.facing), cos = Math.cos(this.facing);
    return { along: dx * sin + dz * cos, aside: dx * cos - dz * sin };
  }
}
