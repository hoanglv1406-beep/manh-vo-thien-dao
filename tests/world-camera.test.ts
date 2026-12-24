import { expect, test } from "vitest";
import * as THREE from "three";
import { FollowCamera } from "../src/camera/FollowCamera";
import { seeded } from "../src/core/random";
import { CAMERA } from "../src/data/camera";
import { DT, FakeInput, run } from "./helpers";
import { spawnAt, village } from "./villageHelpers";

test("trong làng thật: không có tường, mái hay vách giữa đầu Lam và khung hình", { timeout: 90000 }, () => {
  const lens = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, CAMERA.near, CAMERA.far), view = new FollowCamera(lens, village.world);
  const random = seeded(5), dir = new THREE.Vector3(), corner = new THREE.Vector3(), feet = new THREE.Vector3(), blocked: string[] = [];
  let frames = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const player = spawnAt(random() * 24 - 12, 3, random() * 24 - 6), input = new FakeInput();
    view.behind(player.facing);
    let look = { x: 0.02, y: 0 };
    run(player, input, 40, 0, () => {
      if (random() < 0.04) {
        input.x = random() * 2 - 1;
        input.y = random() * 2 - 1;
        look = { x: random() * 0.08 - 0.04, y: random() * 0.04 - 0.02 };
      }
      if (random() < 0.02) input.press();
      if (random() < 0.02) input.release();
      view.update(DT, player.renderPosition(1, feet), look, player.state === "glide");
      lens.updateMatrixWorld();
      frames += 1;
      for (const [x, y] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        corner.set(x, y, -1).unproject(lens);
        dir.copy(corner).sub(view.pivot);
        const far = dir.length();
        if (village.world.sightRay(view.pivot, dir.divideScalar(far), far) >= 0) {
          blocked.push(`${player.state} ${player.position.toArray().map(v => v.toFixed(2))} cách ${view.distance.toFixed(2)} góc ${x},${y}`);
        }
      }
    });
  }
  expect(frames).toBeGreaterThan(10000);
  expect(blocked.slice(0, 5), `${blocked.length} lần bị chắn`).toEqual([]);
});
