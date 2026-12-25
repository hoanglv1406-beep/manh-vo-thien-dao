import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { questStep } from "../src/adventure/Quest";
import { BOSS, DUEL, GUARDS, SLAM, SWEEP, type BossMoveName } from "../src/data/boss";
import { DEFAULT_TEAM, type HeroId } from "../src/data/characters";
import { COMBAT, REACTIONS } from "../src/data/combat";
import { HERO_ACTIONS } from "../src/data/controls";
import { NODE_IDS } from "../src/data/growth";
import { TEMPLE } from "../src/data/quest";
import type { DuelNews } from "../src/enemies/Duel";
import { Growth } from "../src/growth/Growth";
import { cleanSave } from "../src/save/save";
import { captureGame, restoreParty, restoreProgress } from "../src/save/session";
import { village } from "./villageHelpers";
import { quest } from "./adventureHelpers";

const { home, floor, center } = DUEL, MOVES = Object.keys(BOSS.moves) as BossMoveName[];
const hop = (input: { press(): void; release(): void }) => { input.press(); input.release(); };
/** Trận đã mở: cổng xong, người chơi đứng trước mặt tượng ahead mét. */
function duel(ahead = 4, progress = new Progress()) {
  for (const flag of ["metElder", "gateOpen"] as const) progress.flags.add(flag);
  const made = quest([center.x, floor + 0.1, home.z + ahead], progress, { boss: true }), { combat, player } = made, fight = combat.duel!, { boss } = fight;
  const news = () => made.events.flatMap(event => (event.type === "duel" ? [event.what] : []));
  /** Chạy tới khi điều này xảy ra. */
  const until = (test: () => boolean, most = 20) => { made.play(most, () => !test()); expect(test()).toBe(true); };
  const wake = () => { until(() => boss.state === "walk", 3); made.events.length = 0; };
  /** Bắt trùm ra đúng đòn này ngay, từ đúng chỗ. */
  const force = (move: BossMoveName, at: [number, number] = [center.x, center.z], facing = 0) => {
    boss.position.set(at[0], floor, at[1]);
    boss.facing = facing;
    boss.move = move;
    Object.assign(boss, { state: "windup", time: 0 });
    made.events.length = 0;
  };
  const stand = (x: number, z: number) => player.teleport(new THREE.Vector3(x, floor + 0.02, z), 0);
  const lost = () => combat.party.members.reduce((sum, member) => sum + member.maxHp - member.hp, 0);
  return { ...made, fight, boss, news, until, wake, force, stand, lost };
}
/** Gây một vụ Nổ Hơi lên trùm bằng đúng đường của trò chơi. */
const boom = ({ combat, boss }: ReturnType<typeof duel>) => { boss.marks.clear(); boss.marks["rest"] = 0; combat["react"](REACTIONS[0], boss); };

