import * as THREE from "three";
import { expect, test } from "vitest";
import { CombatVfx } from "../src/combat/CombatVfx";
import type { CombatEvent } from "../src/combat/Combat";
import { REACTIONS } from "../src/data/combat";
import { DEFAULT_TEAM, HEROES } from "../src/data/characters";
import { arena, camp } from "./combatHelpers";

test("hiệu ứng của mọi phản ứng chạy được từ đầu tới cuối", () => {
  const { combat } = arena(), vfx = new CombatVfx(combat, () => 0), at = new THREE.Vector3(0, 0, 10), feet = new THREE.Vector3(0, 0, 15);
  expect(REACTIONS).toHaveLength(6);
  for (const spec of REACTIONS) {
    vfx.handle({ type: "reaction", spec, at } as unknown as CombatEvent, feet);
    for (let i = 0; i < 90; i += 1) vfx.update(1 / 60, 0, feet);
  }
});

test("hiệu ứng mọi đòn của ba người mới chạy được, và dọn sạch khi xong", () => {
  const { combat, player, input, events, play } = arena([camp(["scarecrow", 0, 11])], { at: [0, 0, 15] }), vfx = new CombatVfx(combat, () => 0), feet = new THREE.Vector3(), seen = new Set<string>();
  const run = (seconds: number) => play(seconds, () => {
    // Địch đứng chịu trận, nếu không cú đánh của nó cắt mất kỹ năng.
    combat.fighter.safe = 1;
    for (const event of events.splice(0)) { seen.add(event.type); vfx.handle(event, player.renderPosition(1, feet)); }
    vfx.update(1 / 60, 1, player.renderPosition(1, feet));
  }, 0);
  combat.camps[0].foes[0].hp = 1e6;
  for (const id of HEROES.map(({ id }) => id).filter(id => !DEFAULT_TEAM.includes(id))) {
    combat.party.choose([id, "nhien", "moc"]);
    combat.fighter.reset(combat.party.active.spec);
    player.teleport(new THREE.Vector3(0, 0, 15), Math.PI);
    for (let i = 0; i < 5; i += 1) { input.tap("attack"); run(0.5); }
    input.hold("attack"); run(1.3); input.letGo("attack"); run(1);
    input.tap("skill"); run(1.2);
    combat.party.active.energy = 100;
    input.tap("ultimate"); run(4);
  }
  for (const type of ["loose", "thud", "flare", "cut", "blink", "blind", "wall", "ward"]) expect(seen, type).toContain(type);
  combat.rest();
  run(9);
  const solids = ["khối gốm", "tên sáng"].map(name => vfx.group.getObjectByName(name) as THREE.InstancedMesh);
  expect(solids.map(({ count, visible }) => [count, visible])).toEqual([[0, false], [0, false]]);
});
