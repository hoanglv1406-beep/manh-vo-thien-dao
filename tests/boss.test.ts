import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { questStep } from "../src/adventure/Quest";
import { BOSS, DUEL, GUARDS, SLAM, SWEEP, type BossMoveName } from "../src/data/boss";
import { DEFAULT_TEAM, HEROES, type HeroId } from "../src/data/characters";
import { COMBAT, REACTIONS } from "../src/data/combat";
import { HERO_ACTIONS } from "../src/data/controls";
import { FOE_LEVEL } from "../src/data/enemies";
import { LEVEL, NODE_IDS } from "../src/data/growth";
import { TEMPLE } from "../src/data/quest";
import { BossView } from "../src/enemies/BossView";
import type { DuelNews } from "../src/enemies/Duel";
import { Growth } from "../src/growth/Growth";
import { cleanSave } from "../src/save/save";
import { captureGame, restoreParty, restoreProgress } from "../src/save/session";
import { village } from "./villageHelpers";
import { quest } from "./adventureHelpers";
import { DT } from "./helpers";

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

  test.each(HEROES.map(({ id }) => id))("đòn nặng của %s làm nứt giáp đúng một phần tư vết mỗi lần vung", id => {
    const made = duel(2.6), { boss, combat, input, player } = made;
    combat.party.choose([id, ...HEROES.map(hero => hero.id).filter(other => other !== id).slice(0, 2)]);
    combat.party.index = 0;
    combat.fighter.reset(combat.party.active.spec);
    made.wake();
    made.stand(boss.position.x, boss.position.z + 2.6);
    player.facing = Math.PI;
    Object.assign(boss, { state: "recover", time: -30 });
    input.hold("attack");
    made.play(1.8, () => { boss.marks.clear(); return !(combat.fighter.action === "aim" && combat.fighter.draw >= 1); });
    input.letGo("attack");
    made.play(1.4, () => { boss.marks.clear(); });
    expect(made.events.filter(event => event.type === "action" && event.name === "heavy")).toHaveLength(1);
    expect(boss.cracks).toBe(COMBAT.heavyCrack);
    expect(made.news()).toEqual(["chip"]);
  });

  test("đòn thường không làm nứt; mười hai đòn nặng thì choáng ngắn; vết cuối là Nổ Hơi thì choáng đủ 5 giây", () => {
    const made = duel(), { boss } = made;
    made.wake();
    boss.hit(100, 0, 1, 0);
    expect(boss.cracks).toBe(0);
    for (let i = 0; i < 11; i += 1) boss.crack(COMBAT.heavyCrack);
    expect([boss.cracks, boss.state]).toEqual([2.75, "walk"]);
    boss.crack(COMBAT.heavyCrack);
    expect([boss.state, boss.stunTime, boss.armor]).toEqual(["stunned", BOSS.worn, 1]);
    made.combat.freeze = 0;
    made.play(BOSS.worn + 0.2);
    expect([boss.state, boss.cracks]).not.toContain("stunned");
    expect(made.news().filter(what => what === "chip")).toHaveLength(9);
    expect(made.news().filter(what => what === "crack")).toHaveLength(3);
    for (let i = 0; i < 9; i += 1) boss.crack(COMBAT.heavyCrack);
    boom(made);
    expect([boss.state, boss.stunTime]).toEqual(["stunned", BOSS.stun]);
  });

  test("vết nứt trên thân dài ra theo từng phần tư, vỡ hết khi đủ ba vết", () => {
    const made = duel(), { boss, player } = made, view = new BossView(boss), bones = view["model"].cracks;
    made.wake();
    const shown = () => { view.update(1 / 60, 1, player.position); return bones.filter(({ scale }) => scale.x > 0.5).length; };
    expect(bones).toHaveLength(BOSS.cracks * 4);
    expect(shown()).toBe(0);
    for (let i = 1; i <= 11; i += 1) { boss.crack(0.25); expect(shown()).toBe(i); }
    boss.crack(1);
    expect(shown()).toBe(12);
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
    expect(boss.cracks).toBe(1.5);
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

/** Đòn thường thứ mấy thì nối sang đòn nặng; late: chờ vung xong cú đó rồi mới giữ nút (người có thế thủ, thế ngắm). */
const PLAN: Record<HeroId, { after: number; late: boolean }> = { lam: { after: 4, late: false }, nhien: { after: 1, late: false }, moc: { after: 1, late: false }, thach: { after: 1, late: true }, vy: { after: 1, late: true }, da: { after: 1, late: false } };
interface BotOptions { team?: readonly HeroId[]; /** Cấp đội, mặc định 1. */ level?: number; /** Bậc vũ khí cả đội. */ weapon?: number }

/**
 * Người chơi máy: phản xạ trễ, né đòn tay, nhảy sóng, ai hồi chiêu xong thì ra, nửa số lượt đánh nối sang đòn nặng,
 * uống bình khi hai người dưới 40% máu. miss: tỷ lệ không kịp phản ứng.
 */
function bot(miss: number, seed: number, { team = DEFAULT_TEAM, level = 1, weapon = 0 }: BotOptions = {}) {
  const made = duel(5), { boss, combat, player, input, fight } = made, { party, fighter } = combat, news: DuelNews[] = [];
  party.choose(team);
  party.index = 0;
  if (level > 1 || weapon) {
    const growth = new Growth(new Progress());
    growth.earned.xp = Array.from({ length: level - 1 }, (_, i) => LEVEL.need(i + 1)).reduce((a, b) => a + b, 0);
    for (const id of team) { growth.of(id).weapon = weapon; for (const node of NODE_IDS) growth.openNode(id, node); }
    for (const member of party.roster) { member.spec = growth.specOf(member.spec.id); member.hp = member.maxHp = member.spec.hp; }
    party.power = growth.power;
  }
  fighter.reset(party.active.spec);
  let state = seed, planned = "", reacts = true, time = 0, begun = 0, taken = 0, booms = 0, heavies = 0, drunk = 0, heavy = true, swing = 0, stunned = 0;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647, stuns: number[] = [];
  made.play(420, now => {
    time = now;
    for (const event of made.events.splice(0)) {
      if (event.type === "duel") { news.push(event.what); if (event.what === "stun") stuns.push(boss.stunTime); }
      if (event.type === "hurt") taken += event.damage;
      if (event.type === "reaction") booms += 1;
      if (event.type === "action" && event.name === "heavy") heavies += 1;
      if (event.type === "flask" && event.what === "drunk") drunk += 1;
    }
    if (boss.state === "gone" || boss.state === "dying" || party.wiped) return false;
    if (!begun && boss.active) begun = now;
    if (boss.state === "stunned") stunned += DT;
    const { position } = player, dx = boss.position.x - position.x, dz = boss.position.z - position.z, far = Math.hypot(dx, dz) || 1, { id } = party.active.spec;
    const beat = `${boss.state} ${boss.move} ${boss["repeats"]}`;
    if (beat !== planned) { planned = beat; reacts = random() > miss; }
    input.x = input.y = 0;
    const go = (x: number, z: number) => { input.x = x; input.y = -z; };
    /** Trả về true khi phải giữ nút Đánh. */
    const act = (): boolean => {
      if (fighter.action === "drink") return false;
      const wave = fight.waves.find(({ live, wait, spent }) => live && wait <= 0 && !spent), gap = wave ? Math.hypot(position.x - wave.at.x, position.z - wave.at.z) - wave.radius : -1;
      if (gap > 0.6 && gap < 1.5) { if (reacts) hop(input); return false; }
      if (gap >= 1.5 && gap < 4) return false;
      if (boss.state === "windup" && boss.move !== "wave" && boss.reaches(position, 0.6)) {
        if (reacts && boss.windup - boss.time < 0.17) input.tap("dodge");
        if (boss.windup - boss.time < 0.5) { go(-dx / far, -dz / far); return false; }
      }
      const standing = party.members.filter(({ hp }) => hp > 0), low = standing.filter(({ hp, maxHp }) => hp < maxHp * 0.4).length;
      if (combat.flasks > 0 && low >= Math.min(2, standing.length) && boss.state !== "windup" && !fighter.busy && player.state === "ground") { input.tap("flask"); return false; }
      if (far > 3) { go(dx / far, dz / far); return false; }
      const { action, move } = fighter, ready = party.members.findIndex(member => member.hp > 0 && member.cooldown <= 0);
      if (action === "aim") return fighter.draw < 1;
      if (action === "guard") return false;
      if (action === "hit1" && fighter.serial !== swing) { swing = fighter.serial; heavy = random() < 0.5; }
      const hit = action?.startsWith("hit") ? Number(action[3]) : 0, { after, late } = PLAN[id];
      if (party.active.energy >= COMBAT.energyMax) { input.tap("ultimate"); return false; }
      if (ready >= 0) { input.tap(party.index === ready ? "skill" : HERO_ACTIONS[ready]); return false; }
      if (heavy && hit === after && (!late || (fighter.beats >= move!.hits && fighter.time >= move!.windup + move!.active))) return true;
      if (!fighter.busy) { input.tap("attack"); return heavy && after === 1 && !late; }
      if (hit && (after > 1 || !heavy)) input.tap("attack");
      return false;
    };
    if (act()) input.keep("attack"); else input.letGo("attack");
  });
  // Mọi trận dùng chung một bản đồ: tường gốm còn đứng lúc hết trận sẽ chắn đường các trận sau.
  combat.wall.clear();
  return {
    won: boss.state === "gone" || boss.state === "dying", time: time - begun, left: boss.hp / BOSS.hp, news, taken, booms, heavies, drunk, stuns, stunned,
    hp: party.members.reduce((sum, member) => sum + member.hp / member.maxHp, 0) / 3,
  };
}

describe("độ khó", () => {
  test("người chơi khá thắng được trong vài phút, người đứng yên thì thua", () => {
    const good = [1, 2, 3].map(seed => bot(0.15, seed * 977)), poor = [1, 2].map(seed => bot(0.85, seed * 977));
    if (process.env.BOT) for (const each of [...good, ...poor]) console.log(each.won, each.time.toFixed(0), "s, máu còn", each.hp.toFixed(2), "trùm còn", each.left.toFixed(2), "choáng", each.stuns.length, "mất máu", each.taken, "phản ứng", each.booms, "đòn nặng", each.heavies);
    for (const { won, time, stuns, heavies } of good) {
      expect(won).toBe(true);
      expect(time).toBeGreaterThan(60);
      expect(time).toBeLessThan(300);
      expect(stuns.length).toBeGreaterThan(0);
      expect(heavies).toBeGreaterThan(5);
    }
    const still = duel(3.5);
    still.play(90, () => !still.combat.party.wiped);
    expect(still.combat.party.wiped).toBe(true);
    expect(SLAM.reach).toBeGreaterThan(BOSS.radius);
  }, 60000);

  /** Bảng cân bằng 20 đội, chỉ chạy khi đặt BOT=1. SEEDS: số trận; TEAMS: phần tên đội, hoặc đúng đội theo thứ tự như vy+lam+nhien; PART=1/6: chia việc cho nhiều tiến trình; LEVEL, WEAPON: cấp và vũ khí; BOSS_AT: đưa trùm lên cấp này theo FOE_LEVEL, để thử độ khó của vùng sau. */
  const { BOSS_AT, BOT, TEAMS = "", SEEDS = "4", PART = "1/1", LEVEL: AT = "1", WEAPON = "0" } = process.env, [part, parts] = PART.split("/").map(Number);
  const names = HEROES.map(({ id }) => id), teams = names.flatMap((a, i) => names.slice(i + 1).flatMap((b, j) => names.slice(i + j + 2).map(c => [a, b, c] as HeroId[])));
  const wanted = (TEAMS.includes("+") ? TEAMS.split(",").map(each => each.split("+") as HeroId[]) : teams.filter(team => team.join("+").includes(TEAMS))).filter((_, i) => i % parts === part - 1);
  test.runIf(BOT && wanted.length).each(wanted.length ? wanted.map(team => [team.join("+"), team] as const) : [["không", []] as const])("bảng cân bằng: %s", (name, team) => {
    const from = BOSS.level - 1, to = Number(BOSS_AT ?? BOSS.level) - 1, grow = (rate: number) => (1 + rate * to) / (1 + rate * from);
    if (to !== from) {
      // Tiến trình này chỉ chạy bảng, nên sửa thẳng số của trùm. Lần gọi đầu mới sửa.
      Object.assign(BOSS, { hp: Math.round(BOSS.hp * grow(FOE_LEVEL.hp)), level: to + 1 });
      for (const move of MOVES) BOSS.moves[move].damage = Math.round(BOSS.moves[move].damage * grow(FOE_LEVEL.damage));
      GUARDS.level = to + 1;
    }
    for (let i = 0; i < Number(SEEDS); i += 1) {
      const { won, time, left, hp, taken, booms, heavies, drunk, stuns } = bot(0.15, (i + 1) * 977 + i * i * 31, { team, level: Number(AT), weapon: Number(WEAPON) });
      console.log(`KQ ${JSON.stringify({ name, won, time, left, hp, taken, booms, heavies, drunk, stuns })}`);
    }
  }, 400000);
});
