import * as THREE from "three";
import { GATE } from "../data/quest";
import type { CollisionWorld, Toggle } from "../world/Collision";
import { stoneBridgeFrame } from "./layout";

/** Cổng đền: mở thì cầu đá trồi lên trước, cầu xong cánh cổng mới hé, nên không ai bước hụt. */
export class Gate {
  opened = false;
  /** 0 là cầu còn chìm, 1 là cầu đã vào chỗ. */
  rise = 0;
  private readonly bridge: Toggle;
  private readonly doors: Toggle;

  constructor(world: CollisionWorld) {
    const { x, y, z, width, height, bridge } = GATE, { frame, length } = stoneBridgeFrame();
    this.bridge = world.addToggle(new THREE.BoxGeometry(bridge.width, bridge.thick, length + 0.2).translate(0, -bridge.thick / 2, length / 2).applyMatrix4(frame), { camera: false });
    this.doors = world.addToggle(new THREE.BoxGeometry(width, height + 1.5, 0.3).translate(x, y + (height + 1.5) / 2 - 0.3, z), { on: true });
  }

  open() { this.opened = true; }
  finish() { this.opened = true; this.step(GATE.bridge.time); }

  step(dt: number) {
    if (!this.opened || this.rise >= 1) return;
    this.rise = Math.min(1, this.rise + dt / GATE.bridge.time);
    this.bridge.on = this.rise >= 1;
    this.doors.on = this.rise < 1;
  }
}
