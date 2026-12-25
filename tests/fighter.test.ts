import { expect, test } from "vitest";
import * as THREE from "three";
import { COMBAT } from "../src/data/combat";
import { HEROES } from "../src/data/characters";
import type { ActionName } from "../src/combat/Fighter";
import { arena, camp } from "./combatHelpers";

const names = (events: ReturnType<typeof arena>["events"]) => events.flatMap(event => (event.type === "action" ? [event.name] : []));

test("bấm liền ra đủ combo 4 đòn rồi quay lại đòn 1, cho cả ba nhân vật", () => {
  for (let index = 0; index < 3; index += 1) {
    const { input, events, play, combat } = arena();
    input.tap(`hero${index + 1}` as "hero1");
    play(0.1);
    events.length = 0;
    play(4, time => { if (Math.round(time * 60) % 6 === 0) input.tap("attack"); });
    expect(combat.party.index).toBe(index);
    expect(names(events).slice(0, 5)).toEqual(["hit1", "hit2", "hit3", "hit4", "hit1"] satisfies ActionName[]);
  }
});

test("ngừng bấm lâu thì combo bắt đầu lại", () => {
  const { input, events, play } = arena();
  input.tap("attack");
  play(1.2);
  input.tap("attack");
  play(0.3);
  expect(names(events)).toEqual(["hit1", "hit1"]);
});

test("bấm nhanh thì đánh ngay trong bước đó, giữ nút thì nối sang đòn nặng đúng một lần", () => {
  const tap = arena();
  tap.input.tap("attack");
  tap.play(1 / 60);
  expect(names(tap.events)).toEqual(["hit1"]);
  tap.play(1);
  expect(names(tap.events)).toEqual(["hit1"]);

  const hold = arena();
  hold.input.hold("attack");
  hold.play(2.5);
  expect(names(hold.events)).toEqual(["hit1", "heavy"]);
});

test("đòn đánh trúng địch trước mặt, không trúng địch sau lưng hay ngoài tầm", () => {
  const { combat, input, play } = arena([camp(["lantern", 0, 13.2], ["lantern", 0, 17.5], ["lantern", 0, 7])]);
  const [front, back, away] = combat.foes, full = front.spec.hp;
  input.tap("attack");
  play(0.2);
  expect(front.hp).toBeLessThan(full);
  expect(back.hp).toBe(full);
  expect(away.hp).toBe(full);
});

test("không khóa thì đòn vẫn xoay về địch gần, và khựng hình khi trúng", () => {
  const { combat, player, input, play } = arena([camp(["scarecrow", 1.6, 13.9])]);
  input.tap("attack");
  let frozen = 0;
  play(0.4, () => { if (combat.frozen) frozen += 1; });
  expect(combat.foes[0].hp).toBeLessThan(combat.foes[0].spec.hp);
  expect(Math.atan2(1.6 - player.position.x, 13.9 - player.position.z)).toBeCloseTo(player.facing, 0);
  expect(frozen).toBeGreaterThan(1);
  expect(frozen / 60).toBeLessThanOrEqual(COMBAT.freeze.max + 0.02);
});

test("khựng hình: người và địch đứng im, phím bấm lúc đó vẫn được nhớ", () => {
  const { combat, player, input, events, play } = arena([camp(["scarecrow", 0, 13.4])]);
  input.tap("attack");
  play(1, () => !combat.frozen);
  const at = player.position.clone(), foe = combat.foes[0].position.clone(), seen = new THREE.Vector3();
  input.tap("attack");
  combat.step(1 / 60, input, 0);
  for (const alpha of [0, 0.5, 1]) expect(player.renderPosition(alpha, seen).distanceTo(at)).toBeLessThan(1e-6);
  expect(combat.foes[0].position.distanceTo(foe)).toBeLessThan(1e-6);
  play(0.5);
  expect(names(events)).toContain("hit2");
});

test("né đi được hơn 2,5 m, tốn thể lực, hết thể lực thì không né được", () => {
  const { player, input, events, play } = arena();
  const from = player.position.clone();
  input.y = 1;
  input.tap("dodge");
  play(0.05);
  input.y = 0;
  play(0.5);
  expect(player.position.distanceTo(from)).toBeGreaterThan(2.5);
  expect(player.stamina.value).toBeLessThan(100);
  player.stamina.value = 5;
  events.length = 0;
  input.tap("dodge");
  play(0.3);
  expect(names(events)).toEqual([]);
});

test("khung bất tử: chỉ trong đoạn giữa cú né mới không mất máu", () => {
  const { fighter } = arena().combat;
  fighter.start("dodge");
  for (const [time, safe] of [[0, false], [COMBAT.dodge.safeFrom + 0.01, true], [COMBAT.dodge.safeTo - 0.01, true], [COMBAT.dodge.safeTo + 0.02, false]] as const) {
    fighter.time = time;
    expect(fighter.invulnerable, `lúc ${time}`).toBe(safe);
  }
});

test("né cắt được đòn đang đánh, chạy đi cắt được đoạn thu đòn", () => {
  const { combat, input, events, play } = arena();
  input.tap("attack");
  play(0.1);
  input.tap("dodge");
  play(0.05);
  expect(names(events)).toEqual(["hit1", "dodge"]);
  play(0.6);
  input.tap("attack");
  play(0.05);
  input.y = 1;
  play(0.3);
  expect(combat.fighter.action).toBeNull();
});

test("đánh và né sát mép không làm rơi", () => {
  const { player, input, play } = arena([], { at: [0, 0, 29] });
  input.y = -1;
  play(0.1);
  input.y = 0;
  for (const key of ["dodge", "attack", "attack", "dodge", "attack"] as const) {
    if (key === "dodge") { input.y = -1; input.tap(key); play(0.02); input.y = 0; } else input.tap(key);
    play(0.6);
  }
  expect(player.respawns).toBe(0);
  expect(player.state).toBe("ground");
});

test("bấm đánh ngay trước khi chạm đất thì ra đòn khi tiếp đất, đang leo thì không đánh", () => {
  const air = arena([], { at: [0, 0.7, 15] });
  air.combat.fighter.reset();
  air.player.teleport(new THREE.Vector3(0, 0.6, 15));
  air.input.tap("attack");
  air.play(0.5);
  expect(names(air.events)).toEqual(["hit1"]);

  const wall = arena([], { at: [0, 0, -9.4] });
  wall.input.y = 1;
  wall.play(1);
  expect(wall.player.state).toBe("climb");
  wall.input.tap("attack");
  wall.play(0.2);
  expect(names(wall.events)).toEqual([]);
  expect(wall.player.state).toBe("climb");
});

test("mỗi đòn có báo trước, có lúc nối đòn hợp lý", () => {
  for (const hero of HEROES) for (const move of [...hero.hits, hero.heavy, hero.skill, hero.ultimate]) {
    const total = move.windup + move.active + move.recover;
    expect(move.chain).toBeLessThanOrEqual(total);
    expect(move.chain).toBeGreaterThanOrEqual(move.windup + (move.active * (move.hits - 1)) / move.hits);
  }
});
