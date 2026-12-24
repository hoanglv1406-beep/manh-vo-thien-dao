import type { PlayerController } from "../src/player/PlayerController";
import { buildVillage } from "../src/world/Village";
import { DT, FakeInput, makePlayer } from "./helpers";

/** Bản đồ thật, dựng một lần cho mỗi file test. */
export const village = buildVillage();

export const spawnAt = (x: number, y: number, z: number) =>
  makePlayer(village.world, [x, y, z], { killY: village.killY, updrafts: village.updrafts });

/** Góc nhìn để "tới trước" là đi về phía một điểm. */
export const toward = (player: PlayerController, x: number, z: number) => Math.atan2(player.position.x - x, player.position.z - z);

export function walkTo(player: PlayerController, input: FakeInput, x: number, z: number, seconds = 12) {
  for (let time = 0; time < seconds; time += DT) {
    if (Math.hypot(player.position.x - x, player.position.z - z) < 0.4) return true;
    input.x = 0;
    input.y = 1;
    player.step(DT, input, toward(player, x, z));
  }
  return false;
}
