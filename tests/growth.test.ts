import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { CHESTS, PUZZLES } from "../src/data/adventure";
import { HEROES } from "../src/data/characters";
import { LEVEL, LOOT, NODE_IDS, TREES, WEAPON } from "../src/data/growth";
import { Growth } from "../src/growth/Growth";
import { readSave } from "../src/save/save";
import { captureGame, restoreGrowth, restoreParty, restoreProgress } from "../src/save/session";
import { quest } from "./adventureHelpers";
import { arena, camp } from "./combatHelpers";
import { village } from "./villageHelpers";

const fresh = (xp = 0, copper = 0) => { const growth = new Growth(new Progress()); Object.assign(growth.earned, { xp, copper }); return growth; };
const sample = (version: number) => {
  const read = readSave(readFileSync(new URL(`./saves/v${version}.json`, import.meta.url), "utf8"));
  if (read.status !== "ready") throw new Error(read.status);
  return read.data;
};

describe("cấp chung", () => {
  test("cấp 1, chưa nâng gì: đúng bản gốc, không lệch một số nào", () => {
    const growth = fresh();
    expect(growth.level).toBe(1);
    expect(growth.power).toBe(1);
    for (const hero of HEROES) expect(growth.specOf(hero.id)).toBe(hero);
  });

  test("lên cấp thì máu và sát thương cùng tăng; dừng ở cấp cao nhất", () => {
    const growth = fresh(LEVEL.need(1) + LEVEL.need(2) + 5), [lam] = HEROES, spec = growth.specOf("lam");
    expect(growth.rank).toEqual({ level: 3, have: 5, need: LEVEL.need(3) });
    expect(spec.hp).toBe(954);
    expect(spec.hits[0].damage).toBeCloseTo(lam.hits[0].damage * 1.06);
    expect(spec.hits[0].windup).toBe(lam.hits[0].windup);
    growth.earned.xp = 1e8;
    expect(growth.rank).toEqual({ level: LEVEL.most, have: 0, need: 0 });
  });

  test("rương, câu đố, trùm cho kinh nghiệm suy từ việc đã làm, không cộng hai lần", () => {
    const progress = new Progress(), growth = new Growth(progress);
    for (const { id } of CHESTS) progress.chests.add(id);
    for (const id of PUZZLES) progress.puzzles.add(id);
    progress.flags.add("bossDown");
    const all = growth.total.xp;
    expect(growth.total.xp).toBe(all);
    expect(growth.earned.xp).toBe(0);
    // Làm hết mọi thứ ở làng thì lên khoảng cấp 6–7, còn chỗ cho các vùng sau.
    expect(growth.level).toBeGreaterThanOrEqual(6);
    expect(growth.level).toBeLessThanOrEqual(8);
  });

  test("hạ địch trong trại được kinh nghiệm và đồng", () => {
    const growth = fresh(), { combat } = arena([camp(["scarecrow", 0, 15])], { onSlain: foe => growth.slay(foe.kind) });
    combat["wound"](combat.foes[0], 99999, "ember", 0, 1, {});
    expect(growth.earned).toEqual(LOOT.foes.scarecrow);
  });
});

describe("vũ khí và cây kỹ năng", () => {
  test("nâng vũ khí trừ đúng đồng, thiếu thì không nâng, hết bậc thì thôi", () => {
    const growth = fresh(0, WEAPON.costs[0] + 1);
    expect(growth.upgradeWeapon("lam")).toBe(true);
    expect(growth.copper).toBe(1);
    expect(growth.upgradeWeapon("lam")).toBe(false);
    expect(growth.specOf("lam").heavy.damage).toBeCloseTo(HEROES[0].heavy.damage * 1.08);
    expect(growth.specOf("nhien")).toBe(HEROES[1]);
    growth.earned.copper = 1e6;
    while (growth.upgradeWeapon("lam")) { /* tới bậc cuối */ }
    expect(growth.of("lam").weapon).toBe(WEAPON.costs.length);
    expect(growth.weaponCost("lam")).toBeNull();
  });

  test("ô sau cần ô trước, hết điểm thì không mở được; điểm riêng từng người; học lại lấy lại đủ điểm", () => {
    const growth = fresh([1, 2, 3, 4, 5].reduce((sum, level) => sum + LEVEL.need(level), 0));
    expect(growth.level).toBe(6);
    expect(growth.pointsLeft("moc")).toBe(2);
    expect(growth.nodeState("moc", "ky-2")).toBe("needsFirst");
    expect(growth.openNode("moc", "ky-2")).toBe(false);
    expect(growth.openNode("moc", "ky-1")).toBe(true);
    expect(growth.openNode("moc", "ky-1")).toBe(false);
    expect(growth.openNode("moc", "ky-2")).toBe(true);
    expect(growth.nodeState("moc", "don-1")).toBe("needsPoint");
    expect(growth.pointsLeft("lam")).toBe(2);
    growth.relearn("moc");
    expect(growth.pointsLeft("moc")).toBe(2);
  });

  test("bản lưu ghi ô thừa điểm hoặc thiếu ô trước thì ô đó không có tác dụng", () => {
    const growth = fresh(LEVEL.need(1) + LEVEL.need(2));
    for (const id of ["don-2", "ky-1", "chieu-1", "ô lạ"]) growth.of("lam").nodes.add(id);
    expect(growth.opened("lam")).toEqual(["ky-1"]);
  });

  test("ô nào cũng làm đổi chỉ số của đúng người đó và không đụng bản gốc", () => {
    const before = JSON.stringify(HEROES);
    for (const { id } of HEROES) for (const node of NODE_IDS) {
      const spec = structuredClone(HEROES.find(hero => hero.id === id)!), plain = JSON.stringify(spec);
      TREES[id][node].change(spec);
      expect(JSON.stringify(spec), `${id} ${node}`).not.toBe(plain);
    }
    expect(JSON.stringify(HEROES)).toBe(before);
  });
});

