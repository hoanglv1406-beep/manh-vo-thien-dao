import { expect, test } from "vitest";
import { MARK_TIME, REACTIONS } from "../src/data/combat";
import { Marks } from "../src/combat/Elements";
import { arena, camp } from "./combatHelpers";

const [STEAM] = REACTIONS;

test("Than Hồng gặp Sương thành Nổ Hơi, theo cả hai thứ tự", () => {
  for (const [first, second] of [["ember", "mist"], ["mist", "ember"]] as const) {
    const marks = new Marks();
    expect(marks.apply(first)).toBeNull();
    expect(marks.apply(first)).toBeNull();
    expect(marks.apply(second)).toBe(STEAM);
    expect(marks.mark).toBeNull();
    // Vừa nổ xong thì nghỉ một nhịp, không nổ lặp.
    expect(marks.apply(first)).toBeNull();
    expect(marks.mark).toBeNull();
    marks.step(STEAM.rest + 0.01);
    marks.apply(first);
    expect(marks.mark).toBe(first);
  }
});

test("dấu tự mất sau một lúc", () => {
  const marks = new Marks();
  marks.apply("ember");
  marks.step(MARK_TIME + 0.1);
  expect(marks.mark).toBeNull();
  expect(marks.apply("mist")).toBeNull();
});

test("đánh thật: Nhiên bấm Q, đổi Mộc bấm Q thì nổ và hất địch văng hơn 3 m; đảo thứ tự cũng vậy", () => {
  for (const [first, second] of [["hero2", "hero3"], ["hero3", "hero2"]] as const) {
    const { combat, input, events, play, count } = arena([camp(["lantern", 0, 12], ["scarecrow", 1.2, 11.4])]);
    for (const foe of combat.foes) foe.hp = 5000;
    input.tap(first);
    play(0.05);
    input.tap("skill");
    play(0.75);
    expect(count("reaction")).toBe(0);
    expect(combat.foes[0].marks.mark).toBe(first === "hero2" ? "ember" : "mist");
    input.tap(second);
    play(0.05);
    input.tap("skill");
    play(1, () => count("reaction") === 0);
    expect(count("reaction")).toBeGreaterThan(0);
    const from = combat.foes.map(foe => foe.position.clone());
    let high = 0;
    play(1.1, () => { high = Math.max(high, combat.foes[0].position.y); });
    combat.foes.forEach((foe, i) => expect(Math.hypot(foe.position.x - from[i].x, foe.position.z - from[i].z), foe.spec.name).toBeGreaterThan(3));
    expect(high).toBeGreaterThan(0.7);
    expect(events.some(event => event.type === "shake" && event.power > 0.9)).toBe(true);
  }
});

test("Lam không để lại dấu, nên không xóa dấu của bạn", () => {
  const { combat, input, play } = arena([camp(["lantern", 0, 13.2])]);
  combat.foes[0].marks.apply("ember");
  input.tap("attack");
  play(0.3);
  expect(combat.foes[0].hp).toBeLessThan(combat.foes[0].spec.hp);
  expect(combat.foes[0].marks.mark).toBe("ember");
});

test("địch bị thổi khỏi đảo thì chết", () => {
  const { combat, play } = arena([{ name: "mép", x: 0, z: 15, leash: 30, foes: [{ kind: "scarecrow", x: 0, z: 28.6 }] }]);
  const [foe] = combat.foes;
  foe.hit(10, 0, 1, 12, { lift: 6 });
  play(4);
  expect(foe.alive).toBe(false);
});
