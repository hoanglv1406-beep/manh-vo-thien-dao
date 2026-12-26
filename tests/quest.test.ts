import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { linesOf } from "../src/adventure/Quest";
import { CHESTS, MIST_BRIDGE, MIST_ISLE, PUZZLES } from "../src/data/adventure";
import { ELDER_LINES, GATE, NPCS, SEALS, TEMPLE, TEMPLE_ISLE } from "../src/data/quest";
import { captureGame, restoreProgress } from "../src/save/session";
import { cleanSave } from "../src/save/save";
import { clearOf, markerSpot } from "../src/ui/marker";
import { ground } from "../src/world/Village";
import { quest, questStep, questTarget } from "./adventureHelpers";
import { DT, FakeInput, run } from "./helpers";
import { spawnAt, toward, village, walkTo } from "./villageHelpers";

type Made = ReturnType<typeof quest>;
const [elder] = NPCS, atGate = [0, GATE.y + 0.2, GATE.z + 1.6] as const;
const meet = (made: Made) => {
  made.face(elder, ground(elder.x, elder.z), elder.turn, 1.1);
  made.input.tap("interact");
  made.play(0.1);
};
const finishTalk = (made: Made) => { for (let i = 0; i < 12 && made.adventure.talk; i += 1) { made.input.tap("interact"); made.play(0.1); } };
const solveAll = ({ progress }: Made) => { for (const id of PUZZLES) progress.puzzles.add(id); };
const knock = (made: Made) => { made.put(...atGate, Math.PI); made.input.tap("interact"); made.play(0.1); };

describe("chuỗi nhiệm vụ", () => {
  test("đi hết từ gặp Cụ Đạc tới nhận mảnh, và mỗi bước nạp lại từ bản lưu vẫn đúng bước", () => {
    const made = quest(), { progress, seen, combat } = made;
    const reload = (step: string) => {
      expect(questStep(progress)).toBe(step);
      const again = new Progress();
      restoreProgress(cleanSave(JSON.parse(JSON.stringify(captureGame(combat, progress)))), again);
      expect(questStep(again)).toBe(step);
      const world = quest([0, 0.5, 20], again);
      world.adventure.restore();
      expect(world.adventure.village.gate.rise).toBe(progress.flags.has("gateOpen") ? 1 : 0);
      expect(world.adventure.drain()).toEqual([]);
    };
    reload("meet");
    meet(made);
    expect(made.adventure.talk?.lines).toBe(ELDER_LINES.meet);
    finishTalk(made);
    reload("puzzles");
    solveAll(made);
    reload("gate");
    knock(made);
    made.play(3);
    reload("boss");
    progress.flags.add("bossDown");
    reload("shard");
    made.put(TEMPLE.court.x, TEMPLE_ISLE.y + 0.3, TEMPLE.court.z + 1.2);
    expect(made.adventure.prompt?.kind).toBe("shard");
    made.input.tap("interact");
    made.play(0.1);
    reload("done");
    expect(seen).toEqual(["met", "gate", "shard", "ropeBridge"]);
    expect(made.adventure.prompt).toBeNull();
  });

  test("giải câu đố trước khi gặp Cụ Đạc vẫn được tính, nhưng cổng chờ gặp cụ", () => {
    const made = quest();
    solveAll(made);
    expect(questStep(made.progress)).toBe("meet");
    knock(made);
    expect(made.seen).toEqual(["gateShut"]);
    meet(made);
    finishTalk(made);
    expect(questStep(made.progress)).toBe("gate");
    knock(made);
    expect(made.seen.at(-1)).toBe("gate");
  });

  test("thiếu một ấn thì cổng không mở", () => {
    const made = quest();
    made.progress.flags.add("metElder");
    for (const id of PUZZLES.slice(0, 2)) made.progress.puzzles.add(id);
    knock(made);
    expect(made.seen).toEqual(["gateShut"]);
    expect(made.adventure.village.gate.opened).toBe(false);
  });

  test("ba ô ấn ứng với ba câu đố", () => { expect(SEALS.map(({ puzzle }) => puzzle).sort()).toEqual([...PUZZLES].sort()); });
});