describe("đòn của trùm", () => {
  test("mọi đòn có báo hiệu đủ dài ở cả hai giai đoạn, và chốt hướng sớm", () => {
    const { boss } = duel();
    for (const move of MOVES) for (const second of [false, true]) {
      boss.move = move;
      boss.second = second;
      expect(boss.windup).toBeGreaterThanOrEqual(BOSS.second.least);
      expect(BOSS.moves[move].lockAim).toBeGreaterThanOrEqual(0.35);
    }
  });

  test.each(MOVES)("%s: đứng yên thì trúng, và chỉ trúng sau khi báo hiệu xong", move => {
    const made = duel();
    made.wake();
    made.force(move);
    made.stand(center.x, center.z + 3.4);
    let shown = 0;
    made.play(3, () => { if (made.boss.state === "windup") shown += 1 / 60; return made.lost() === 0; });
    expect(made.lost()).toBeGreaterThan(0);
    expect(shown).toBeGreaterThanOrEqual(BOSS.moves[move].windup - 0.05);
  });

  test("đập tay: chạy ra khỏi vòng sau lúc chốt hướng là thoát", () => {
    const made = duel();
    made.wake();
    made.force("slam");
    made.stand(center.x, center.z + 3.4);
    made.play(2, () => { made.input.y = 0; made.input.x = made.boss.aimLocked ? 1 : 0; return made.boss.state === "windup"; });
    expect(made.lost()).toBe(0);
  });

  test("quét ngang: né xuyên qua, lùi xa, hay đứng sau lưng đều thoát", () => {
    const roll = duel();
    roll.wake();
    roll.force("sweep");
    roll.stand(center.x, center.z + 3.4);
    roll.play(1.4, () => { if (roll.boss.state === "windup" && roll.boss.time > roll.boss.windup - 0.15) roll.input.tap("dodge"); });
    expect(roll.lost()).toBe(0);
    const spots: [number, number][] = [[0, SWEEP.reach + 0.8], [0, -2.5]];
    for (const [x, z] of spots) {
      const made = duel();
      made.wake();
      made.force("sweep");
      made.boss.time = made.boss.windup - 0.3;
      made.stand(center.x + x, center.z + z);
      made.play(0.6);
      expect(made.lost()).toBe(0);
    }
  });

  test("sóng chuông: nhảy đúng lúc thì qua, né thì vẫn trúng, mỗi vòng chỉ trúng một lần", () => {
    const run = (act: (made: ReturnType<typeof duel>, gap: number) => void) => {
      const made = duel();
      made.wake();
      made.force("wave");
      made.stand(center.x, center.z + 8);
      made.play(4, () => { const wave = made.fight.waves.find(({ live }) => live); if (wave) act(made, 8 - wave.radius); });
      return made.lost();
    };
    expect(run((made, gap) => { if (gap < 1.4 && gap > 1) hop(made.input); })).toBe(0);
    expect(run((made, gap) => { if (gap < 0.9 && gap > 0.6) made.input.tap("dodge"); })).toBe(BOSS.moves.wave.damage);
    expect(run(() => {})).toBe(BOSS.moves.wave.damage);
  });

  test("giai đoạn 2 có hai vòng sóng, đủ thưa để nhảy từng vòng", () => {
    const made = duel();
    made.wake();
    made.boss.second = true;
    made.fight["call"] = 99;
    made.force("wave");
    made.stand(center.x, center.z + 8);
    let most = 0;
    made.play(4.4, () => {
      const live = made.fight.waves.filter(wave => wave.live && wave.wait <= 0);
      most = Math.max(most, live.length);
      if (live.some(({ radius }) => 8 - radius < 1.4 && 8 - radius > 1.05)) hop(made.input);
      return !(made.boss.state === "windup" && made.boss.move !== "wave");
    });
    expect(most).toBe(2);
    expect(made.lost()).toBe(0);
  });
});

