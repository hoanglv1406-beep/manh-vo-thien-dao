import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { INTO_WIND, mistBridgeEnds } from "../src/adventure/layout";
import { Progress } from "../src/adventure/Progress";
import { CHESTS, HIDDEN_ISLE, LAMPS, MIST_BRIDGE, MIST_ISLE, PINWHEELS, PUZZLES, WIND_WAY } from "../src/data/adventure";
import { cleanKeys } from "../src/settings/settings";
import { DEFAULT_KEYS } from "../src/data/controls";
import { angleDelta } from "../src/core/random";
import { insideRim } from "../src/world/Island";
import { ground } from "../src/world/Village";
import { quest } from "./adventureHelpers";
import { DT, FakeInput, run } from "./helpers";
import { spawnAt, toward, village, walkTo } from "./villageHelpers";

const DOWN = new THREE.Vector3(0, -1, 0);
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe("rương", () => {
  test("đủ 5 thường, 2 ẩn, 1 câu đố, id không trùng", () => {
    const count = (kind: string) => CHESTS.filter(chest => chest.kind === kind).length;
    expect([count("common"), count("hidden"), count("puzzle")]).toEqual([5, 2, 1]);
    expect(new Set(CHESTS.map(({ id }) => id)).size).toBe(8);
  });

  test("đặt đúng trên sàn, trước mặt có chỗ đứng, mở được một lần", () => {
    const { adventure, face, input, play, progress, seen, player } = quest();
    for (const { spec, at } of adventure.village.chests) {
      const x = at.x + Math.sin(spec.turn) * 0.6, z = at.z + Math.cos(spec.turn) * 0.6;
      const floor = at.y + 1.5 - village.world.solidRay(new THREE.Vector3(x, at.y + 1.5, z), DOWN, 4);
      expect(Math.abs(floor - at.y), spec.id).toBeLessThan(0.08);
      face(at, at.y, spec.turn, 0.75);
      expect(player.state, spec.id).toBe("ground");
      expect(adventure.prompt?.kind, spec.id).toBe("chest");
      input.tap("interact");
      play(0.1);
      expect(progress.chests.has(spec.id), spec.id).toBe(true);
      expect(adventure.prompt, spec.id).toBeNull();
      const before = seen.filter(type => type === "chest").length;
      input.tap("interact");
      play(0.2);
      expect(seen.filter(type => type === "chest").length, spec.id).toBe(before);
    }
    expect(progress.chests.size).toBe(8);
  });

  test("phần thưởng: máu, thể lực, hồi chiêu; nạp lại vẫn đúng và không cộng hai lần", () => {
    const { adventure, combat, face, input, play, player, progress } = quest();
    const [lam] = combat.party.members;
    lam.hp = 500;
    for (const { spec, at } of adventure.village.chests) { face(at, at.y, spec.turn, 0.75); input.tap("interact"); play(0.1); }
    expect(combat.party.members.map(({ maxHp }) => maxHp)).toEqual([990, 902, 1100]);
    expect(lam.hp).toBe(590);
    expect(player.stamina.max).toBe(116);
    expect(combat.party.cooldownScale).toBeCloseTo(0.9);

    const again = quest([0, 0.5, 20], progress);
    again.adventure.restore();
    again.adventure.restore();
    expect(again.combat.party.members.map(({ maxHp }) => maxHp)).toEqual([990, 902, 1100]);
    expect(again.player.stamina.max).toBe(116);
    expect(again.combat.party.cooldownScale).toBeCloseTo(0.9);
  });

  test("không có rương thì chỉ số y như bước 2", () => {
    const { adventure, combat, player } = quest();
    adventure.restore();
    expect(combat.party.members.map(({ maxHp, spec }) => maxHp - spec.hp)).toEqual([0, 0, 0]);
    expect(player.stamina.max).toBe(100);
    expect(combat.party.cooldownScale).toBe(1);
  });
});

describe("chỗ đặt", () => {
  test("rương và câu đố không chạm cây, không nằm sát mép đảo", () => {
    const spots = [...CHESTS.filter(({ y }) => y === undefined), ...PINWHEELS.posts, PINWHEELS.ribbon, ...LAMPS.posts, LAMPS.stele, MIST_BRIDGE.basin];
    const { oaks, palms, bamboo } = village.trees;
    for (const spot of spots) for (const tree of [...oaks, ...palms, ...bamboo]) expect(flat(spot, tree), `${spot.x}, ${spot.z}`).toBeGreaterThan(1.4);
  });

  test("bảng phím cũ chưa có Tương tác thì được thêm, và nhường nếu phím E đã dùng", () => {
    const old = structuredClone(DEFAULT_KEYS) as Record<string, unknown>;
    delete old.interact;
    expect(cleanKeys(old, DEFAULT_KEYS).interact).toEqual(["KeyE", null]);
    old.jump = ["KeyE", null];
    const kept = cleanKeys(old, DEFAULT_KEYS);
    expect(kept.jump[0]).toBe("KeyE");
    expect(kept.interact).not.toContain("KeyE");
  });
});

