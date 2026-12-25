import * as THREE from "three";
import type { LiveZone } from "../combat/Combat";
import { MIST_BRIDGE, MIST_ISLE } from "../data/adventure";
import type { CollisionWorld, Toggle } from "../world/Collision";
import { insideRim } from "../world/Island";
import { mistBridgeFrame } from "./layout";

/** Cầu ẩn: sương của Mộc phủ chậu đá thì cầu hiện một lúc, sang được tới đảo thì hiện mãi. */
export class MistBridge {
  left = 0;
  solved = false;
  private readonly toggle: Toggle;

  constructor(world: CollisionWorld) {
    const { frame, length } = mistBridgeFrame(), { width, thick } = MIST_BRIDGE;
    // Không chặn camera: cầu hiện ra giữa chừng sẽ làm camera nhảy.
    this.toggle = world.addToggle(new THREE.BoxGeometry(width + 0.2, thick, length + 0.1).translate(0, -thick / 2, length / 2).applyMatrix4(frame), { camera: false });
  }

  get shown() { return this.solved || this.left > 0; }
  finish() { this.solved = this.toggle.on = true; }

  /** Trả về việc vừa xảy ra trong bước này. */
  step(dt: number, zones: readonly LiveZone[], player: THREE.Vector3, grounded: boolean): "shown" | "solved" | null {
    if (this.solved) return null;
    const { basin, time } = MIST_BRIDGE, before = this.shown;
    this.left = Math.max(0, this.left - dt);
    if (zones.some(({ spec, at }) => spec.look === "mist" && Math.hypot(at.x - basin.x, at.z - basin.z) < spec.radius && Math.abs(at.y) < 3)) this.left = time;
    this.toggle.on = this.shown;
    if (grounded && player.y > MIST_ISLE.y - 1 && insideRim(MIST_ISLE, player.x, player.z) > MIST_BRIDGE.overlap) { this.finish(); return "solved"; }
    return this.shown && !before ? "shown" : null;
  }
}
