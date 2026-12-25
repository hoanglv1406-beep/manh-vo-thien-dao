import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { fieldStep, goalOf, goalTarget, wordsOf } from "../src/adventure/Journey";
import { Progress } from "../src/adventure/Progress";
import { CHESTS, CHEST } from "../src/data/adventure";
import { BOSS } from "../src/data/boss";
import { CAMPS } from "../src/data/enemies";
import { DAM_LINES, DUCK_LINES, FIELD_CAMPS, FIELD_CHESTS, FIELD_HINTS, FIELD_NPCS, FLOCKS, JOIN_LINES, POTTER_LINES } from "../src/data/fieldQuest";
import { LEVEL, LOOT } from "../src/data/growth";
import { TALK } from "../src/data/quest";
import { ZONES } from "../src/data/regions";
import { ARENA, FIELD_PUZZLES, LAKE, TERRACE_ISLAND } from "../src/data/terraces";
import { Growth } from "../src/growth/Growth";
import { cleanSave, readSave } from "../src/save/save";
import { captureGame, restoreProgress } from "../src/save/session";
import { insideRim } from "../src/world/Island";
import { groundInfo, lakeAt, spot, steps, terraceGround, tierY } from "../src/world/terraces/shape";
import { terraceStations } from "../src/world/terraces/Terraces";
import { afterVillage, fieldQuest, quest } from "./adventureHelpers";

type Made = ReturnType<typeof fieldQuest>;
// Dựng ruộng một lần ở đây, để không tính vào giờ của test nào.
fieldQuest({ angle: 0, out: 30 });
const DOWN = new THREE.Vector3(0, -1, 0), [, zone] = ZONES;
const folk = (id: string) => FIELD_NPCS.find(each => each.id === id)!;
const press = (made: Made) => { made.input.tap("interact"); made.play(0.1); };
const finishTalk = (made: Made) => { for (let i = 0; i < 12 && made.adventure.talk; i += 1) press(made); };
/** Đứng trước mặt một người. */
const meet = (made: Made, id: string) => {
  const { at, turn } = made.adventure.fields.folk.find(each => each.id === id)!;
  made.face(at, at.y, turn, 1.2);
  press(made);
};
const parts = (progress: Progress) => { for (const id of FIELD_PUZZLES) progress.puzzles.add(id); };
const atDam = () => { const { foot } = steps[5]; return { angle: steps[5].angle, out: Math.hypot(foot.x - ARENA.x, foot.z - ARENA.z) + 0.9 }; };

