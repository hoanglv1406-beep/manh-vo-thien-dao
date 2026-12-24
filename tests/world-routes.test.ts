import { describe, expect, test } from "vitest";
import { PLAYER } from "../src/data/player";
import { CLIFF, FALL, HOUSE, HOUSES, KITE_ISLAND, KITE_TOWER, PLAZA, VILLAGE_ISLAND, WINDS } from "../src/data/world";
import { bridgeEnds } from "../src/world/Bridge";
import { insideRim } from "../src/world/Island";
import { DT, FakeInput, run } from "./helpers";
import { spawnAt, toward, walkTo } from "./villageHelpers";

describe("đường đi trong làng", () => {
  test("leo vách từ chân lên đỉnh qua gờ nghỉ, chỉ một thanh thể lực", () => {
    for (const x of [-6, -3, 0, 2.5, 6]) {
      const player = spawnAt(x, 0.6, -12.5), input = new FakeInput();
      run(player, input, 0.4);
      input.y = 1;
      let lowest: number = PLAYER.stamina.max;
      run(player, input, 14, 0, () => {
        lowest = Math.min(lowest, player.stamina.value);
        return player.position.y < CLIFF.height - 0.4 || player.state !== "ground";
      });
      expect(player.position.y, `kẹt ở x = ${x}`).toBeGreaterThan(CLIFF.height - 0.4);
      expect(player.state).toBe("ground");
      expect(lowest).toBeGreaterThan(10);
    }
  });

  test("đi hết cầu, cả hai chiều, không rơi", () => {
    const { west, east } = bridgeEnds(), player = spawnAt(west.x - 3, 1, 2), input = new FakeInput();
    run(player, input, 0.5);
    let air = 0;
    for (const x of [east.x + 2, west.x - 2]) {
      for (let time = 0; time < 8 && Math.abs(player.position.x - x) > 0.4; time += DT) {
        input.y = 1;
        player.step(DT, input, toward(player, x, 2));
        if (player.state !== "ground") air += 1;
      }
      expect(Math.abs(player.position.x - x)).toBeLessThan(0.5);
    }
    expect(air).toBeLessThan(6);
    expect(player.respawns).toBe(0);
  });

  test("lan can giữ người đi bộ, nhảy qua thì rơi và hồi sinh trên đảo", () => {
    const player = spawnAt(47, 2, 2), input = new FakeInput();
    run(player, input, 0.5);
    input.y = 1;
    run(player, input, 2);
    expect(player.position.z).toBeGreaterThan(0.5);
    input.press();
    run(player, input, 0.6);
    input.release();
    run(player, input, 6, 0, () => player.respawns === 0);
    expect(player.respawns).toBe(1);
  });

  test("lên được sàn của cả 5 nhà bằng cầu thang", () => {
    for (const plan of HOUSES) {
      const turn = Math.atan2(PLAZA.x - plan.x, PLAZA.z - plan.z), sin = Math.sin(turn), cos = Math.cos(turn);
      const out = (x: number, z: number) => [plan.x + x * cos + z * sin, plan.z - x * sin + z * cos] as const;
      const stair = HOUSE.width / 2 - HOUSE.stairWidth / 2 - 0.15, edge = HOUSE.depth / 2 + HOUSE.veranda;
      const [sx, sz] = out(stair, edge + HOUSE.stairRun + 1.2), [tx, tz] = out(stair, edge - 0.7);
      const player = spawnAt(sx, 1.2, sz), input = new FakeInput();
      run(player, input, 0.5);
      expect(walkTo(player, input, tx, tz), `nhà ${plan.x}, ${plan.z}`).toBe(true);
      expect(player.position.y).toBeGreaterThan(HOUSE.floor - 0.7);
      expect(player.state).toBe("ground");
    }
  });

  test("lên được tháp diều", () => {
    const player = spawnAt(KITE_TOWER.x, 2.5, KITE_TOWER.z + 7.4), input = new FakeInput();
    run(player, input, 0.5);
    expect(walkTo(player, input, KITE_TOWER.x, KITE_TOWER.z + 1)).toBe(true);
    expect(player.position.y).toBeGreaterThan(KITE_ISLAND.y + KITE_TOWER.floor - 0.6);
  });
});

describe("đường bay", () => {
  test("đỉnh vách → cột gió giữa hai đảo → Đảo Diều", () => {
    const player = spawnAt(7, CLIFF.height + 0.4, -20), input = new FakeInput(), wind = WINDS[0];
    run(player, input, 0.4);
    const fly = (x: number, z: number, seconds: number, done: () => boolean) => {
      for (let time = 0; time < seconds && !done(); time += DT) { input.y = 1; player.step(DT, input, toward(player, x, z)); }
    };
    fly(wind.x, wind.z, 3, () => player.state === "air");
    input.press();
    fly(wind.x, wind.z, 14, () => player.inUpdraft);
    expect(player.inUpdraft).toBe(true);
    input.y = 0;
    run(player, input, 6);
    expect(player.position.y).toBeGreaterThan(wind.top - 4);
    fly(KITE_ISLAND.x - 4, KITE_ISLAND.z + 5, 9, () => player.state !== "glide");
    expect(player.state).toBe("ground");
    expect(insideRim(KITE_ISLAND, player.position.x, player.position.z)).toBeGreaterThan(0);
    expect(player.respawns).toBe(0);
  });

  test("cột gió cạnh vách đưa từ mặt đất lên đỉnh", () => {
    const wind = WINDS[1], player = spawnAt(wind.x, 0.8, wind.z), input = new FakeInput();
    run(player, input, 0.4);
    input.press();
    run(player, input, 6);
    expect(player.position.y).toBeGreaterThan(CLIFF.height + 1);
    for (let time = 0; time < 4 && player.state === "glide"; time += DT) { input.y = 1; player.step(DT, input, toward(player, 6, -23)); }
    expect(player.state).toBe("ground");
    expect(player.position.y).toBeGreaterThan(CLIFF.height - 0.5);
  });

  test("rơi khỏi mép mà vẫn giữ phím tới: hồi sinh quay vào trong, không rơi lặp", () => {
    const player = spawnAt(0, 1, 30), input = new FakeInput();
    run(player, input, 0.5);
    let view = 0;
    input.y = 1;
    view = Math.PI;
    for (let time = 0; time < 14; time += DT) {
      const before = player.respawns;
      player.step(DT, input, view);
      // Camera đứng sau lưng khi hồi sinh, như trong main.ts.
      if (player.respawns > before) view = player.facing + Math.PI;
      if (player.respawns && time > 11) break;
    }
    expect(player.respawns).toBe(1);
  });

  test("lượn ra xa đảo tới hết sức thì hồi sinh ở chỗ an toàn", () => {
    const player = spawnAt(0, 1, 30), input = new FakeInput();
    run(player, input, 1);
    input.y = -1;
    run(player, input, 1.6);
    input.press();
    run(player, input, 40, 0, () => player.respawns === 0);
    expect(player.respawns).toBe(1);
    input.y = 0;
    input.release();
    run(player, input, 0.5);
    expect(player.state).toBe("ground");
    expect(insideRim(VILLAGE_ISLAND, player.position.x, player.position.z)).toBeGreaterThan(1);
    expect(FALL.killY).toBeLessThan(Math.min(...WINDS.map(wind => wind.bottom)));
  });
});
