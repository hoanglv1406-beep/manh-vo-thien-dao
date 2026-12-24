import * as THREE from "three";
import { PLAYER } from "../src/data/player";
import { PlayerController, type PlayerInput, type PlayerOptions } from "../src/player/PlayerController";
import { CollisionWorld } from "../src/world/Collision";

export const DT = 1 / 60;

export class FakeInput implements PlayerInput {
  x = 0;
  y = 0;
  jumpHeld = false;
  private presses = 0;
  press() { this.presses += 1; this.jumpHeld = true; }
  release() { this.jumpHeld = false; }
  takeJumpPress() { const had = this.presses > 0; this.presses = 0; return had; }
}

/** Khu thử: sàn 60x60 mặt trên y = 0, vách 8 m ở z = -10, tường nhà ở x = 10, dốc 35 độ ở x = -10. */
export function greybox() {
  const world = new CollisionWorld(PLAYER.move.walkableNormalY);
  world.box({ x: 0, y: -2, z: 0, width: 60, height: 2, depth: 60 });
  world.box({ x: 0, y: 0, z: -13, width: 12, height: 8, depth: 6 }, { climbable: true });
  world.box({ x: 13, y: 0, z: 0, width: 6, height: 5, depth: 12 });
  const ramp = new THREE.BoxGeometry(4, 0.5, 9);
  ramp.rotateX(THREE.MathUtils.degToRad(35)).translate(-10, 1.6, 0);
  world.add(ramp);
  world.build();
  return world;
}

export function makePlayer(world: CollisionWorld, at: [number, number, number], extra: Partial<PlayerOptions> = {}) {
  return new PlayerController({ world, spawn: new THREE.Vector3(...at), killY: -25, ...extra });
}

/** Chạy một khoảng thời gian. Trả về false từ each để dừng sớm. */
export function run(player: PlayerController, input: FakeInput, seconds: number, view = 0, each?: (time: number) => boolean | void) {
  for (let i = 0; i < Math.round(seconds / DT); i += 1) {
    player.step(DT, input, view);
    if (each?.(i * DT) === false) return;
  }
}
