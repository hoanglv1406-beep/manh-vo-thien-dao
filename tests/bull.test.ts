import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { fieldStep } from "../src/adventure/Journey";
import { BULL, BULL_DUEL, CHARGE, FLOOD, MUD_WAVE, PILLAR, SLUICE, type BullMoveName } from "../src/data/bull";
import { COMBAT, REACTIONS } from "../src/data/combat";
import { FIELD_PUZZLES } from "../src/data/terraces";
import { PLAYER } from "../src/data/player";
import { cleanSave } from "../src/save/save";
import { captureGame, restoreParty, restoreProgress } from "../src/save/session";
import { terraceStations } from "../src/world/terraces/Terraces";
import { afterVillage, fieldQuest } from "./adventureHelpers";

const { floor, center } = BULL_DUEL, station = terraceStations.find(({ id }) => id === "dam-trau")!.point;
const damFixed = () => {
  const progress = afterVillage();
  for (const id of FIELD_PUZZLES) progress.puzzles.add(id);
  for (const flag of ["metDam", "damFixed", "thachJoined"] as const) progress.flags.add(flag);
  return progress;
};
/** Đập đã sửa, người chơi đứng ở phía bắc đầm, trâu còn ngủ. */
function fight(out = 9, progress = damFixed()) {
  const made = fieldQuest({ angle: 0, out }, progress, [], { bull: true }), { combat, player } = made, duel = combat.bull!, { boss } = duel;
  const news = () => made.events.flatMap(event => (event.type === "bull" ? [event.what] : []));
  const heal = () => { for (const member of combat.party.members) member.hp = member.maxHp; };
  const until = (test: () => boolean, most = 20) => { made.play(most, () => { heal(); return !test(); }); expect(test()).toBe(true); };
  const wake = () => { until(() => boss.state === "walk", 4); made.events.length = 0; };
  const stand = (x: number, z: number) => player.teleport(new THREE.Vector3(center.x + x, floor + 0.02, center.z + z), 0);
  /** Bắt trâu ra đúng đòn này ngay, từ đúng chỗ, tính từ giữa đầm. */
  const force = (move: BullMoveName, [x, z]: [number, number] = [0, 0], facing = 0) => {
    boss.position.set(center.x + x, floor, center.z + z);
    boss.settle();
    Object.assign(boss, { facing, move, state: "windup", time: 0 });
    made.events.length = 0;
  };
  const lost = () => combat.party.members.reduce((sum, member) => sum + member.maxHp - member.hp, 0);
  const flood = () => { boss.hit(BULL.hp, 0, 1, 0); until(() => boss.state === "walk" && duel.flood === 1, 5); made.events.length = 0; };
  return { ...made, duel, boss, news, heal, until, wake, stand, force, lost, flood };
}

// Dựng ruộng trước, để test đầu tiên không phải chờ.
fight();