describe("hội thoại", () => {
  test("đang nói thì phím đánh, nhảy chỉ sang câu; nói xong không tự ra đòn", () => {
    const made = quest();
    meet(made);
    made.input.tap("attack");
    made.input.tap("skill");
    made.adventure.step(DT, made.input);
    expect(made.adventure.talk?.index).toBe(1);
    expect(made.input.takePress("skill")).toBe(false);
    finishTalk(made);
    expect(made.adventure.talk).toBeNull();
    made.play(0.3);
    expect(made.combat.fighter.busy).toBe(false);
  });

  test("bỏ đi giữa chừng thì chưa tính là đã gặp", () => {
    const made = quest();
    meet(made);
    made.put(0, 0.5, 20);
    expect(made.adventure.talk).toBeNull();
    expect(questStep(made.progress)).toBe("meet");
  });

  test("lời của hai người đổi theo tiến độ, câu nào cũng ngắn", () => {
    const progress = new Progress(), said = new Set<string>();
    const hear = () => { for (const { id } of NPCS) { const lines = linesOf(id, progress); expect(lines.length).toBeGreaterThan(0); expect(lines.length).toBeLessThanOrEqual(4); for (const line of lines) { said.add(line); expect(line.length).toBeLessThan(125); } } };
    hear();
    progress.flags.add("metElder");
    for (const id of PUZZLES) { hear(); progress.puzzles.add(id); }
    for (const flag of ["gateOpen", "bossDown", "shardTaken"] as const) { hear(); progress.flags.add(flag); }
    for (const { id } of CHESTS) { hear(); progress.chests.add(id); }
    hear();
    expect(said.size).toBeGreaterThan(18);
  });
});

describe("đường vào đền", () => {
  test("cổng mở thì đi từ đỉnh vách qua cầu tới giữa sân, ghé trạm trên đường", () => {
    const made = quest();
    made.progress.flags.add("metElder");
    solveAll(made);
    knock(made);
    made.play(3);
    const player = spawnAt(0, GATE.y + 0.3, GATE.z + 2), input = new FakeInput();
    run(player, input, 0.3);
    let near = Infinity;
    const { station, court } = TEMPLE;
    for (const [x, z] of [[0, GATE.bridge.fromZ], [0, GATE.bridge.toZ], [0, -57], [court.x, court.z]]) {
      expect(walkTo(player, input, x, z, 8), `${x}, ${z}`).toBe(true);
      near = Math.min(near, Math.hypot(player.position.x - station.x, player.position.z - station.z));
    }
    expect(player.respawns).toBe(0);
    expect(player.position.y).toBeCloseTo(TEMPLE_ISLE.y + court.lift, 1);
    // Đi bộ trên cầu, tới cầu rồi về lại được
    expect(walkTo(player, input, 0, GATE.z + 2, 12)).toBe(true);
    made.put(0, TEMPLE_ISLE.y + 0.2, station.z);
    expect(made.combat.station.id).toBe("den");
  });

  test("cổng đóng thì không lối nào vào: đi bộ, nhảy qua cổng, lượn từ chỗ cao nhất", () => {
    quest();
    const blocked = spawnAt(0, GATE.y + 0.3, GATE.z + 1.5), walk = new FakeInput();
    run(blocked, walk, 0.3);
    walkTo(blocked, walk, 0, GATE.z - 2, 2);
    expect(blocked.position.z).toBeGreaterThan(GATE.z);
    for (const from of [[4.8, 12.6, -28.6], [-6, 12.6, -28.8], [19.5, 16.8, -21], [47, 14.8, 13]] as [number, number, number][]) {
      const player = spawnAt(...from), input = new FakeInput();
      run(player, input, 0.15);
      input.y = 1;
      input.press();
      let high = 0;
      for (let time = 0; time < 14; time += DT) {
        player.step(DT, input, toward(player, 0, -60));
        if (player.position.z < TEMPLE_ISLE.z + TEMPLE_ISLE.radius + 1) high = Math.max(high, player.position.y);
        if (player.respawns) break;
      }
      expect(high, from.join()).toBeLessThan(TEMPLE_ISLE.y - 0.6);
    }
  });

  test("hai trạm đều đứng được, đường vào đền không vướng", () => {
    expect(village.stations.map(({ id }) => id)).toEqual(["lang", "den"]);
    for (const { point, facing } of village.stations) {
      const player = spawnAt(point.x, point.y, point.z), input = new FakeInput();
      run(player, input, 0.4);
      expect(player.state).toBe("ground");
      expect(player.position.distanceTo(point)).toBeLessThan(0.15);
      expect(Math.cos(facing)).toBeCloseTo(-1);
    }
  });
});

