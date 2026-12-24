import { expect, test } from "vitest";
import { seeded } from "../src/core/random";
import { PLAYER } from "../src/data/player";
import { KITE_ISLAND, VEGETATION, VILLAGE_ISLAND } from "../src/data/world";
import { groundHeight, insideRim } from "../src/world/Island";
import { FakeInput, makePlayer, run } from "./helpers";
import { spawnAt, village } from "./villageHelpers";

test("chỗ xuất phát đứng được", () => {
  const player = makePlayer(village.world, village.spawn.toArray(), { killY: village.killY });
  run(player, new FakeInput(), 1);
  expect(player.state).toBe("ground");
  expect(player.position.distanceTo(village.spawn)).toBeLessThan(0.2);
});

test("gốc cây chôn trong đất ở mọi phía, kể cả trên dốc", () => {
  for (const kind of ["oaks", "palms", "bamboo"] as const) {
    const { foot, sink } = VEGETATION[kind];
    expect(village.trees[kind].length).toBeGreaterThan(0);
    for (const { x, y, z } of village.trees[kind]) {
      const spec = insideRim(KITE_ISLAND, x, z) > 0 ? KITE_ISLAND : VILLAGE_ISLAND;
      for (let angle = 0; angle < 6.28; angle += 0.3) {
        const ground = groundHeight(spec, x + Math.cos(angle) * foot, z + Math.sin(angle) * foot);
        expect(ground - y).toBeGreaterThan(sink - 0.03);
      }
    }
  }
});

test("thả ở tốc độ tối đa khắp hai đảo: luôn dừng trên mặt, không lọt xuống", { timeout: 60000 }, () => {
  const random = seeded(3), lost: string[] = [];
  for (let drops = 0; drops < 400;) {
    const spec = random() < 0.25 ? KITE_ISLAND : VILLAGE_ISLAND;
    const angle = random() * Math.PI * 2, far = Math.sqrt(random()) * spec.radius;
    const x = spec.x + Math.cos(angle) * far, z = spec.z + Math.sin(angle) * far;
    if (insideRim(spec, x, z) < 1.5) continue;
    drops += 1;
    const player = spawnAt(x, 26, z);
    player.velocity.set(0, -PLAYER.jump.maxFallSpeed, 0);
    run(player, new FakeInput(), 2.2);
    if (player.respawns || player.position.y < spec.y - 1.4) lost.push(`${x.toFixed(2)}, ${z.toFixed(2)}`);
  }
  expect(lost).toEqual([]);
});

test("chơi ngẫu nhiên 12 phút: không bao giờ lọt vào lòng đảo", { timeout: 90000 }, () => {
  const lost: string[] = [];
  for (let seed = 1; seed <= 12; seed += 1) {
    const random = seeded(seed), player = spawnAt(random() * 30 - 15, 3, random() * 14 + 4), input = new FakeInput();
    for (let part = 0; part < 60; part += 1) {
      const view = random() * 7;
      input.x = random() * 2 - 1;
      input.y = random() * 1.4 - 0.4;
      if (random() < 0.6) input.press(); else input.release();
      run(player, input, 1, view, () => {
        const at = player.position;
        const inside = [VILLAGE_ISLAND, KITE_ISLAND].some(spec => insideRim(spec, at.x, at.z) > spec.radius * 0.45 && at.y < spec.y - 1.4);
        if (inside || !Number.isFinite(at.x + at.y + at.z)) lost.push(`seed ${seed}: ${at.toArray()}`);
        return lost.length === 0;
      });
    }
  }
  expect(lost).toEqual([]);
});