describe("húc thẳng", () => {
  test("đứng yên thì trúng đúng một lần, sau khi báo hiệu đủ lâu", () => {
    const made = fight();
    made.wake();
    made.force("charge", [0, -6], 0);
    made.stand(0, 4);
    let shown = 0;
    made.play(4, () => { if (made.boss.state === "windup") shown += 1 / 60; return made.boss.state !== "recover"; });
    expect(made.lost()).toBe(BULL.moves.charge.damage);
    expect(shown).toBeGreaterThanOrEqual(BULL.moves.charge.windup - 0.05);
    expect(made.news()).toContain("halt");
  });

  test("chạy ngang sau lúc chốt hướng là thoát; né xuyên qua cũng thoát", () => {
    const run = fight();
    run.wake();
    run.force("charge", [0, -7], 0);
    run.stand(0, 2);
    run.play(3, () => { run.input.x = run.boss.aimLocked ? 1 : 0; return run.boss.state !== "recover"; });
    expect(run.lost()).toBe(0);
    const roll = fight();
    roll.wake();
    roll.force("charge", [0, -7], 0);
    roll.stand(0, 2);
    roll.play(3, () => { const { boss, player } = roll; if (boss.state === "charge" && player.position.z - boss.position.z < CHARGE.ahead + CHARGE.reach + 2.2) roll.input.tap("dodge"); return boss.state !== "recover"; });
    expect(roll.lost()).toBe(0);
  });

  test("không ra khỏi đầm, và người đứng sát vòng đá vẫn bị húc tới", () => {
    for (const facing of [0.2, 1.7, -1.5]) {
      const made = fight();
      made.wake();
      made.stand(Math.sin(facing) * 16.2, Math.cos(facing) * 16.2);
      made.force("charge", [0, 0], facing);
      made.play(4, () => { expect(Math.hypot(made.boss.position.x - center.x, made.boss.position.z - center.z)).toBeLessThan(CHARGE.roam + 0.01); return made.boss.state !== "recover"; });
      expect(made.lost(), `hướng ${facing}`).toBe(BULL.moves.charge.damage);
    }
  });

  test("húc trúng cột thì choáng 5 giây, mất giáp; cột đổ rồi 20 giây sau trồi lại", () => {
    const made = fight(), { boss, duel } = made, pillar = duel.pillars[1];
    made.wake();
    const toward = Math.atan2(pillar.at.x - center.x, pillar.at.z - center.z);
    boss.crack(0.5);
    made.force("charge", [0, 0], toward);
    // Đứng trước cột rồi né sang bên
    made.stand(Math.sin(toward) * 7.6, Math.cos(toward) * 7.6);
    made.play(3, () => { const { aimLocked, state } = boss; made.input.x = aimLocked || state === "charge" ? Math.cos(toward) : 0; made.input.y = aimLocked || state === "charge" ? Math.sin(toward) : 0; return boss.state !== "stunned"; });
    made.input.x = made.input.y = 0;
    expect([boss.state, boss.armor, boss.stunTime, made.lost()]).toEqual(["stunned", 1, BULL.stun, 0]);
    expect([pillar.standing, pillar.box.on]).toEqual([false, false]);
    expect(made.news()).toContain("pillar");
    // Vết đã nứt vẫn còn sau khi tỉnh
    made.until(() => boss.state !== "stunned", 6);
    expect(boss.cracks).toBe(0.5);
    let time = 5;
    made.play(PILLAR.back + 5, () => { made.heal(); made.stand(-6, 0); time += 1 / 60; return !pillar.standing; });
    expect(pillar.box.on).toBe(true);
    expect(time).toBeGreaterThan(PILLAR.back - 1.5);
  });

  test("cột không trồi lên khi có người đứng trên chỗ đó", () => {
    const made = fight(), pillar = made.duel.pillars[0];
    made.wake();
    pillar.standing = pillar.box.on = false;
    pillar.wait = 0.2;
    made.play(1.5, () => { made.heal(); made.player.teleport(pillar.at.clone().setY(floor + 0.02), 0); });
    expect(pillar.standing).toBe(false);
    made.stand(0, -9);
    made.boss.position.set(center.x, floor, center.z);
    made.play(0.2);
    expect(pillar.standing).toBe(true);
  });

  test("tường gốm bị tông vỡ, trâu chạy tiếp chứ không choáng", () => {
    const made = fight(), { boss, combat } = made;
    made.wake();
    made.stand(0, 9);
    made.force("charge", [0, -7], 0);
    combat.wall.raise(new THREE.Vector3(center.x, floor, center.z), 0, { width: 4, time: 30 });
    made.play(3, () => boss.state !== "recover");
    expect(combat.wall.live).toBe(false);
    expect(made.news()).not.toContain("stun");
    expect(made.lost()).toBe(BULL.moves.charge.damage);
  });
});

describe("sóng bùn", () => {
  const run = (act: (made: ReturnType<typeof fight>, gap: number) => void, second = false) => {
    const made = fight();
    made.wake();
    if (second) made.boss.second = true;
    made.stand(0, 7);
    made.force("stomp");
    let rings = 0;
    made.play(5, () => {
      rings = Math.max(rings, made.duel.waves.filter(({ live }) => live).length);
      const wave = made.duel.waves.find(({ live, wait, radius }) => live && wait <= 0 && radius < 7);
      if (wave) act(made, 7 - wave.radius);
      return !(made.boss.state === "windup" && made.boss.time > 0 && made.news().includes("stomp"));
    });
    return { lost: made.lost(), rings };
  };
  test("đứng yên thì trúng một lần mỗi vòng, nhảy đúng lúc thì qua", () => {
    expect(run(() => {})).toEqual({ lost: BULL.moves.stomp.damage, rings: 1 });
    expect(run((made, gap) => { if (gap < 1.4 && gap > 1) { made.input.press(); made.input.release(); } }).lost).toBe(0);
  });
  test("giai đoạn 2 có hai vòng, nhảy được cả hai", () => {
    expect(run((made, gap) => { if (gap < 1.4 && gap > 1) { made.input.press(); made.input.release(); } }, true)).toEqual({ lost: 0, rings: 2 });
  });
  test("đứng sau tường gốm thì sóng không tới, tường vẫn còn", () => {
    const made = fight();
    made.wake();
    made.stand(0, 7);
    made.force("stomp");
    made.combat.wall.raise(new THREE.Vector3(center.x, floor, center.z + 5), 0, { width: 4, time: 30 });
    made.play(3);
    expect([made.lost(), made.combat.wall.live]).toEqual([0, true]);
  });
});

