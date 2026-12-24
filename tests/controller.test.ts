import { describe, expect, test } from "vitest";
import * as THREE from "three";
import { PLAYER } from "../src/data/player";
import { seeded } from "../src/core/random";
import { CollisionWorld } from "../src/world/Collision";
import { FakeInput, greybox, makePlayer, run } from "./helpers";

const world = greybox();

describe("đi và nhảy", () => {
  test("đạt tốc độ chạy, đi chéo không nhanh hơn, dừng nhanh", () => {
    const player = makePlayer(world, [0, 0, 20]);
    const input = new FakeInput();
    input.y = 1;
    run(player, input, 1);
    expect(-player.velocity.z).toBeCloseTo(PLAYER.move.runSpeed, 1);
    expect(player.state).toBe("ground");
    input.y = 0;
    run(player, input, 0.5);
    expect(player.velocity.length()).toBeLessThan(0.05);
  });

  test("đứng yên trên dốc không trôi, lên xuống dốc luôn chạm đất", () => {
    const player = makePlayer(world, [-10, 3, 0]);
    const input = new FakeInput();
    run(player, input, 1);
    const start = player.position.clone();
    run(player, input, 3);
    expect(player.position.distanceTo(start)).toBeLessThan(0.01);
    input.y = -1;
    let air = 0;
    run(player, input, 0.35, 0, () => { if (player.state !== "ground") air += 1; });
    input.y = 1;
    run(player, input, 0.6, 0, () => { if (player.state !== "ground") air += 1; });
    expect(air).toBe(0);
  });

  test("giữ phím thì nhảy đúng độ cao, bấm nhanh thì thấp hơn", () => {
    const peak = (hold: boolean) => {
      const player = makePlayer(world, [0, 0, 20]);
      const input = new FakeInput();
      run(player, input, 0.2);
      input.press();
      let top = 0;
      run(player, input, 1.2, 0, time => {
        if (!hold && time > 0.05) input.release();
        top = Math.max(top, player.position.y);
      });
      expect(player.state).toBe("ground");
      return top;
    };
    expect(peak(true)).toBeCloseTo(PLAYER.jump.height, 0);
    expect(peak(true)).toBeGreaterThan(1.45);
    expect(peak(false)).toBeLessThan(PLAYER.jump.height * 0.75);
  });

  test("nhảy vẫn ăn ngay sau khi rời mép và ngay trước khi chạm đất", () => {
    const player = makePlayer(world, [0, 8.02, -11]);
    const input = new FakeInput();
    run(player, input, 0.2);
    input.y = -1;
    run(player, input, 2, 0, () => player.state !== "air");
    input.press();
    run(player, input, 0.05);
    expect(player.velocity.y).toBeGreaterThan(3);
    input.release();
    run(player, input, 3, 0, () => !(player.velocity.y < -5 && player.position.y < 0.35));
    input.press();
    run(player, input, 0.15);
    expect(player.velocity.y).toBeGreaterThan(3);
  });

  test("bước qua gờ thấp mà không khựng", () => {
    const curbs = new CollisionWorld(PLAYER.move.walkableNormalY);
    curbs.box({ x: 0, y: -2, z: 0, width: 40, height: 2, depth: 40 });
    curbs.box({ x: 0, y: -0.4, z: -5, width: 10, height: 0.5, depth: 6 });
    curbs.build();
    const player = makePlayer(curbs, [0, 0, 5]), input = new FakeInput();
    input.y = 1;
    run(player, input, 3);
    expect(player.position.z).toBeLessThan(-10);
    expect(player.respawns).toBe(0);
  });

  test("không đi xuyên tường nhà, không leo được tường nhà", () => {
    const player = makePlayer(world, [5, 0, 0]);
    const input = new FakeInput();
    input.x = 1;
    run(player, input, 3);
    expect(player.position.x).toBeLessThan(10 - PLAYER.body.radius + 0.02);
    expect(player.position.y).toBeLessThan(0.05);
    expect(player.state).toBe("ground");
  });
});

describe("leo", () => {
  test("bám vách, lên hết 8 m bằng một thanh thể lực rồi đứng trên đỉnh", () => {
    const player = makePlayer(world, [0, 0, -7]);
    const input = new FakeInput();
    input.y = 1;
    run(player, input, 1, 0, () => player.state !== "climb");
    expect(player.state).toBe("climb");
    run(player, input, 6, 0, () => player.state !== "ground");
    expect(player.state).toBe("ground");
    expect(player.position.y).toBeCloseTo(8, 1);
    expect(player.stamina.value).toBeGreaterThan(40);
  });

  test("bám yên tới khi hết thể lực thì tuột, kiệt sức không bám lại ngay", () => {
    const player = makePlayer(world, [0, 0, -7]);
    const input = new FakeInput();
    input.y = 1;
    run(player, input, 2.5);
    input.y = 0;
    run(player, input, 60, 0, () => player.state === "climb");
    expect(player.stamina.exhausted).toBe(true);
    input.y = 1;
    run(player, input, 1.2);
    expect(player.state).toBe("ground");
    expect(player.position.y).toBeLessThan(0.05);
  });

  test("Space bật lên và tốn thể lực, S + Space buông tay", () => {
    const player = makePlayer(world, [0, 0, -7]);
    const input = new FakeInput();
    input.y = 1;
    run(player, input, 0.8);
    expect(player.state).toBe("climb");
    input.y = 0;
    const height = player.position.y, stamina = player.stamina.value;
    input.press();
    run(player, input, 0.3);
    expect(player.position.y - height).toBeGreaterThan(1.2);
    expect(stamina - player.stamina.value).toBeGreaterThanOrEqual(PLAYER.stamina.climbJump);
    input.release();
    input.y = -1;
    input.press();
    run(player, input, 0.1);
    expect(player.state).toBe("air");
  });

  test("leo ngang ra khỏi mép vách thì rơi chứ không treo giữa trời", () => {
    const player = makePlayer(world, [4, 0, -7]);
    const input = new FakeInput();
    input.y = 1;
    run(player, input, 1.5);
    input.y = 0;
    input.x = 1;
    run(player, input, 4);
    expect(player.position.y).toBeLessThan(0.05);
  });
});