describe("dấu chỉ hướng", () => {
  const camera = new THREE.PerspectiveCamera(55, 1280 / 720, 0.1, 500), room = { width: 1280, height: 720, left: 40, right: 40, top: 60, bottom: 90 };
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 2, -10);
  camera.updateMatrixWorld();
  const spot = (x: number, y: number, z: number) => markerSpot(camera, new THREE.Vector3(x, y, z), room);

  test("thấy đích thì ghim đúng chỗ", () => {
    const { x, y, angle } = spot(0, 2, -20);
    expect([Math.round(x), Math.round(y), angle]).toEqual([640, 360, null]);
  });
  test("mũi tên tránh khung đội hình và ô mục tiêu, ghim đúng chỗ thì để yên", () => {
    const team = { left: 1040, top: 250, right: 1260, bottom: 470 }, goal = { left: 20, top: 20, right: 310, bottom: 100 }, spell = { left: 1186, top: 614, right: 1260, bottom: 688 }, blocks = [goal, team, spell];
    const at = (x: number, y: number, angle: number | null) => { const spot = clearOf({ x, y, angle }, blocks, 1280, 720); return [spot.x, spot.y, spot.angle]; };
    expect(at(1236, 360, 0)).toEqual([1236, 496, 0]);
    expect(at(44, 64, 3)).toEqual([44, 126, 3]);
    expect(at(300, 64, -2)).toEqual([336, 64, -2]);
    expect(at(1236, 624, 1)).toEqual([1236, 570, 1]);
    expect(at(1236, 360, null)).toEqual([1236, 360, null]);
    expect(at(640, 624, 1)).toEqual([640, 624, 1]);
  });
  test("ngoài khung hình và sau lưng thì mũi tên nằm ở mép, đúng phía phải quay", () => {
    for (const [x, z, sign] of [[60, -10, 1], [-60, -10, -1], [15, 20, 1], [-15, 20, -1], [2, 30, 1]]) {
      const at = spot(x, 2, z);
      expect(at.angle, `${x}, ${z}`).not.toBeNull();
      expect(Math.sign(at.x - 640), `${x}, ${z}`).toBe(sign);
      expect(Math.sign(Math.cos(at.angle!))).toBe(sign);
      expect(at.x).toBeGreaterThanOrEqual(39.9);
      expect(at.x).toBeLessThanOrEqual(1240.1);
      expect(at.y).toBeGreaterThanOrEqual(59.9);
      expect(at.y).toBeLessThanOrEqual(630.1);
    }
    // Đúng ngay sau lưng vẫn phải ra một chỗ hợp lệ
    expect(Number.isFinite(spot(0, 2, 20).x + spot(0, 2, 20).y)).toBe(true);
  });
  test("chỉ câu đố gần nhất chưa giải; xong hết nhiệm vụ thì không còn dấu", () => {
    const progress = new Progress(), at = (x: number, z: number) => questTarget(progress, { x, z }, ground)!.clone();
    expect(at(0, 0).x).toBeCloseTo(elder.x);
    progress.flags.add("metElder");
    expect(at(-30, 0).x).toBeLessThan(-30);
    progress.puzzles.add("cau-suong");
    expect(at(-30, 0).x).toBeGreaterThan(20);
    for (const id of PUZZLES) progress.puzzles.add(id);
    for (const flag of ["gateOpen", "bossDown", "shardTaken"] as const) progress.flags.add(flag);
    expect(questTarget(progress, { x: 0, z: 0 }, ground)).toBeNull();
  });

  test("cầu sương đang hiện thì dấu chỉ trỏ sang đảo bên kia, không trỏ ngược về chậu đá", () => {
    const progress = new Progress(), from = { x: -40, z: -3 };
    progress.flags.add("metElder");
    expect(questTarget(progress, from, ground)!.x).toBe(MIST_BRIDGE.basin.x);
    expect(questTarget(progress, from, ground, undefined, true)!.x).toBe(MIST_ISLE.x);
    progress.puzzles.add("cau-suong");
    expect(questTarget(progress, from, ground, undefined, true)!.x).toBeGreaterThan(0);
  });
});
