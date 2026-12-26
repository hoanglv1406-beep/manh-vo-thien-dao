import * as THREE from "three";
import { afterAll, describe, expect, it, vi } from "vitest";
import { Adventure } from "../src/adventure/Adventure";
import { Progress } from "../src/adventure/Progress";
import { goalOf, goalTarget, linesOf } from "../src/adventure/Quest";
import { ZoneRules } from "../src/adventure/ZoneRules";
import { PLAYER } from "../src/data/player";
import { CONTENT, type ZoneContent } from "../src/data/zones";
import { Growth } from "../src/growth/Growth";
import { settings } from "../src/settings/settings";
import { CollisionWorld } from "../src/world/Collision";
import { Regions } from "../src/world/regions/Regions";
import { terraceRegion } from "../src/world/regions/terraces";
import { villageRegion } from "../src/world/regions/village";
import { ground } from "../src/world/Village";
import { afterVillage, quest } from "./adventureHelpers";

/** Một vùng bịa ra, chỉ là dữ liệu, đặt nhờ trên sân làng. Id, cờ và người chưa có trong game nên phải ép kiểu. */
const loot = (xp: number) => ({ xp, copper: xp / 10 });
const MADE_UP = {
  id: "vung-thu",
  chests: [
    { id: "ruong-thu", kind: "common", x: 2, z: 20, turn: 0 },
    { id: "ruong-sau", kind: "puzzle", x: -4, z: 20, turn: 0, after: "cau-do-thu" },
  ],
  puzzles: [{ id: "cau-do-thu", at: { x: -4, z: 24 }, solved: "Xong", hint: ["Gợi ý"] }],
  people: [{ id: "nguoi-thu", name: "Người Thử", x: 0, z: 16, turn: 0, says: { by: "step", lines: { gap: ["Chào bạn."], tim: ["Tìm đi."], xong: ["Cảm ơn."] }, hints: true }, meets: "gapThu" }],
  camps: [],
  steps: [
    { id: "gap", text: "Gặp Người Thử.", done: "gapThu", target: { x: 0, z: 16 } },
    { id: "tim", text: "Giải câu đố.", done: "puzzles", target: "puzzles", count: (have: number, all: number) => `${have}/${all}` },
    { id: "trum", text: "Hạ trùm.", done: "haThu", target: { x: 6, z: 20 } },
    { id: "nhan", text: "Nhận mảnh lõi.", done: "nhanThu", target: { x: 6, z: 20 } },
    { id: "xong", text: "Nghỉ ngơi." },
  ],
  boss: { fight: "tran-thu", down: "haThu", taken: "nhanThu", shard: { x: 6, z: 20 }, got: "Đã nhận mảnh lõi." },
  loot: { chests: { common: loot(10), hidden: loot(20), puzzle: loot(30) }, puzzle: loot(100), flags: { haThu: loot(400) } },
} as unknown as ZoneContent;