describe("bản lưu", () => {
  test("bản lưu phiên bản 2 luôn đọc được (file mẫu này không bao giờ sửa)", () => {
    const data = sample(2), progress = new Progress(), growth = new Growth(progress), { combat } = quest(undefined, progress);
    expect(data.team).toEqual(["moc", "lam", "nhien"]);
    restoreProgress(data, progress);
    restoreGrowth(data, growth);
    restoreParty(data, combat, village.world);
    expect(combat.party.team).toEqual(["moc", "lam", "nhien"]);
    expect(combat.party.active.spec.id).toBe("moc");
    expect(growth.of("moc").weapon).toBe(2);
    // Lưu lại thì không mất gì, kể cả người mà bản game này không biết.
    const again = captureGame(combat, progress, growth);
    expect(again.growth).toEqual(data.growth);
    expect(again.team).toEqual(data.team);
  });

  test("bản lưu bước 3: vẫn đội cũ, được tính đủ kinh nghiệm từ việc đã làm", () => {
    const data = sample(1), progress = new Progress(), growth = new Growth(progress);
    expect(data.team).toEqual(["lam", "nhien", "moc"]);
    restoreProgress(data, progress);
    restoreGrowth(data, growth);
    expect(growth.total.xp).toBe(2 * LOOT.chests.common.xp + LOOT.puzzle.xp);
    expect(growth.level).toBe(2);
  });

  test("bản lưu có đội sai (thiếu, trùng, người lạ) thì về đội mặc định", () => {
    for (const team of [[], ["lam"], ["lam", "lam", "moc"], ["lam", "moc", "ai đó"]]) {
      const { combat } = arena();
      restoreParty({ ...sample(2), team }, combat, village.world);
      expect(combat.party.team, team.join()).toEqual(["lam", "nhien", "moc"]);
    }
  });
});

describe("đổi đội hình", () => {
  test("đổi thứ tự thì người đang ra sân vẫn là người đó", () => {
    const { combat, player, events, play } = arena(), at = player.position.clone();
    expect(combat.setTeam(["moc", "nhien", "lam"])).toBe(true);
    play(0.1);
    expect(combat.party.active.spec.id).toBe("lam");
    expect(combat.party.index).toBe(2);
    expect(events.some(({ type }) => type === "swap")).toBe(false);
    expect(player.position.distanceTo(at)).toBeLessThan(0.05);
  });

  test("không đổi được khi địch đang đuổi, khi vừa trúng đòn, khi đã gục cả đội", () => {
    const { combat, play } = arena([camp(["scarecrow", 0, 10])], {}), next = ["moc", "nhien", "lam"];
    play(0.3);
    expect(combat.teamLock).toBe("fighting");
    expect(combat.setTeam(next)).toBe(false);
    combat["wound"](combat.foes[0], 99999, "ember", 0, 1, {});
    play(1);
    expect(combat.teamLock).toBeNull();
    combat["hurt"](10, 0, 1);
    expect(combat.teamLock).toBe("hurt");
    play(3.2);
    expect(combat.setTeam(next)).toBe(true);
    for (const member of combat.party.members) member.hp = 1;
    for (let i = 0; i < 3; i += 1) { combat.fighter.safe = 0; combat["hurt"](10, 0, 1); }
    expect(combat.teamLock).toBe("down");
  });

  test("lên cấp trong lúc chơi: máu tối đa tăng, máu đang có tăng theo, báo một lần", () => {
    const progress = new Progress(), growth = new Growth(progress), { combat, adventure, seen, play } = quest(undefined, progress), [lam] = combat.party.members;
    Object.assign(adventure["options"], { growth });
    lam.hp = 500;
    growth.earned.xp = LEVEL.need(1);
    adventure.applyRewards();
    adventure.applyRewards();
    expect(lam.maxHp).toBe(927);
    expect(Math.round(lam.hp)).toBe(527);
    play(0.1);
    expect(combat.fighter.spec).toBe(lam.spec);
    expect(seen.filter(type => type === "level")).toHaveLength(1);
  });
});
