import { expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { BOSS, GUARDS } from "../src/data/boss";
import { CHESTS, PUZZLES } from "../src/data/adventure";
import { CAMPS, FOE_LEVEL, foeAt, FOES, type FoeKind } from "../src/data/enemies";
import { LEVEL, LOOT } from "../src/data/growth";
import { ZONES } from "../src/data/regions";
import { Growth } from "../src/growth/Growth";
import { arena, camp } from "./combatHelpers";

const [village] = ZONES;

test("cấp các vùng nối liền nhau từ 1 tới cấp cao nhất", () => {
  expect(ZONES.map(({ name, from, to }) => [name, from, to])).toEqual([["Làng Diều", 1, 5], ["Ruộng Bậc Thang", 5, 10], ["Rừng Tre Sương", 10, 15], ["Tàn Tích Tro", 15, 20]]);
  expect(ZONES.at(-1)!.to).toBe(LEVEL.most);
});

test("mọi địch ở làng nằm trong khoảng cấp của làng, trùm và địch nó gọi ra ở cấp cao nhất", () => {
  for (const { name, level } of CAMPS) { expect(level, name).toBeGreaterThanOrEqual(village.from); expect(level, name).toBeLessThanOrEqual(village.to); }
  expect([BOSS.level, GUARDS.level]).toEqual([village.to, village.to]);
});

test("cấp 1 đúng số gốc; mỗi cấp thêm máu và sát thương, không đổi thời gian báo hiệu", () => {
  for (const kind of Object.keys(FOES) as FoeKind[]) {
    expect(foeAt(kind, 1)).toBe(FOES[kind]);
    const high = foeAt(kind, 11);
    expect(high.hp).toBe(Math.round(FOES[kind].hp * (1 + FOE_LEVEL.hp * 10)));
    expect(high.damage).toBe(Math.round(FOES[kind].damage * (1 + FOE_LEVEL.damage * 10)));
    expect([high.windup, high.speed]).toEqual([FOES[kind].windup, FOES[kind].speed]);
  }
});

test("địch lấy cấp từ trại, không mạnh lên khi đội lên cấp", () => {
  const { combat } = arena([{ ...camp(["scarecrow", 0, 13]), level: 3 }]), [foe] = combat.foes;
  expect(foe.level).toBe(3);
  expect(foe.hp).toBe(foeAt("scarecrow", 3).hp);
  combat.party.power = 2;
  combat.rest();
  expect(foe.hp).toBe(foeAt("scarecrow", 3).hp);
});

test("nhiệm vụ chính cộng nửa số việc phụ là đủ cấp đánh trùm, chỉ nhiệm vụ chính thì gần đủ", () => {
  const progress = new Progress(), growth = new Growth(progress);
  for (const id of PUZZLES) progress.puzzles.add(id);
  progress.flags.add("gateOpen");
  growth.slay("scarecrow");
  expect(growth.level).toBeGreaterThanOrEqual(village.to - 2);
  const foes = CAMPS.slice(1).flatMap(({ foes }) => foes), side = CHESTS.reduce((sum, { kind }) => sum + LOOT.chests[kind].xp, 0) + foes.reduce((sum, { kind }) => sum + LOOT.foes[kind].xp, 0);
  growth.earned.xp += side / 2;
  expect(growth.level).toBe(BOSS.level);
  // Làm hết mọi thứ cũng không vượt trùm quá một cấp.
  growth.earned.xp += side / 2;
  expect(growth.level).toBeLessThanOrEqual(BOSS.level + 1);
});