describe("giai đoạn 2", () => {
  /** Chạy thẳng một đoạn rồi đo tốc độ, trâu đứng yên một chỗ. */
  const pace = (made: ReturnType<typeof fight>) => {
    const { boss, player, input } = made;
    made.heal();
    boss.position.set(center.x + 11, floor, center.z);
    Object.assign(boss, { state: "recover", time: -30 });
    made.stand(-3, 6);
    input.y = 1;
    made.play(0.6);
    const from = player.position.clone();
    made.play(0.5);
    input.y = 0;
    return player.position.distanceTo(from) / 0.5;
  };

  test("xuống nửa máu đúng một lần, bùn dâng, chạy chậm 35%; mở một cửa còn 15%, mở cả hai thì hết", () => {
    const made = fight(), { boss, duel } = made, run = PLAYER.move.runSpeed;
    made.wake();
    expect(pace(made) / run).toBeCloseTo(1, 1);
    expect(duel.canOpen(0)).toBe(false);
    boss.hit(BULL.hp * 3, 0, 1, 0);
    expect([boss.hp, boss.state]).toEqual([BULL.hp / 2, "breaking"]);
    made.until(() => boss.state === "walk" && duel.flood === 1, 5);
    expect(made.news().filter(what => what === "second")).toHaveLength(1);
    for (const [opened, slow] of FLOOD.slow.entries()) {
      if (opened) duel.open(opened - 1);
      expect(pace(made) / run).toBeCloseTo(1 - slow, 2);
    }
    expect(duel.flood).toBeLessThan(0.2);
  });

  test("bấm phím Tương tác cạnh cửa nước thì mở, 15 giây sau nghẽn lại", () => {
    const made = fight(), { duel, boss, adventure } = made, { at } = duel.sluices[0];
    made.wake();
    made.flood();
    Object.assign(boss, { state: "recover", time: -60 });
    made.put(at.x + 1.4, floor + 0.05, at.z, -Math.PI / 2);
    expect(adventure.prompt?.kind).toBe("sluice");
    made.input.tap("interact");
    made.play(0.1);
    expect([duel.openCount, adventure.prompt]).toEqual([1, null]);
    made.play(SLUICE.open - 0.5);
    expect(duel.openCount).toBe(1);
    made.play(1);
    expect([duel.openCount, duel.canOpen(0)]).toEqual([0, true]);
    expect(made.news()).toEqual(["open", "clog"]);
  });

  test("né thì không bị bùn làm chậm", () => {
    const far = (flooded: boolean) => {
      const made = fight(), { boss, player, input } = made;
      made.wake();
      if (flooded) made.flood();
      boss.position.set(center.x + 11, floor, center.z);
      Object.assign(boss, { state: "recover", time: -30 });
      made.stand(-3, 4);
      made.play(0.3);
      const from = player.position.clone();
      input.y = 1;
      input.tap("dodge");
      made.play(COMBAT.dodge.time - 0.06);
      return player.position.distanceTo(from);
    };
    expect(far(true)).toBeCloseTo(far(false), 1);
  });
});

describe("vỏ bùn", () => {
  test("ba vết nứt thì choáng 5 giây; vết cuối do nứt dần thì 2,5 giây", () => {
    for (const [each, stun] of [[1, BULL.stun], [COMBAT.heavyCrack, BULL.worn]]) {
      const made = fight(), { boss } = made;
      made.wake();
      expect(boss.armor).toBe(BULL.armor[0]);
      for (let i = 0; i < BULL.cracks / each; i += 1) boss.crack(each);
      expect([boss.state, boss.stunTime, boss.armor]).toEqual(["stunned", stun, 1]);
      made.play(stun + 0.1);
      expect([boss.state === "stunned", boss.cracks]).toEqual([false, 0]);
    }
  });
  test("phản ứng của trò chơi làm nứt vỏ như ở trùm làng", () => {
    const made = fight(), { boss, combat } = made;
    made.wake();
    made.play(0.1);
    combat["react"](REACTIONS[0], boss);
    expect(boss.cracks).toBe(1);
  });
});

