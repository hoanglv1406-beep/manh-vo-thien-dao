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

test("dấu của Lam nằm cạnh dấu của bạn, không xóa mất: đốt trước, Lam đánh, vẫn nổ được", () => {
  const { combat, input, play } = arena([camp(["lantern", 0, 13.2])]), [foe] = combat.foes;
  foe.marks.apply("ember");
  foe.hp = 5000;
  input.tap("skill");
  play(0.6);
  expect(foe.hp).toBeLessThan(5000);
  expect(foe.marks.list.map(({ mark }) => mark)).toEqual(["ember", "sound"]);
  // Sương khớp được với cả hai: Nổ Hơi đứng trước trong bảng.
  expect(foe.marks.apply("mist")).toBe(STEAM);
});

test("mỗi cặp trong bảng nổ đúng phản ứng của nó, theo cả hai thứ tự; cặp ngoài bảng thì nằm cạnh nhau", () => {
  const all = ["sound", "clay", "light", "ember", "ink", "mist"] as const;
  let found = 0;
  for (const a of all) for (const b of all) {
    if (a === b) continue;
    const marks = new Marks(), spec = REACTIONS.find(({ pair }) => pair.includes(a) && pair.includes(b)) ?? null;
    marks.apply(a);
    expect(marks.apply(b), `${a} ${b}`).toBe(spec);
    if (spec) found += 1; else expect(marks.list.map(({ mark }) => mark)).toEqual([a, b]);
  }
  expect(found).toBe(12);
  expect(REACTIONS.map(({ name }) => name).sort()).toEqual(["Cháy Loang", "Cầu Vồng", "Cộng Hưởng", "Nhật Thực", "Nổ Hơi", "Rạn Vỡ"].sort());
});

test("không quá hai dấu: dấu thứ ba đẩy dấu cũ nhất ra; đánh lại dấu cũ thì dấu đó thành mới", () => {
  const marks = new Marks();
  for (const mark of ["ember", "clay", "ember", "light"] as const) marks.apply(mark);
  expect(marks.list.map(({ mark }) => mark)).toEqual(["ember", "light"]);
  marks.step(MARK_TIME - 1);
  marks.apply("light");
  marks.step(1.1);
  expect(marks.list.map(({ mark }) => mark)).toEqual(["light"]);
});

const spec = (id: string) => REACTIONS.find(each => each.id === id)!;

test("Rạn Vỡ: địch nhận thêm 25% sát thương trong 8 giây rồi thôi", () => {
  const { combat, play } = arena([camp(["scarecrow", 0, 12], ["scarecrow", 1.5, 11])]), [foe, other] = combat.foes;
  const lose = () => { const before = foe.hp = 9000; for (let i = 0; i < 40; i += 1) combat["wound"](foe, 100, "sound", 0, 0, { quiet: true }); return (before - foe.hp) / 40; };
  const plain = lose();
  combat["react"](spec("shatter"), foe);
  expect(other.weak.left).toBeGreaterThan(7);
  expect(lose() / plain).toBeGreaterThan(1.2);
  expect(lose() / plain).toBeLessThan(1.3);
  play(9, () => { for (const each of combat.foes) each.hp = 900; combat.party.active.hp = 900; });
  expect(lose() / plain).toBeLessThan(1.05);
});

test("Nhật Thực: choáng 2 giây cả nhóm, trong lúc đó không con nào ra đòn", () => {
  const { combat, play, count } = arena([camp(["scarecrow", 0, 13], ["scarecrow", 1.5, 12.4])]);
  play(1.2);
  combat["react"](spec("eclipse"), combat.foes[0]);
  let time = 0;
  play(5, () => { if (!combat.frozen) time += 1 / 60; return combat.foes.every(({ state }) => state === "stunned"); });
  expect(time).toBeGreaterThan(1.9);
  expect(time).toBeLessThan(2.1);
  expect(count("strike")).toBe(0);
});

test("Cầu Vồng: hồi 10% máu cả đội, mỗi 6 giây một lần; người gục không tỉnh lại", () => {
  const { combat, play } = arena([camp(["lantern", 0, -25])]), { members } = combat.party, [foe] = combat.foes;
  members[0].hp = 300; members[1].hp = 400; members[2].hp = 0;
  combat["near"] = [foe];
  foe.hp = 9000;
  combat["react"](spec("rainbow"), foe);
  combat["react"](spec("rainbow"), foe);
  expect(members.map(({ hp }) => hp)).toEqual([390, 482, 0]);
  play(6.5);
  combat["react"](spec("rainbow"), foe);
  expect(members[0].hp).toBe(480);
});

test("Cháy Loang: lửa lan hai lượt rồi dừng, không lan tới con đứng xa", () => {
  // Hàng năm con cách nhau 2,6 m, con cuối cách 6 m.
  const { combat, play, count } = arena([camp(...[0, 2.6, 5.2, 7.8, 14].map((x): ["scarecrow", number, number] => ["scarecrow", x, 4]))], { at: [0, 0, 28] });
  for (const foe of combat.foes) foe.hp = 9000;
  combat["near"] = [...combat.foes];
  combat["react"](spec("wildfire"), combat.foes[0]);
  // Giữ cả hàng đứng yên để đo đúng khoảng cách.
  play(6.5, () => { for (const foe of combat.foes) { foe.velocity.set(0, 0, 0); Object.assign(foe, { state: "stunned", stun: 99 }); } });
  expect(combat.foes.map(({ hp }) => hp < 9000)).toEqual([true, true, true, false, false]);
  expect(count("spread")).toBe(2);
  expect(combat.foes.every(({ burn }) => burn.left <= 0)).toBe(true);
});

test("Cộng Hưởng: kéo địch trong 8 mét về sát tâm, con ngoài tầm đứng yên", () => {
  const { combat, play } = arena([camp(["lantern", 0, 10], ["scarecrow", 5, 10], ["scarecrow", -7, 8], ["scarecrow", 0, -2])]), [center, ...others] = combat.foes;
  for (const foe of combat.foes) foe.hp = 9000;
  play(0.05);
  const from = others.map(foe => foe.position.clone()), at = center.position.clone();
  combat["react"](spec("resonance"), center);
  play(0.55);
  expect(center.position.distanceTo(at)).toBeLessThan(0.5);
  expect(others[0].position.distanceTo(at)).toBeLessThan(2.2);
  expect(others[1].position.distanceTo(at)).toBeLessThan(2.6);
  expect(others[2].position.distanceTo(from[2])).toBeLessThan(1);
});

test("địch bị thổi khỏi đảo thì chết", () => {
  const { combat, play } = arena([{ level: 1, name: "mép", x: 0, z: 15, leash: 30, foes: [{ kind: "scarecrow", x: 0, z: 28.6 }] }]);
  const [foe] = combat.foes;
  foe.hit(10, 0, 1, 12, { lift: 6 });
  play(4);
  expect(foe.alive).toBe(false);
});
