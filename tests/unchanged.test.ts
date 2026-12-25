import { expect, test } from "vitest";
import { Combat } from "../src/combat/Combat";
import { seeded } from "../src/core/random";
import { FakeCombatInput } from "./combatHelpers";
import { DT, FakeInput } from "./helpers";
import { spawnAt, village } from "./villageHelpers";

/** Cùng một chuỗi phím ngẫu nhiên, một bên chỉ có bộ di chuyển của bước 1, một bên đi qua hệ chiến đấu. */
test("không đánh thì chạy, nhảy, leo, lượn trùng khít với bước 1", () => {
  const seen = new Set<string>(), { x, y, z } = village.spawn;
  const starts: [number, number, number][] = [[x, y, z], [x, y + 30, z], [0, 1, -20], [30, 30, 0]];
  starts.forEach((at, index) => {
    const random = seeded(40 + index), alone = spawnAt(...at), other = spawnAt(...at), one = new FakeInput(), two = new FakeCombatInput();
    const combat = new Combat({ world: village.world, player: other, ground: () => 0, station: village.station, camps: [] });
    let view = 0, turn = 0, apart = 0;
    for (let time = 0, next = 0; time < 25; time += DT) {
      if (time >= next) {
        next = time + 0.3 + random() * 1.6;
        const still = random() < 0.12;
        one.x = two.x = still ? 0 : (random() - 0.5) * 1.2;
        one.y = two.y = still ? 0 : random() < 0.85 ? 1 : -1;
        turn = (random() - 0.5) * 1.6;
        if (random() < 0.6) { one.press(); two.press(); } else { one.release(); two.release(); }
      }
      view += turn * DT;
      alone.step(DT, one, view);
      combat.step(DT, two, view);
      seen.add(alone.state);
      apart = Math.max(apart, alone.position.clone().distanceTo(other.position));
      if (alone.state !== other.state) apart = Infinity;
    }
    expect(apart, `xuất phát ${index}`).toBe(0);
    expect(other.stamina.value).toBe(alone.stamina.value);
  });
  // Bài thử chỉ có nghĩa nếu đã đi qua đủ các trạng thái.
  expect([...seen].sort()).toEqual(["air", "climb", "glide", "ground"]);
});