describe("nhiệm vụ sửa đập", () => {
  it("đi hết từ gặp Bà Mẫn tới Thạch vào đội; nạp lại ở bước nào cũng đúng bước đó", () => {
    const progress = afterVillage(), made = fieldQuest(folk("damkeeper"), progress), { combat: { party }, seen } = made;
    const reload = (step: string) => {
      expect(fieldStep(progress)).toBe(step);
      const again = new Progress();
      restoreProgress(cleanSave(JSON.parse(JSON.stringify(captureGame(made.combat, progress)))), again);
      expect(fieldStep(again)).toBe(step);
      expect(goalOf(again)).toEqual(goalOf(progress));
    };
    // Vào ruộng rồi thì mục tiêu là gặp Bà Mẫn
    made.play(0.2);
    reload("dam");
    meet(made, "damkeeper");
    expect(made.adventure.talk?.lines).toBe(DAM_LINES.dam);
    finishTalk(made);
    reload("water");
    expect(goalOf(progress).count).toContain("0");
    parts(progress);
    reload("repair");
    expect(party.absent.has("thach")).toBe(true);
    expect(party.choose(["lam", "nhien", "thach"])).toBe(false);

    const { x, z } = spot(atDam().angle, atDam().out);
    made.put(x, terraceGround(x, z) + 0.05, z);
    expect(made.adventure.prompt?.kind).toBe("dam");
    press(made);
    expect(made.adventure.talk?.lines).toBe(JOIN_LINES);
    expect(made.adventure.fields.potterHere, "nói xong mới đi").toBe(true);
    // Tắt máy ngay giữa lời chào thì Thạch vẫn đã vào đội
    reload("bull");
    expect(cleanSave(JSON.parse(JSON.stringify(captureGame(made.combat, progress)))).quest.thachJoined).toBe(true);
    finishTalk(made);
    expect(made.adventure.fields.potterHere).toBe(false);
    expect(party.choose(["lam", "nhien", "thach"])).toBe(true);
    progress.flags.add("bullDown");
    reload("shard2");
    progress.flags.add("shard2Taken");
    reload("rest");
    expect(seen).toContain("met");
    expect(seen).toContain("damFixed");
  });

  it("ván mới, chưa làm gì: Thạch chưa vào đội được, năm người kia thì được", () => {
    const { combat: { party } } = quest();
    expect([...party.absent]).toEqual(["thach"]);
    expect(party.choose(["lam", "nhien", "thach"])).toBe(false);
    expect(party.choose(["vy", "da", "moc"])).toBe(true);
  });

  it("chưa đủ đồ hay chưa gặp Bà Mẫn thì chưa sửa được, và chân đập nói rõ còn thiếu", () => {
    for (const ready of [false, true]) {
      const progress = afterVillage();
      if (ready) parts(progress); else progress.flags.add("metDam");
      const made = fieldQuest(atDam(), progress);
      made.play(0.4);
      expect(made.adventure.prompt?.kind).toBe("damShut");
      press(made);
      expect(made.seen).toContain("damShut");
      expect(progress.flags.has("damFixed")).toBe(false);
    }
  });

  it("bản lưu cũ đã có Thạch: anh không đứng ở đập, vẫn sửa được đập, không có lời vào đội", () => {
    const progress = new Progress(), read = readSave(readFileSync(new URL("./saves/v3.json", import.meta.url), "utf8"));
    if (read.status !== "ready") throw new Error(read.status);
    restoreProgress(read.data, progress);
    for (const flag of ["gateOpen", "bossDown", "shardTaken", "metDam"] as const) progress.flags.add(flag);
    parts(progress);
    for (const id of ["thap-den", "cau-suong"] as const) progress.puzzles.add(id);
    const made = fieldQuest(folk("potter"), progress);
    made.play(0.3);
    expect(made.adventure.fields.potterHere).toBe(false);
    expect(made.adventure.prompt?.kind).not.toBe("potter");
    expect(made.combat.party.absent.size).toBe(0);
    expect(made.combat.party.choose(["thach", "lam", "vy"])).toBe(true);
    const { x, z } = spot(atDam().angle, atDam().out);
    made.put(x, terraceGround(x, z) + 0.05, z);
    press(made);
    expect(progress.flags.has("damFixed")).toBe(true);
    expect(made.adventure.talk).toBeNull();
  });

  it("đập vỡ chặn đường lên đầm, kể cả nhảy; sửa xong thì đi lên được", () => {
    for (const fixed of [false, true]) {
      const progress = afterVillage();
      if (fixed) progress.flags.add("damFixed").add("thachJoined");
      const made = fieldQuest({ angle: 0, out: 26 }, progress), { input, player } = made;
      for (const angle of [0, -4, 4, -2, 2]) {
        const { x, z } = spot(angle, 25.4);
        made.put(x, terraceGround(x, z) + 0.05, z, Math.atan2(ARENA.x - x, ARENA.z - z));
        input.y = 1;
        let beat = 0;
        made.play(4, () => { if ((beat += 1) % 55 === 1) input.press(); else if (beat % 55 > 30) input.release(); return Math.hypot(player.position.x - ARENA.x, player.position.z - ARENA.z) > 12; }, Math.atan2(x - ARENA.x, z - ARENA.z));
        input.y = 0;
        input.release();
        const up = player.position.y > tierY(6) - 0.3 && Math.hypot(player.position.x - ARENA.x, player.position.z - ARENA.z) < 18;
        if (!fixed) expect(up, `góc ${angle}: ${player.position.toArray().map(v => v.toFixed(1))}`).toBe(false);
        else if (angle === 0) expect(up).toBe(true);
      }
    }
  });

  it("đi khắp ruộng cũng không vòng lên đầm được khi đập chưa sửa", () => {
    const made = fieldQuest({ angle: 0, out: 30 }), STEP = 1, WIDE = 145, heights = new Float32Array(WIDE * WIDE).fill(NaN), ray = new THREE.Vector3();
    const xOf = (n: number) => TERRACE_ISLAND.x + ((n % WIDE) - WIDE / 2) * STEP, zOf = (n: number) => TERRACE_ISLAND.z + (Math.floor(n / WIDE) - WIDE / 2) * STEP;
    const index = (x: number, z: number) => Math.round((z - TERRACE_ISLAND.z) / STEP + WIDE / 2) * WIDE + Math.round((x - TERRACE_ISLAND.x) / STEP + WIDE / 2);
    for (let n = 0; n < heights.length; n += 1) {
      const x = xOf(n), z = zOf(n);
      if (insideRim(TERRACE_ISLAND, x, z) < 0.1) continue;
      const hit = made.world.solidRay(ray.set(x, 40, z), DOWN, 60);
      if (hit >= 0) heights[n] = lakeAt(x, z) < 0 ? 40 - hit : Math.max(40 - hit, groundInfo(x, z).tier * 2.4 + 0.1);
    }
    // Mặt dốc quá thì không đứng được: chỉ tính những ô đứng được, nối nhau bằng một cú nhảy dài.
    const flat = (n: number) => heights[n] >= -5 && Math.max(Math.abs(heights[n + 1] - heights[n - 1]), Math.abs(heights[n + WIDE] - heights[n - WIDE])) < 1.45;
    const hops: number[] = [];
    for (let i = -3; i <= 3; i += 1) for (let j = -3; j <= 3; j += 1) if (i * i + j * j <= 9) hops.push(i * WIDE + j);
    const reach = () => {
      const seen = new Uint8Array(heights.length), queue = [index(terraceStations[0].point.x, terraceStations[0].point.z)];
      seen[queue[0]] = 1;
      for (let i = 0; i < queue.length; i += 1) for (const way of hops) {
        const next = queue[i] + way;
        if (!seen[next] && heights[next] - heights[queue[i]] < 1.75 && flat(next)) { seen[next] = 1; queue.push(next); }
      }
      return seen;
    };
    const foot = index(spot(0, 26).x, spot(0, 26).z), before = reach();
    const high = Array.from(before.keys()).filter(n => before[n] && Math.hypot(xOf(n) - ARENA.x, zOf(n) - ARENA.z) < 18 && heights[n] > tierY(6) - 0.5);
    expect(before[foot]).toBe(1);
    expect(high).toEqual([]);
  });
});