describe("giáp và giai đoạn", () => {
  test("đủ 3 vụ Nổ Hơi thì choáng đúng 5 giây và mất giáp, rồi giáp liền lại", () => {
    const made = duel(), { boss } = made;
    made.wake();
    expect(boss.armor).toBe(BOSS.armor[0]);
    for (const cracks of [1, 2]) { boom(made); expect(boss.cracks).toBe(cracks); expect(boss.state).not.toBe("stunned"); }
    boom(made);
    expect(boss.state).toBe("stunned");
    expect(boss.armor).toBe(1);
    let time = 0;
    made.combat.freeze = 0;
    made.play(7, () => { if (!made.combat.frozen) time += 1 / 60; return boss.state === "stunned"; });
    expect(time).toBeGreaterThan(BOSS.stun - 0.05);
    expect(time).toBeLessThan(BOSS.stun + 0.1);
    expect(boss.cracks).toBe(0);
    expect(boss.armor).toBe(BOSS.armor[0]);
    expect(made.news().filter(what => what === "stun")).toHaveLength(1);
  });

  test("lửa của Nhiên gặp sương của Mộc làm nứt giáp, như khi chơi thật", () => {
    const made = duel(3), { boss, input } = made;
    made.wake();
    made.play(9, time => {
      made.combat.party.members.forEach(member => { member.hp = member.maxHp; });
      if (time < 0.05) input.tap("hero2");
      if (time > 0.6 && time < 0.7) input.tap("skill");
      if (time > 1.8 && time < 1.9) input.tap("hero3");
      if (time > 2.6 && time < 2.7) input.tap("skill");
      return boss.cracks === 0;
    });
    expect(boss.cracks).toBe(1);
    expect(made.count("reaction")).toBe(1);
  });

  test("Rạn Vỡ cũng làm nứt giáp; Nhật Thực giữ trùm không ra đòn mới 2 giây; Cộng Hưởng không kéo được trùm", () => {
    const made = duel(4), { boss, combat } = made, react = (id: string) => { boss.marks["rest"] = 0; combat["react"](REACTIONS.find(each => each.id === id)!, boss); };
    made.wake();
    react("shatter");
    expect(boss.cracks).toBe(1);
    expect(boss.weak.left).toBeGreaterThan(0);
    const at = boss.position.clone();
    react("resonance");
    react("eclipse");
    expect(boss.cracks).toBe(1);
    Object.assign(boss, { rest: 0 });
    let time = 0;
    made.play(4, () => { if (!combat.frozen) time += 1 / 60; return boss.state === "walk"; });
    expect(time).toBeGreaterThan(1.95);
    expect(boss.position.distanceTo(at)).toBeLessThan(0.4);
  });

  test("trùm không bị đẩy, không bị hất, không bị ngắt đòn", () => {
    const made = duel(), { boss } = made;
    made.wake();
    made.force("slam");
    const at = boss.position.clone();
    boss.hit(500, 1, 0, 20, { lift: 9, stagger: true, stun: 2 });
    made.play(0.3);
    expect(boss.state).toBe("windup");
    expect(boss.position.distanceTo(at)).toBe(0);
  });

  test("xuống nửa máu thì vỡ vỏ đúng một lần, dù một đòn lấy mất nhiều hơn thế", () => {
    const made = duel(), { boss } = made;
    made.wake();
    boss.hit(BOSS.hp * 3, 0, 1, 0);
    expect(boss.hp).toBe(BOSS.hp / 2);
    expect(boss.state).toBe("breaking");
    boss.hit(BOSS.hp, 0, 1, 0);
    expect(boss.hp).toBe(BOSS.hp / 2);
    made.play(BOSS.second.breaking + 0.2);
    expect(boss.second).toBe(true);
    boss.hit(100, 0, 1, 0);
    made.play(1);
    expect(made.news().filter(what => what === "break")).toHaveLength(1);
    expect(boss.hp).toBe(BOSS.hp / 2 - 100);
  });

  test("giai đoạn 2 gọi địch nhỏ, không bao giờ quá 2 con, và gọi lại sau khi dọn sạch", () => {
    const made = duel(), { boss, fight, combat } = made;
    made.wake();
    expect(fight.guards.foes.every(foe => !foe.alive)).toBe(true);
    boss.hit(BOSS.hp, 0, 1, 0);
    const alive = () => fight.guards.foes.filter(foe => foe.alive);
    let most = 0;
    const heal = () => { for (const member of combat.party.members) member.hp = member.maxHp; most = Math.max(most, alive().length); };
    made.play(5, heal);
    expect(alive()).toHaveLength(2);
    for (const foe of alive()) expect(Math.hypot(foe.position.x - center.x, foe.position.z - center.z)).toBeLessThan(TEMPLE.wall.radius);
    for (const foe of alive()) foe.hit(9999, 0, 1, 0);
    made.play(5, heal);
    expect(alive()).toHaveLength(0);
    made.play(GUARDS.every, heal);
    expect(alive().length).toBeGreaterThan(0);
    expect(most).toBe(2);
    expect(made.news().filter(what => what === "summon")).toHaveLength(2);
  });
});

