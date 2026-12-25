import { expect, test } from "vitest";
import * as THREE from "three";
import { COMBAT } from "../src/data/combat";
import { Party } from "../src/combat/Party";
import { arena, camp } from "./combatHelpers";

test("đổi người ngay lập tức, giữ nguyên vị trí, vận tốc và hướng", () => {
  const { combat, player, input, play } = arena();
  input.y = 1;
  play(0.8);
  const at = player.position.clone(), speed = player.velocity.length(), { facing } = player;
  input.tap("hero2");
  play(1 / 60);
  expect(combat.party.active.spec.id).toBe("nhien");
  expect(player.position.distanceTo(at)).toBeLessThan(0.15);
  expect(player.velocity.length()).toBeCloseTo(speed, 1);
  expect(player.facing).toBeCloseTo(facing, 2);
});

test("đổi người khi đang leo và đang lượn thì vẫn leo, vẫn lượn", () => {
  const climb = arena([], { at: [0, 0, -9.4] });
  climb.input.y = 1;
  climb.play(1);
  expect(climb.player.state).toBe("climb");
  climb.input.tap("hero3");
  climb.play(0.1);
  expect(climb.combat.party.active.spec.id).toBe("moc");
  expect(climb.player.state).toBe("climb");

  const glide = arena([], { at: [0, 0, 15] });
  glide.player.teleport(new THREE.Vector3(0, 14, 15));
  glide.input.press();
  glide.play(1);
  expect(glide.player.state).toBe("glide");
  const { stamina } = glide.player, left = stamina.value;
  glide.input.tap("hero2");
  glide.play(0.1);
  expect(glide.combat.party.active.spec.id).toBe("nhien");
  expect(glide.player.state).toBe("glide");
  expect(stamina.value).toBeCloseTo(left, -1);
});

test("đổi giữa đòn thì cắt đòn; bấm dồn thì chờ hết thời gian đổi rồi mới đổi", () => {
  const { combat, input, play } = arena();
  input.tap("attack");
  play(0.05);
  input.tap("hero2");
  play(1 / 60);
  expect(combat.fighter.action).toBeNull();
  input.tap("hero3");
  play(0.1);
  expect(combat.party.index).toBe(1);
  play(COMBAT.swapWait);
  expect(combat.party.index).toBe(2);
});

test("hồi chiêu và năng lượng riêng từng người", () => {
  const { combat, input, events, play } = arena(), { members } = combat.party;
  input.tap("skill");
  play(0.1);
  expect(members[0].cooldown).toBeGreaterThan(6);
  expect(members[1].cooldown).toBe(0);
  play(1);
  events.length = 0;
  input.tap("skill");
  input.tap("ultimate");
  play(0.4);
  expect(events.filter(event => event.type === "action")).toEqual([]);
  members[0].energy = COMBAT.energyMax;
  input.tap("ultimate");
  play(0.1);
  expect(events.some(event => event.type === "action" && event.name === "ultimate")).toBe(true);
  expect(members[0].energy).toBe(0);
});

test("gục thì đổi sang người còn sống, người gục không chọn lại được", () => {
  const { combat, input, play } = arena([camp(["scarecrow", 0, 13.2])]);
  combat.party.members[0].hp = 1;
  play(8, () => combat.party.index === 0);
  expect(combat.party.index).toBe(1);
  expect(combat.party.members[0].hp).toBe(0);
  expect(combat.party.members[1].hp).toBe(combat.party.members[1].spec.hp);
  input.tap("hero1");
  play(0.7);
  expect(combat.party.index).toBe(1);
});

test("gục cả đội: màn hình tối, hồi sinh ở trạm với đầy máu, trại đặt lại", () => {
  let revived = 0;
  const { combat, player, play, count } = arena([camp(["scarecrow", 0, 13.2])], { onRevive: () => { revived += 1; } });
  for (const member of combat.party.members) member.hp = 1;
  combat.foes[0].hp = 300;
  let dark = 0;
  play(30, () => { dark = Math.max(dark, combat.dark); return revived === 0; });
  expect(count("wipe")).toBe(1);
  expect(dark).toBeGreaterThan(0.8);
  expect(revived).toBe(1);
  expect(player.position.distanceTo(new THREE.Vector3(20, 0, 20))).toBeLessThan(0.3);
  expect(combat.party.members.every(member => member.hp === member.spec.hp)).toBe(true);
  expect(combat.foes[0].hp).toBe(combat.foes[0].spec.hp);
  play(1);
  expect(combat.dark).toBe(0);
  expect(player.state).toBe("ground");
});

test("đứng ở trạm thì cả đội hồi máu, người gục tỉnh lại", () => {
  const { combat, play } = arena([], { station: { point: new THREE.Vector3(0, 0, 16), facing: 0 } });
  combat.party.members[1].hp = 0;
  combat.party.members[2].hp = 100;
  play(4);
  expect(combat.party.members.every(member => member.hp === member.spec.hp)).toBe(true);
});

test("hồi máu thường không làm người gục tỉnh lại", () => {
  const party = new Party();
  party.members[1].hp = 0;
  party.members[2].hp = 10;
  party.heal(0.2);
  expect(party.members[1].hp).toBe(0);
  expect(party.members[2].hp).toBeGreaterThan(200);
});