it("bản lưu phiên bản 4 đọc đủ mực nước, bè, đàn vịt, khu và trạm (file mẫu này không bao giờ sửa)", () => {
  const read = readSave(readFileSync(new URL("./saves/v4.json", import.meta.url), "utf8")), progress = new Progress();
  if (read.status !== "ready") throw new Error(read.status);
  restoreProgress(read.data, progress);
  expect(fieldStep(progress)).toBe("water");
  expect([progress.water, progress.raft, [...progress.flocks], [...progress.stations]]).toEqual([{ can: false, be: true, guong: true }, 0.4, ["lua-non"], ["lang", "den", "cau-ruong"]]);
  const made = fieldQuest({ angle: 0, out: 30 }, progress);
  expect(made.combat.party.absent.has("thach")).toBe(true);
  expect(made.adventure.fields.potterHere).toBe(true);
  expect(made.water.level(0)).toBe(LAKE.low);
  expect(made.growth.level).toBeGreaterThanOrEqual(5);
});

describe("người, lời thoại, mục tiêu", () => {
  it("lời thoại ngắn: mỗi lượt không quá bốn câu, mỗi câu không quá 125 chữ cái", () => {
    const talks = [...Object.values(DAM_LINES), ...Object.values(POTTER_LINES), JOIN_LINES, ...Object.values(FIELD_HINTS).map(hint => [...DAM_LINES.water, hint]), ...FLOCKS.map(({ hint }) => [...DUCK_LINES.ask, hint]), DUCK_LINES.done, [DUCK_LINES.more(1), DUCK_LINES.more(2)]];
    for (const lines of talks) { expect(lines.length).toBeLessThanOrEqual(4); for (const line of lines) expect(line.length, line).toBeLessThanOrEqual(125); }
  });

  it("đứng trước mặt ai cũng nói chuyện được, và chỗ đó không ướt, không dốc", () => {
    const made = fieldQuest({ angle: 0, out: 30 });
    for (const { id, at, turn } of made.adventure.fields.folk) {
      made.face(at, at.y, turn, 1.2);
      expect(made.adventure.prompt?.kind, id).toBe(id);
      expect(at.distanceTo(made.player.position)).toBeLessThan(TALK.reach);
      const { wet, lake, bank } = groundInfo(at.x, at.z);
      expect([wet, lake, bank ? 1 : 0], id).toEqual([0, 0, 0]);
    }
  });

  it("Thạch chỉ chỗ sang Bà Mẫn, nói với anh trước thì chưa tính là nhận việc", () => {
    const made = fieldQuest(folk("potter"));
    meet(made, "potter");
    expect(made.adventure.talk?.lines).toBe(POTTER_LINES.dam);
    finishTalk(made);
    expect(fieldStep(made.progress)).toBe("dam");
  });

  it("gợi ý và dấu chỉ theo đúng câu đố còn dở, xong hết thì về đập", () => {
    const progress = afterVillage();
    progress.flags.add("metDam");
    for (const id of FIELD_PUZZLES) {
      expect(wordsOf("damkeeper", progress)).toContain(FIELD_HINTS[id]);
      expect(goalTarget(progress, { x: 0, z: 150 }, terraceGround)).not.toBeNull();
      progress.puzzles.add(id);
    }
    const target = goalTarget(progress, { x: 0, z: 150 }, terraceGround)!;
    expect(Math.hypot(target.x - steps[5].foot.x, target.z - steps[5].foot.z)).toBeLessThan(0.01);
  });

  it("chưa xong làng thì mục tiêu và lời thoại của làng y như cũ", () => {
    expect(fieldStep(new Progress())).toBeNull();
    expect(goalOf(new Progress()).key.startsWith("meet")).toBe(true);
  });
});