describe("bắt đầu, thua, thắng", () => {
  test("đứng ở trạm thì trùm ngủ và không đánh trúng được, vào sân mới thức", () => {
    const made = duel(4), { boss, combat, player } = made;
    player.teleport(new THREE.Vector3(TEMPLE.station.x, floor + 0.1, TEMPLE.station.z), Math.PI);
    made.play(3);
    made.events.length = 0;
    expect(boss.state).toBe("asleep");
    expect(boss.armor).toBe(0);
    made.input.y = 1;
    made.until(() => boss.state === "rising", 8);
    made.input.y = 0;
    expect(combat.station.id).toBe("den");
    expect(made.news()).toEqual(["wake"]);
  });

  test("thua thì về trạm trước sân đền, đội đầy máu, trùm đầy máu và ngủ lại", () => {
    const made = duel(), { boss, combat, player, fight } = made;
    made.wake();
    boss.hit(BOSS.hp, 0, 1, 0);
    made.play(4.5);
    for (const member of combat.party.members) member.hp = 1;
    combat["hurt"](50, 0, 1);
    combat.fighter.safe = 0;
    made.play(12, () => { combat["hurt"](50, 0, 1); return !combat.party.wiped; });
    expect(combat.party.wiped).toBe(true);
    made.until(() => !combat.party.wiped, 5);
    made.play(1);
    expect(Math.hypot(player.position.x - TEMPLE.station.x, player.position.z - TEMPLE.station.z)).toBeLessThan(1);
    expect(combat.party.members.every(member => member.hp === member.maxHp)).toBe(true);
    expect([boss.state, boss.hp, boss.second]).toEqual(["asleep", BOSS.hp, false]);
    expect(fight.guards.foes.some(foe => foe.alive) || fight.waves.some(wave => wave.live)).toBe(false);
  });

  test("bỏ chạy ra trạm giữa trận thì không được chữa, và trùm đặt lại", () => {
    const made = duel(), { boss, combat, player } = made;
    made.wake();
    boss.hit(3000, 0, 1, 0);
    combat.party.active.hp = 100;
    player.teleport(new THREE.Vector3(TEMPLE.station.x, floor + 0.1, TEMPLE.station.z), 0);
    made.play(DUEL.wait - 0.2);
    expect(combat.party.active.hp).toBe(100);
    made.play(0.5);
    expect([boss.state, boss.hp]).toEqual(["asleep", BOSS.hp]);
    expect(made.news()).toContain("reset");
  });

  test("bị đánh văng ra khỏi sân không tính là bỏ chạy: đủ giờ chạy vào thì trận đấu còn nguyên", () => {
    const made = duel(), { boss, fight } = made;
    made.wake();
    boss.hit(3000, 0, 1, 0);
    const hp = boss.hp, edge = center.z + DUEL.leave - 0.3;
    made.force("slam", [center.x, edge - 4]);
    boss.ahead = 4;
    boss.time = boss.windup - 0.05;
    made.stand(center.x, edge);
    made.play(0.5);
    expect(made.lost()).toBeGreaterThan(0);
    // Ngoài sân nhưng trùm còn với tới: trận vẫn tiếp tục, dù trùm nghỉ lâu tới đâu.
    Object.assign(boss, { state: "recover", time: -30 });
    boss.position.z = center.z + DUEL.roam;
    made.stand(center.x, center.z + DUEL.leave + 0.6);
    made.play(8);
    expect([boss.active, boss.hp]).toEqual([true, hp]);
    // Văng ra ngoài tầm với: còn đủ giờ chạy vào.
    fight["struck"] = DUEL.pushed;
    boss.position.z = center.z;
    made.play(DUEL.pushed + DUEL.wait - 0.8);
    expect([boss.active, boss.hp]).toEqual([true, hp]);
    // Đứng luôn ngoài đó thì vẫn đặt lại.
    made.play(1);
    expect([boss.state, boss.hp, fight.boss.second]).toEqual(["asleep", BOSS.hp, false]);
  });

  test("thắng: nhiệm vụ sang bước nhận mảnh, địch gọi ra tan, nạp lại thì trùm không sống lại", () => {
    const made = duel(), { boss, combat, fight, progress, seen } = made;
    made.wake();
    boss.hit(BOSS.hp, 0, 1, 0);
    made.play(5, () => { for (const member of combat.party.members) member.hp = member.maxHp; });
    boss.hit(BOSS.hp, 0, 1, 0);
    made.play(0.1);
    expect(questStep(progress)).toBe("shard");
    expect(seen).toContain("bossDown");
    made.play(BOSS.dying + 1);
    expect(boss.state).toBe("gone");
    expect(fight.guards.foes.some(foe => foe.alive)).toBe(false);
    combat.rest();
    made.play(1);
    expect(boss.state).toBe("gone");

    const saved = cleanSave(JSON.parse(JSON.stringify(captureGame(combat, progress)))), again = new Progress();
    restoreProgress(saved, again);
    const next = quest([0, 0.5, 20], again, { boss: true });
    next.adventure.restore();
    restoreParty(saved, next.combat, village.world);
    next.put(center.x, floor + 0.1, center.z + 1.5);
    expect(next.combat.duel!.boss.state).toBe("gone");
    expect(next.combat.duel!.active).toBe(false);
    expect(next.adventure.prompt?.kind).toBe("shard");
  });

  test("không đi xuyên qua tượng, và tượng không ra khỏi sân", () => {
    const made = duel(6), { boss, player, input, combat } = made;
    made.play(12, () => {
      for (const member of combat.party.members) member.hp = member.maxHp;
      input.y = 1;
      expect(Math.hypot(player.position.x - boss.position.x, player.position.z - boss.position.z)).toBeGreaterThan(BOSS.radius);
      expect(Math.hypot(boss.position.x - center.x, boss.position.z - center.z)).toBeLessThanOrEqual(DUEL.roam + 1e-6);
      return combat.duel!.active || made.combat.duel!.boss.state === "asleep";
    });
    expect(player.position.y).toBeGreaterThan(floor - 0.2);
  });
});