describe("khung chung cho mọi vùng", () => {
  const zones = CONTENT as ZoneContent[];
  zones.push(MADE_UP);
  afterAll(() => { zones.pop(); });

  it("vùng mới chỉ cần khai báo dữ liệu: người, câu đố, rương, nhiệm vụ, mảnh lõi và phần thưởng đều chạy", () => {
    const progress = afterVillage();
    for (const flag of ["metDam", "damFixed", "thachJoined", "bullDown", "shard2Taken"] as const) progress.flags.add(flag);
    const made = quest([0, 0.5, 20], progress), { adventure, input, play, put, seen } = made, growth = new Growth(progress), start = growth.total.xp;
    const rules = adventure.zones.at(-1)!, at = (x: number, z: number, turn = 0) => put(x, ground(x, z) + 0.05, z, turn), press = () => { input.tap("interact"); play(0.1); };
    expect(rules.constructor).toBe(ZoneRules);
    const heading = () => goalTarget(progress, made.player.position, ground)?.toArray().map(Math.round);

    expect(goalOf(progress).text).toBe("Gặp Người Thử.");
    expect(heading()).toEqual([0, Math.round(ground(0, 16)), 16]);
    at(0, 17.3, Math.PI);
    expect(adventure.prompt?.label).toContain("Người Thử");
    press();
    expect(adventure.talk?.lines).toEqual(["Chào bạn."]);
    press();
    expect(goalOf(progress)).toMatchObject({ text: "Giải câu đố.", count: "0/1" });
    expect(linesOf("nguoi-thu" as never, progress)).toEqual(["Tìm đi.", "Gợi ý"]);

    // Rương thưởng câu đố chỉ hiện ra sau khi giải xong
    at(-4, 21.1, Math.PI);
    expect(adventure.prompt).toBeNull();
    rules["solve"]("cau-do-thu");
    play(0.1);
    expect(adventure.prompt?.kind).toBe("chest");
    press();
    at(2, 21.1, Math.PI);
    press();
    expect([...progress.chests].sort()).toEqual(["ruong-sau", "ruong-thu"]);

    expect(goalOf(progress).text).toBe("Hạ trùm.");
    adventure.fightWon("tran-thu" as never);
    at(6, 20.8, Math.PI);
    expect(adventure.prompt?.kind).toBe("shard");
    press();
    expect(goalOf(progress).text).toBe("Nghỉ ngơi.");
    expect(heading()).toBeUndefined();
    expect(growth.total.xp - start).toBe(100 + 30 + 10 + 400);
    expect(seen).toEqual(["met", "solved", "chest", "chest", "bossDown", "shard"]);
  });

  it("mở lại bản lưu thì vùng khai báo bằng dữ liệu dựng lại đúng chỗ", () => {
    const progress = new Progress();
    progress.puzzles.add("cau-do-thu");
    const { adventure } = quest([0, 0.5, 20], progress);
    adventure.restore();
    expect(adventure.zones.at(-1)!.chests.map((_, i) => adventure.zones.at(-1)!.chestShown(i))).toEqual([true, true]);
    expect(adventure).toBeInstanceOf(Adventure);
  });
});

it("gỡ cả hai vùng thật thì trả hết khối, vật liệu riêng, ảnh, va chạm và lượt nghe cài đặt", async () => {
  // Chữ trên biển vẽ bằng canvas, Node không có nên đưa bút giả.
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({ fillText() {}, strokeText() {} }) }) });
  const world = new CollisionWorld(PLAYER.move.walkableNormalY), scene = new THREE.Group(), regions = new Regions([villageRegion([]), terraceRegion()], { world, scene });
  const listening = settings["listeners"].size, layers = world["layers"].length, breathe = () => Promise.resolve();
  await regions.arrive("lang", breathe);
  await regions.arrive("ruong-bac-thang", breathe);

  const kept = new Map<object, string>(), watch = (what: { addEventListener(type: "dispose", done: () => void): void }, name: string) => { if (!kept.has(what)) { kept.set(what, name); what.addEventListener("dispose", () => kept.delete(what)); } };
  let shared = 0;
  for (const id of ["lang", "ruong-bac-thang"]) regions.contentOf(id)!.group.traverse(object => {
    const { geometry, material } = object as Partial<THREE.Mesh>;
    if (geometry) watch(geometry, `khối của ${object.name}`);
    if (object instanceof THREE.InstancedMesh) watch(object, `bản sao của ${object.name}`);
    for (const each of material ? [material].flat() : []) {
      if (each.userData.shared) { shared += 1; continue; }
      watch(each, `vật liệu của ${object.name}`);
      for (const value of Object.values(each)) if (value instanceof THREE.Texture && !value.userData.shared) watch(value, `ảnh của ${object.name}`);
    }
  });
  expect(kept.size).toBeGreaterThan(80);
  expect(shared).toBeGreaterThan(10);
  expect(world["layers"].length).toBe(layers + 2);

  regions.update({ x: 1000, z: 0 }, 0);
  vi.unstubAllGlobals();
  expect([...kept.values()]).toEqual([]);
  expect(world["layers"].length).toBe(layers);
  expect(settings["listeners"].size).toBe(listening);
  expect([regions.stateOf("lang"), regions.stateOf("ruong-bac-thang")]).toEqual(["away", "away"]);
}, 60_000);