describe("rương và đàn vịt", () => {
  it("tám rương: năm thường, hai ẩn, một của câu đố; đứng trước rương nào cũng mở được", () => {
    expect(FIELD_CHESTS.map(({ kind }) => kind).sort()).toEqual([...Array(5).fill("common"), "hidden", "hidden", "puzzle"]);
    expect(new Set([...CHESTS, ...FIELD_CHESTS].map(({ id }) => id)).size).toBe(CHESTS.length + 8);
    const progress = afterVillage();
    progress.puzzles.add("ba-guong");
    // Đáy hồ thì phải cạn, mỏm đá thì phải đầy
    for (const { id, turn } of FIELD_CHESTS) {
      progress.water.guong = id !== "day-ho-guong";
      const made = fieldQuest({ angle: 0, out: 30 }, progress), { at } = made.adventure.fields.chests.find(({ spec }) => spec.id === id)!;
      made.face(at, at.y, turn, CHEST.depth / 2 + 0.6);
      expect(made.player.position.y, `${id} đứng trước rương`).toBeCloseTo(at.y, 0);
      expect(made.adventure.prompt?.kind, id).toBe("chest");
      press(made);
      expect(progress.chests.has(id), id).toBe(true);
    }
  });

  it("rương ở guồng chỉ hiện khi ba guồng cùng quay, trước đó không vướng chân", () => {
    const made = fieldQuest({ angle: 50, out: 43 }), index = FIELD_CHESTS.findIndex(({ id }) => id === "guong-keo"), { at, spec } = made.adventure.fields.chests[index];
    made.put(at.x, at.y + 0.05, at.z);
    expect(made.player.position.y).toBeCloseTo(at.y, 1);
    expect(made.adventure.prompt).toBeNull();
    made.progress.puzzles.add("ba-guong");
    made.adventure.fields.restore();
    made.face(at, at.y, spec.turn, 0.95);
    expect(made.adventure.prompt?.kind).toBe("chest");
  });

  it("gọi đủ ba đàn vịt: mỗi đàn có thưởng một lần, Bé Nếp nói lời khác", () => {
    const progress = afterVillage(), made = fieldQuest(folk("duckgirl"), progress), start = made.growth.total;
    for (const [i, { id, hint }] of FLOCKS.entries()) {
      expect(wordsOf("duckgirl", progress)).toContain(hint);
      const { x, y, z } = made.adventure.fields.flocks[i];
      made.put(x, y + 0.05, z);
      expect(made.adventure.prompt?.kind, id).toBe("ducks");
      press(made);
      expect(progress.flocks.has(id)).toBe(true);
      expect(made.adventure.prompt?.kind).not.toBe("ducks");
    }
    expect(made.growth.total).toEqual({ xp: start.xp + 3 * LOOT.fields.flock.xp, copper: start.copper + 3 * LOOT.fields.flock.copper });
    expect(wordsOf("duckgirl", progress)).toBe(DUCK_LINES.done);
    expect(made.seen.filter(type => type === "flock")).toHaveLength(3);
  });
});

describe("kinh nghiệm", () => {
  it("nhiệm vụ chính cộng nửa việc phụ của hai vùng đủ cấp 10; làm hết trước trùm là cấp 11", () => {
    const need = (level: number) => Array.from({ length: level - 1 }, (_, i) => LEVEL.need(i + 1)).reduce((a, b) => a + b, 0);
    const foes = (camps: typeof CAMPS) => camps.flatMap(each => each.foes).reduce((sum, { kind }) => sum + LOOT.foes[kind].xp, 0);
    const main = 3 * LOOT.puzzle.xp + LOOT.gate.xp + LOOT.boss.xp + LOOT.foes[CAMPS[0].foes[0].kind].xp + 3 * LOOT.fields.puzzle.xp + LOOT.fields.dam.xp;
    const side = CHESTS.reduce((sum, { kind }) => sum + LOOT.chests[kind].xp, 0) + foes(CAMPS.slice(1)) + FIELD_CHESTS.reduce((sum, { kind }) => sum + LOOT.fields.chests[kind].xp, 0) + 3 * LOOT.fields.flock.xp + foes(FIELD_CAMPS);
    expect(main + side / 2).toBeGreaterThanOrEqual(need(zone.to));
    const growth = new Growth(new Progress());
    growth.earned.xp = main + side;
    expect(growth.level).toBe(11);
    // Tới ruộng thì đã ở khoảng cấp trùm làng
    growth.earned.xp = 3 * LOOT.puzzle.xp + LOOT.gate.xp + LOOT.boss.xp;
    expect(growth.level).toBeGreaterThanOrEqual(BOSS.level);
  });
});
