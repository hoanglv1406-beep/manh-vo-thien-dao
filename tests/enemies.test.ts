import { expect, test } from "vitest";
import { FOES, type FoeKind } from "../src/data/enemies";
import { arena, camp } from "./combatHelpers";

test("không đòn nào gây sát thương trước khi hết báo hiệu", () => {
  for (const kind of ["scarecrow", "lantern"] as FoeKind[]) {
    const { combat, play, events, count } = arena([camp([kind, 0, kind === "lantern" ? 8 : 13])]), [foe] = combat.foes;
    let warned = 0, hurtAt = -1;
    play(12, time => {
      if (foe.state === "windup") warned += 1 / 60;
      if (count("hurt")) { hurtAt = time; return false; }
      if (!count("strike") && foe.state !== "windup") warned = 0;
    });
    expect(hurtAt, FOES[kind].name).toBeGreaterThan(0);
    expect(warned).toBeGreaterThanOrEqual(FOES[kind].windup - 0.03);
    expect(FOES[kind].windup).toBeGreaterThanOrEqual(0.7);
    expect(events.findIndex(event => event.type === "strike")).toBeLessThan(events.findIndex(event => event.type === "hurt"));
  }
});

test("né ngay lúc bù nhìn ra đòn thì không mất máu, đứng im thì mất", () => {
  const fight = (dodge: boolean) => {
    const { combat, input, play, count } = arena([camp(["scarecrow", 0, 13])]), [foe] = combat.foes;
    let done = false;
    play(10, () => {
      if (dodge && !done && foe.state === "windup" && foe.time > foe.spec.windup - 0.13) { input.tap("dodge"); done = true; }
      return count("strike") === 0;
    });
    expect(count("strike")).toBe(1);
    return combat.party.active.hp;
  };
  expect(fight(false)).toBeLessThan(900);
  expect(fight(true)).toBe(900);
});

test("bước ngang sau khi địch chốt hướng thì cầu tro bay trượt", () => {
  const { combat, input, play, count } = arena([camp(["lantern", 0, 7])]), [foe] = combat.foes;
  play(10, () => { if (foe.aimLocked) input.x = 1; return count("burst") === 0; });
  expect(count("burst")).toBe(1);
  expect(count("hurt")).toBe(0);
});

test("đòn nhanh không ngắt được địch đang vung, đòn nặng thì ngắt", () => {
  const { combat, play } = arena([camp(["scarecrow", 0, 13])]), [foe] = combat.foes;
  play(10, () => foe.state !== "windup");
  foe.hit(1, 0, -1, 1);
  expect(foe.state).toBe("windup");
  foe.hit(1, 0, -1, 1, { stagger: true });
  expect(foe.state).not.toBe("windup");
});

test("Đèn Tro giữ khoảng cách, Bù Nhìn áp sát", () => {
  const { combat, player, play } = arena([camp(["lantern", 3, 12.5], ["scarecrow", -5, 8])]);
  for (const member of combat.party.members) member.hp = 1e6;
  play(6);
  const far = combat.foes.map(foe => foe.position.distanceTo(player.position));
  expect(far[0]).toBeGreaterThan(4);
  expect(far[1]).toBeLessThan(4);
});

test("địch không tự bước khỏi mép và không xuyên tường", () => {
  const { combat, player, play } = arena([camp(["scarecrow", 5, 26], ["lantern", -5, 27])], { at: [0, 0, 28] });
  for (const member of combat.party.members) member.hp = 1e6;
  play(12);
  for (const foe of combat.foes) { expect(foe.alive).toBe(true); expect(foe.position.y).toBeGreaterThan(-0.2); }
  expect(player.respawns).toBe(0);
});

test("trúng đòn khi đang tung kỹ năng: mất máu nhưng chiêu vẫn ra", () => {
  const { combat, input, play, events, count } = arena([camp(["scarecrow", 0, 13])]), [foe] = combat.foes, { windup } = FOES.scarecrow;
  combat.party.swap(1, true);
  combat.fighter.reset(combat.party.active.spec);
  play(8, () => {
    if (foe.state === "windup" && foe.time > windup - 0.1) { input.tap("skill"); return false; }
  });
  play(0.8);
  expect(count("hurt")).toBe(1);
  expect(events.some(event => event.type === "beat" && event.name === "skill")).toBe(true);
  expect(events.findIndex(event => event.type === "hurt")).toBeLessThan(events.findIndex(event => event.type === "beat" && event.name === "skill"));
});