/** Người chơi máy: phản xạ trễ, né đòn tay, nhảy sóng, đánh khi rảnh, phối Nhiên với Mộc. Đội khác thì cứ kỹ năng ai hồi xong là đổi sang người đó. miss: tỷ lệ không kịp phản ứng. */
function bot(miss: number, seed: number, { team = DEFAULT_TEAM, xp = 0, weapon = 0 }: { team?: readonly HeroId[]; xp?: number; weapon?: number } = {}) {
  const made = duel(5), { boss, combat, player, input, fight } = made, news: DuelNews[] = [], old = team === DEFAULT_TEAM;
  if (!old) { combat.party.choose(team); combat.party.index = 0; combat.fighter.reset(combat.party.active.spec); }
  if (xp || weapon) {
    const growth = new Growth(new Progress());
    growth.earned.xp = xp;
    for (const id of team) { growth.of(id).weapon = weapon; for (const node of NODE_IDS) growth.openNode(id, node); }
    for (const member of combat.party.roster) { member.spec = growth.specOf(member.spec.id); member.hp = member.maxHp = member.spec.hp; }
    combat.party.power = growth.power;
    combat.fighter.reset(combat.party.active.spec);
  }
  let state = seed, planned = "", reacts = true, time = 0, taken = 0, booms = 0;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  made.play(420, now => {
    time = now;
    for (const event of made.events.splice(0)) {
      if (event.type === "duel") news.push(event.what);
      if (event.type === "hurt") taken += event.damage;
      if (event.type === "reaction") booms += 1;
    }
    if (boss.state === "gone" || combat.party.wiped) return false;
    const { position } = player, dx = boss.position.x - position.x, dz = boss.position.z - position.z, far = Math.hypot(dx, dz) || 1;
    const beat = `${news.length} ${boss.state}`;
    if (beat !== planned) { planned = beat; reacts = random() > miss; }
    input.x = input.y = 0;
    const go = (x: number, z: number) => { input.x = x; input.y = -z; };
    const wave = fight.waves.find(({ live, wait, spent }) => live && wait <= 0 && !spent), gap = wave ? Math.hypot(position.x - wave.at.x, position.z - wave.at.z) - wave.radius : -1;
    if (gap > 0.6 && gap < 1.5) { if (reacts) hop(input); return; }
    if (gap >= 1.5 && gap < 4) return;
    if (boss.state === "windup" && boss.move !== "wave" && boss.reaches(position, 0.6)) {
      if (reacts && boss.windup - boss.time < 0.17) input.tap("dodge");
      if (boss.windup - boss.time < 0.5) { go(-dx / far, -dz / far); return; }
    }
    if (!old) {
      const { party } = combat, ready = party.members.findIndex(member => member.hp > 0 && member.cooldown <= 0);
      if (far > 3) go(dx / far, dz / far);
      else if (party.active.energy >= COMBAT.energyMax) input.tap("ultimate");
      else if (ready < 0) input.tap("attack");
      else if (party.index !== ready) input.tap(HERO_ACTIONS[ready]);
      else input.tap("skill");
      return;
    }
    // Phối nguyên tố: Mộc phủ sương rồi Nhiên đốt, còn lại để Lam đánh
    const { party } = combat, [, nhien, moc] = party.members, ready = nhien.cooldown <= 0 && nhien.hp > 0 && moc.cooldown <= 0 && moc.hp > 0;
    if (far > 3) go(dx / far, dz / far);
    else if (boss.marks.mark === "mist" && nhien.hp > 0 && nhien.cooldown <= 0) { if (party.index !== 1) input.tap("hero2"); else input.tap("skill"); }
    else if (ready || (party.index === 2 && moc.cooldown <= 0)) { if (party.index !== 2) input.tap("hero3"); else input.tap("skill"); }
    else if (party.active.energy >= COMBAT.energyMax) input.tap("ultimate");
    else input.tap("attack");
  });
  const hp = combat.party.members.reduce((sum, member) => sum + member.hp / member.maxHp, 0) / 3;
  // Mọi trận dùng chung một bản đồ: tường gốm còn đứng lúc hết trận sẽ chắn đường các trận sau.
  combat.wall.clear();
  return { won: boss.state === "gone", time, hp, left: boss.hp / BOSS.hp, news, taken, booms };
}