describe("đường tới rương ẩn", () => {
  /** Lượn tới một điểm, giữ nhảy suốt. Trả về true nếu đặt chân được lên đảo đó. */
  const glide = (from: [number, number, number], to: { x: number; z: number }, isle: typeof HIDDEN_ISLE) => {
    const player = spawnAt(...from), input = new FakeInput();
    run(player, input, 0.3);
    let landed = false;
    input.y = 1;
    input.press();
    for (let time = 0; time < 25 && !landed; time += DT) {
      player.step(DT, input, toward(player, to.x, to.z));
      landed = player.state === "ground" && insideRim(isle, player.position.x, player.position.z) > 0 && Math.abs(player.position.y - ground(player.position.x, player.position.z)) < 0.6;
      if (player.respawns) return false;
    }
    return landed;
  };

  test("lượn từ đỉnh vách tới được đảo nhỏ, và lượn về lại làng", () => {
    expect(glide([-9.4, 12.6, -26.5], HIDDEN_ISLE, HIDDEN_ISLE)).toBe(true);
    const player = spawnAt(-33.5, 5, -41), input = new FakeInput();
    run(player, input, 0.3);
    input.y = 1;
    input.press();
    let home = false;
    for (let time = 0; time < 20 && !home; time += DT) { player.step(DT, input, toward(player, -18, -24)); home = player.state === "ground" && player.position.y < 2; }
    expect(home).toBe(true);
    expect(player.respawns).toBe(0);
  });

  test("không lượn tắt sang đảo cầu sương từ đỉnh vách, cột gió hay đảo nhỏ", () => {
    for (const from of [[-10.2, 12.6, -23.5], [19.5, 17, -21], [-39.5, 5, -41.5], [-35.5, 0.2, -2.4]] as [number, number, number][]) expect(glide(from, MIST_ISLE, MIST_ISLE), from.join()).toBe(false);
  });
});

describe("chong chóng", () => {
  test("nấc đúng khớp hướng gió của diều, nấc khác lệch ít nhất 45 độ", () => {
    expect(angleDelta(INTO_WIND, Math.atan2(-WIND_WAY.x, -WIND_WAY.z))).toBeCloseTo(0);
    for (const { start } of PINWHEELS.posts) expect(start % PINWHEELS.steps).not.toBe(0);
  });

  test("xoay sai thì xoay tiếp được, cả ba đúng thì xong một lần", () => {
    const { adventure, face, input, play, progress, seen } = quest();
    adventure.village.posts.forEach((at, index) => {
      face(at, at.y, INTO_WIND, 1);
      // Cố tình xoay quá một vòng ở chiếc đầu
      const presses = (index === 0 ? PINWHEELS.steps : 0) + PINWHEELS.steps - PINWHEELS.posts[index].start;
      for (let i = 0; i < presses; i += 1) { expect(adventure.prompt?.kind).toBe("pinwheel"); input.tap("interact"); play(0.1); }
      expect(adventure.village.pinwheels.turns[index]).toBe(0);
    });
    expect(progress.puzzles.has("chong-chong")).toBe(true);
    expect(seen.filter(type => type === "solved")).toHaveLength(1);
    expect(adventure.prompt).toBeNull();
  });
});

