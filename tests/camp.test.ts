import { expect, test } from "vitest";
import * as THREE from "three";
import { CAMPS, FOE_RULES } from "../src/data/enemies";
import { LANTERN_STATION } from "../src/data/world";
import { Combat } from "../src/combat/Combat";
import { ground } from "../src/world/Village";
import { FakeCombatInput, arena, camp } from "./combatHelpers";
import { DT } from "./helpers";
import { spawnAt, village } from "./villageHelpers";

test("bốn con ở Đảo Diều, đủ hai loại, và một con lẻ ở đầu cầu", () => {
  expect(CAMPS.map(({ foes }) => foes.length).sort()).toEqual([1, 4]);
  expect(new Set(CAMPS.flatMap(({ foes }) => foes.map(foe => foe.kind))).size).toBe(2);
});

test("mọi chỗ sinh địch nằm trên đất thật, cách vật cản ít nhất 1,5 m, xa trạm nghỉ", () => {
  const from = new THREE.Vector3(), way = new THREE.Vector3();
  for (const { foes } of CAMPS) for (const { x, z } of foes) {
    const y = ground(x, z), spot = `${x}, ${z}`;
    expect(Math.abs(20 - village.world.solidRay(from.set(x, y + 20, z), way.set(0, -1, 0), 30)), spot).toBeLessThan(0.3);
    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2;
      way.set(Math.sin(angle), 0, Math.cos(angle));
      for (const high of [0.6, 1.5]) expect(village.world.solidRay(from.set(x, y + high, z), way, 1.5), `${spot} vướng vật cản`).toBe(-1);
      const ex = x + way.x * 1.5, ez = z + way.z * 1.5;
      expect(village.world.solidRay(from.set(ex, y + 1, ez), way.set(0, -1, 0), 2.5), `${spot} sát mép`).toBeGreaterThan(0);
    }
    expect(Math.hypot(x - LANTERN_STATION.x, z - LANTERN_STATION.z)).toBeGreaterThan(20);
  }
});

test("cùng lúc chỉ một con cận chiến và một con bắn xa vung đòn", () => {
  const { combat, play } = arena([camp(["scarecrow", 2, 10], ["scarecrow", -2, 10], ["lantern", 4, 6], ["lantern", -4, 6])]);
  for (const member of combat.party.members) member.hp = 1e6;
  let most = 0;
  play(20, () => {
    for (const kind of ["scarecrow", "lantern"] as const) most = Math.max(most, combat.foes.filter(foe => foe.kind === kind && foe.state === "windup").length);
  });
  expect(most).toBe(1);
});

test("một con thấy người thì cả trại tỉnh; người chạy xa thì trại quay về và đầy máu lại", () => {
  const { combat, player, play } = arena([{ ...camp(["scarecrow", 0, 8], ["lantern", 0, -4]), leash: 14 }]);
  play(0.2);
  expect(combat.foes.every(foe => foe.awake)).toBe(true);
  combat.foes[0].hp = 100;
  player.teleport(new THREE.Vector3(-25, 0, -25));
  play(15);
  expect(combat.foes.every(foe => foe.state === "idle")).toBe(true);
  expect(combat.foes[0].hp).toBe(combat.foes[0].spec.hp);
});

test("trên bản đồ thật: trại Đảo Diều đánh nhau 20 giây mà không con nào rơi hay kẹt, trại xa thì ngủ", () => {
  const player = spawnAt(64, 2, 1), input = new FakeCombatInput();
  const combat = new Combat({ world: village.world, player, ground, station: village.station });
  for (const member of combat.party.members) member.hp = 1e6;
  let strikes = 0;
  for (let time = 0; time < 20; time += DT) {
    combat.step(DT, input, 0);
    strikes += combat.drain().filter(event => event.type === "strike").length;
  }
  const kites = combat.camps[1];
  expect(strikes).toBeGreaterThan(4);
  for (const foe of kites.foes) { expect(foe.alive).toBe(true); expect(Math.abs(foe.position.y - ground(foe.position.x, foe.position.z))).toBeLessThan(0.7); }
  expect(player.respawns).toBe(0);
  player.teleport(village.spawn);
  for (let i = 0; i < 5; i += 1) combat.step(DT, input, 0);
  expect(kites.near).toBe(false);
  expect(FOE_RULES.sleepBeyond).toBeGreaterThan(20);
});