describe("bắt đầu, thua, thắng", () => {
  test("đứng ở trạm thì trâu ngủ; vào đầm mới thức, và trạm hồi sinh là trước đầm", () => {
    const made = fight(24), { boss, combat } = made;
    made.put(station.x, station.y + 0.05, station.z, Math.PI);
    made.play(2);
    expect([boss.state, boss.armor, combat.fight]).toEqual(["asleep", 0, null]);
    made.stand(0, -10);
    made.until(() => boss.state === "rising", 2);
    expect([combat.station.id, combat.teamLock]).toEqual(["dam-trau", "duel"]);
  });

  test("bỏ chạy ra lối vào hoặc trèo lên vòng đá thì trận đặt lại; cột, bùn, cửa nước về như đầu", () => {
    for (const place of [new THREE.Vector3(center.x, floor + 0.05, center.z - 18.2), new THREE.Vector3(center.x + 17.6, floor + 1.7, center.z)]) {
      const made = fight(), { boss, duel } = made;
      made.wake();
      made.flood();
      duel.open(0);
      duel.pillars[2].standing = duel.pillars[2].box.on = false;
      boss.position.set(center.x, floor, center.z);
      Object.assign(boss, { state: "recover", time: -30 });
      made.player.teleport(place, 0);
      made.play(BULL_DUEL.wait + 0.3);
      expect([boss.state, boss.hp, boss.second, duel.flood, duel.openCount]).toEqual(["asleep", BULL.hp, false, 0, 0]);
      expect(duel.pillars.every(({ standing, box }) => standing && box.on)).toBe(true);
      expect(made.combat.player.pace).toBe(1);
      expect(made.news()).toContain("reset");
    }
  });

  test("cả đội gục thì về trạm trước đầm, trâu đầy máu và ngủ lại", () => {
    const made = fight(), { boss, combat, player } = made;
    made.wake();
    made.flood();
    made.play(20, () => { for (const member of combat.party.members) member.hp = Math.min(member.hp, 1); combat.fighter.safe = 0; combat["hurt"](50, 0, 1); return !combat.party.wiped; });
    made.play(6, () => combat.party.wiped);
    made.play(0.5);
    expect(Math.hypot(player.position.x - station.x, player.position.z - station.z)).toBeLessThan(1);
    expect([boss.state, boss.hp, combat.fight]).toEqual(["asleep", BULL.hp, null]);
  });

  test("thắng: bùn rút, trâu đi về nằm bên đầm, mảnh hiện ra; nạp lại thì trâu vẫn hiền", () => {
    const made = fight(), { boss, duel, combat, progress, seen, growth } = made, before = growth.level;
    made.wake();
    made.flood();
    boss.hit(BULL.hp, 0, 1, 0);
    made.play(0.2);
    expect(seen).toContain("bullDown");
    expect([fieldStep(progress), combat.fight, made.adventure.shard2Ready]).toEqual(["shard2", null, false]);
    expect(growth.level).toBeGreaterThan(before);
    made.until(() => boss.state === "calm", 20);
    expect([duel.flood, boss.armor]).toEqual([0, 0]);
    expect(Math.hypot(boss.position.x - BULL_DUEL.bed.x, boss.position.z - BULL_DUEL.bed.z)).toBeLessThan(0.3);
    combat.rest();
    made.play(0.5);
    expect(boss.state).toBe("calm");

    const saved = cleanSave(JSON.parse(JSON.stringify(captureGame(combat, progress, growth)))), again = new Progress();
    restoreProgress(saved, again);
    const next = fieldQuest({ angle: 0, out: 20 }, again, [], { bull: true });
    restoreParty(saved, next.combat, next.world);
    expect(next.combat.bull!.boss.state).toBe("calm");
    next.put(BULL_DUEL.shard.x, floor + 0.05, BULL_DUEL.shard.z - 1);
    expect(next.adventure.prompt?.kind).toBe("shard2");
    next.input.tap("interact");
    next.play(0.2);
    expect(next.seen).toContain("shard2");
    expect(fieldStep(again)).toBe("rest");
    expect(next.adventure.prompt).toBeNull();
  });

  test("đánh thật 20 giây: không ai xuyên qua ai, trâu không chui vào cột", () => {
    const made = fight(9), { boss, player, duel, input } = made;
    made.wake();
    made.play(20, time => {
      made.heal();
      input.x = Math.sin(time * 0.9);
      input.y = Math.cos(time * 1.3);
      if (boss.state === "walk") for (const { at, standing } of duel.pillars) if (standing) expect(Math.hypot(at.x - boss.position.x, at.z - boss.position.z)).toBeGreaterThan(PILLAR.radius + 0.6);
      expect(player.position.y).toBeGreaterThan(floor - 0.4);
      expect(Math.hypot(player.position.x - center.x, player.position.z - center.z)).toBeLessThan(18.6);
    });
    expect(made.news().filter(what => what === "charge" || what === "stomp").length).toBeGreaterThan(3);
    expect(MUD_WAVE.to).toBeGreaterThan(BULL_DUEL.leave);
  });
});