describe("thắp đèn", () => {
  const stand = (index: number, made: ReturnType<typeof quest>) => {
    const at = LAMPS.posts[index], x = 33.55, z = -9.8, turn = Math.atan2(x - at.x, z - at.z);
    made.face(at, ground(at.x, at.z), turn, 1.3);
  };
  const strike = (made: ReturnType<typeof quest>, hero: "hero1" | "hero2" | "hero3") => {
    made.input.tap(hero);
    made.play(0.7);
    made.input.tap("attack");
    made.play(0.9);
  };
  const byOrder = LAMPS.order.map(symbol => LAMPS.posts.findIndex(post => post.symbol === symbol));

  test("Nhiên thắp đúng thứ tự thì xong", () => {
    const made = quest();
    for (const index of byOrder) { stand(index, made); strike(made, "hero2"); expect(made.adventure.village.lamps.lit[index]).toBe(true); }
    expect(made.progress.puzzles.has("thap-den")).toBe(true);
  });

  test("sai thứ tự thì tắt hết rồi làm lại được", () => {
    const made = quest();
    stand(byOrder[0], made);
    strike(made, "hero2");
    stand(byOrder[2], made);
    strike(made, "hero2");
    made.play(1.2);
    expect(made.adventure.village.lamps.count).toBe(0);
    for (const index of byOrder) { stand(index, made); strike(made, "hero2"); }
    expect(made.progress.puzzles.has("thap-den")).toBe(true);
  });

  test("Lam và Mộc không thắp được", () => {
    const made = quest();
    stand(byOrder[0], made);
    strike(made, "hero1");
    strike(made, "hero3");
    expect(made.adventure.village.lamps.count).toBe(0);
  });

  test("một đòn nhiều nhịp chỉ thắp một đèn", () => {
    const { adventure } = quest(), at = LAMPS.posts[byOrder[0]], shape = { kind: "circle", reach: 9, ahead: 0 } as const, y = ground(at.x, at.z);
    for (let i = 0; i < 3; i += 1) adventure.blow({ element: "ember", shape, from: new THREE.Vector3(at.x, y, at.z + 0.8), facing: 0 });
    expect(adventure.village.lamps.count).toBe(1);
  });
});

describe("cầu sương", () => {
  const { basin } = MIST_BRIDGE, { from, to } = mistBridgeEnds();
  const cast = (made: ReturnType<typeof quest>) => {
    made.input.tap("hero3");
    made.play(0.7);
    made.put(basin.x + 3.6, ground(basin.x + 3.6, basin.z) + 0.1, basin.z, -Math.PI / 2);
    made.input.tap("skill");
    made.play(1);
  };
  const cross = () => {
    const player = spawnAt(from.x + 1.6, from.y + 0.2, from.z), input = new FakeInput();
    run(player, input, 0.2);
    return { player, input, there: walkTo(player, input, to.x - 1.5, to.z, 6) };
  };

  test("chưa có sương thì không có cầu, có sương thì đi qua được, sang tới nơi thì cầu còn mãi", () => {
    const made = quest();
    const fell = cross();
    expect(fell.there).toBe(false);
    expect(fell.player.respawns).toBeGreaterThan(0);
    cast(made);
    expect(made.adventure.village.bridge.shown).toBe(true);
    expect(cross().there).toBe(true);
    made.put(to.x - 2, to.y + 0.3, to.z);
    expect(made.progress.puzzles.has("cau-suong")).toBe(true);
    made.play(30);
    expect(made.adventure.village.bridge.shown).toBe(true);
    // Về lại được
    const { player, input } = cross();
    expect(walkTo(player, input, from.x + 2, from.z, 6)).toBe(true);
  });

  test("đứng lại quá lâu thì cầu tan, tạo sương lần nữa cầu lại hiện", () => {
    const made = quest();
    cast(made);
    made.play(MIST_BRIDGE.time + 6);
    expect(made.adventure.village.bridge.shown).toBe(false);
    made.combat.party.members[2].cooldown = 0;
    cast(made);
    expect(made.adventure.village.bridge.shown).toBe(true);
  });
});

test("nạp từ những việc đã làm: câu đố nào xong thì hiện như đã xong", () => {
  const progress = new Progress();
  for (const id of PUZZLES) progress.puzzles.add(id);
  const { adventure, play } = quest([0, 0.5, 20], progress);
  adventure.restore();
  play(1);
  expect(adventure.village.pinwheels.solved && adventure.village.lamps.solved && adventure.village.bridge.shown).toBe(true);
  expect(adventure.drain()).toEqual([]);
});

test("tới gần câu đố mà đội thiếu người giải được thì nhắc một lần, đủ người thì thôi", () => {
  const made = quest(), { combat, seen, put } = made, told = () => seen.filter(type => type === "needs").length;
  put(33.6, 6, -4.5);
  expect(told()).toBe(0);
  put(0, 0.5, 20);
  expect(combat.setTeam(["lam", "vy", "da"])).toBe(true);
  put(33.6, 6, -5.5);
  made.play(1);
  expect(told()).toBe(1);
  put(0, 0.5, 20);
  put(33.6, 6, -5.5);
  expect(told()).toBe(2);
});