describe("độ khó", () => {
  test("người chơi khá thắng được trong vài phút, người đứng yên thì thua", () => {
    const good = [1, 2, 3].map(seed => bot(0.15, seed * 977)), poor = [1, 2].map(seed => bot(0.85, seed * 977));
    if (process.env.BOT) for (const each of [...good, ...poor]) console.log(each.won, each.time.toFixed(0), "s, máu còn", each.hp.toFixed(2), "trùm còn", each.left.toFixed(2), "choáng", each.news.filter(what => what === "stun").length, "mất máu", each.taken, "Nổ Hơi", each.booms, "đòn", each.news.filter(what => what === "windup").length, "sóng", each.news.filter(what => what === "wave").length);
    for (const { won, time, news } of good) {
      expect(won).toBe(true);
      expect(time).toBeGreaterThan(60);
      expect(time).toBeLessThan(300);
      expect(news.filter(what => what === "stun").length).toBeGreaterThan(0);
    }
    const still = duel(3.5);
    still.play(90, () => !still.combat.party.wiped);
    expect(still.combat.party.wiped).toBe(true);
    expect(SLAM.reach).toBeGreaterThan(BOSS.radius);
  }, 60000);

  /** Bảng cân bằng, chỉ chạy khi đặt BOT=1. SEEDS và TEAMS chọn phần cần đo. */
  const teams: Record<string, Parameters<typeof bot>[2]> = {
    "đội cũ": {}, "đội cũ cấp 7": { xp: 1200, weapon: 1 },
    "Thạch Vy Dạ": { team: ["thach", "vy", "da"] }, "Thạch Vy Dạ cấp 7": { team: ["thach", "vy", "da"], xp: 1200, weapon: 1 },
    "Lam Thạch Mộc": { team: ["lam", "thach", "moc"] }, "Vy Dạ Nhiên": { team: ["vy", "da", "nhien"] }, "Dạ Nhiên Mộc": { team: ["da", "nhien", "moc"] }, "Dạ Nhiên Thạch": { team: ["da", "nhien", "thach"] },
    ...Object.fromEntries((["lam", "nhien", "moc", "thach", "vy", "da"] as const).map(id => [`có ${id}`, { team: [id, ...(["lam", "nhien", "moc"] as const).filter(other => other !== id).slice(0, 2)] as HeroId[] }])),
  };
  test.runIf(process.env.BOT).each(Object.entries(teams).filter(([name]) => name.includes(process.env.TEAMS ?? "")))("bảng cân bằng: %s", (name, options) => {
    const runs = Array.from({ length: Number(process.env.SEEDS ?? 4) }, (_, i) => bot(0.15, (i + 1) * 977, options));
    console.log(name, "|", runs.map(({ won, time, hp, taken, booms, news }) => `${won ? "" : "THUA "}${time.toFixed(0)}s máu ${hp.toFixed(2)} mất ${taken} pư ${booms} choáng ${news.filter(what => what === "stun").length}`).join(" | "));
  }, 120000);
});