describe("lượn", () => {
  const high: [number, number, number] = [0, 8.02, -11];

  test("giữ Space khi rơi thì mở diều, rơi chậm và đi xa, nhả ra thì rơi", () => {
    const player = makePlayer(world, high);
    const input = new FakeInput();
    run(player, input, 0.2);
    input.y = -1;
    input.press();
    let sink = 0;
    run(player, input, 6, 0, () => {
      if (player.state === "glide") sink = player.velocity.y;
      return player.state !== "ground" || player.position.y > 7;
    });
    expect(sink).toBeCloseTo(-PLAYER.glide.sinkSpeed, 0);
    expect(player.position.z).toBeGreaterThan(8);

    const second = makePlayer(world, [0, 15, 10]);
    const hold = new FakeInput();
    hold.press();
    run(second, hold, 1);
    expect(second.state).toBe("glide");
    hold.release();
    run(second, hold, 0.05);
    expect(second.state).toBe("air");
  });

  test("nhảy giữ phím trên đất phẳng không mở diều", () => {
    const player = makePlayer(world, [0, 0, 20]);
    const input = new FakeInput();
    run(player, input, 0.2);
    input.press();
    let glided = false;
    run(player, input, 1.5, 0, () => { glided ||= player.state === "glide"; });
    expect(glided).toBe(false);
  });

  test("cột gió nâng lên gần đỉnh, giữ ổn định và không tốn thể lực", () => {
    const wind = { x: 0, z: 20, radius: 3, bottom: -10, top: 14, lift: 6 };
    const player = makePlayer(world, [0, 0, 20], { updrafts: [wind] });
    const input = new FakeInput();
    run(player, input, 0.2);
    input.press();
    run(player, input, 1);
    input.y = 1;
    run(player, input, 0.2);
    input.y = 0;
    run(player, input, 6);
    expect(Math.hypot(player.position.x - wind.x, player.position.z - wind.z)).toBeLessThan(0.5);
    expect(player.state).toBe("glide");
    expect(player.position.y).toBeGreaterThan(10);
    expect(player.position.y).toBeLessThan(wind.top + 0.5);
    expect(player.stamina.value).toBe(PLAYER.stamina.max);
  });

  test("hết thể lực thì thu diều", () => {
    const player = makePlayer(world, [0, 200, 20]);
    const input = new FakeInput();
    input.press();
    run(player, input, 1);
    expect(player.state).toBe("glide");
    run(player, input, PLAYER.stamina.max / PLAYER.stamina.glide + 0.5);
    expect(player.state).toBe("air");
    expect(player.stamina.exhausted).toBe(true);
  });
});

describe("không xuyên sàn và hồi sinh", () => {
  test("thả ở tốc độ tối đa vẫn dừng trên sàn", () => {
    const random = seeded(7);
    for (let i = 0; i < 150; i += 1) {
      const player = makePlayer(world, [random() * 50 - 25, 12 + random() * 10, random() * 50 - 25]);
      player.velocity.set(random() * 8 - 4, -PLAYER.jump.maxFallSpeed, random() * 8 - 4);
      run(player, new FakeInput(), 1.5);
      expect(player.respawns).toBe(0);
      expect(player.position.y).toBeGreaterThan(-0.05);
    }
  });

  test("rơi khỏi mép thì về chỗ an toàn cách mép, thể lực đầy", () => {
    const player = makePlayer(world, [20, 0, 20]);
    const input = new FakeInput();
    input.x = 1;
    run(player, input, 10, 0, () => { if (player.respawns) input.x = 0; return player.respawns === 0; });
    expect(player.respawns).toBe(1);
    run(player, input, 0.5);
    expect(player.state).toBe("ground");
    expect(player.position.x).toBeLessThan(30 - PLAYER.respawn.edgeDistance + 0.1);
    expect(player.stamina.value).toBe(PLAYER.stamina.max);
  });

  test("vị trí hình ảnh nội suy đều giữa hai bước", () => {
    const player = makePlayer(world, [0, 0, 20]);
    const input = new FakeInput();
    input.y = 1;
    run(player, input, 1);
    const a = player.renderPosition(0, new THREE.Vector3()), b = player.renderPosition(0.5, new THREE.Vector3()), c = player.renderPosition(1, new THREE.Vector3());
    expect(a.distanceTo(b)).toBeCloseTo(b.distanceTo(c), 5);
    expect(a.distanceTo(c)).toBeCloseTo(PLAYER.move.runSpeed / 60, 2);
  });
});
