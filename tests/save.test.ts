import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import * as THREE from "three";
import { Progress } from "../src/adventure/Progress";
import { Combat } from "../src/combat/Combat";
import { BACKUP_KEY, cleanSave, MIGRATIONS, readSave, SAVE_KEY, SAVE_VERSION, SaveSlot, type SaveStorage } from "../src/save/save";
import { captureGame, restoreParty, restoreProgress } from "../src/save/session";
import { ground } from "../src/world/Village";
import { FakeCombatInput } from "./combatHelpers";
import { DT } from "./helpers";
import { spawnAt, village } from "./villageHelpers";

const sample = readFileSync(new URL("./saves/v1.json", import.meta.url), "utf8");
function memory(json?: string) {
  const items = new Map<string, string>(json === undefined ? [] : [[SAVE_KEY, json]]);
  return { items, getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value); } };
}
function game(at: [number, number, number] = [0, 0.6, 25]) {
  const player = spawnAt(...at), progress = new Progress(), input = new FakeCombatInput();
  const combat = new Combat({ world: village.world, player, ground, station: village.station, camps: [] });
  const wait = (seconds: number) => { for (let i = 0; i < seconds / DT; i += 1) combat.step(DT, input, 0); };
  wait(1);
  return { player, progress, combat, input, wait };
}

test("lưu rồi nạp vào một ván khác: vị trí, máu, người ra sân, rương, câu đố, nhiệm vụ đều khớp", () => {
  const first = game([12, 1.2, 9]), storage = memory();
  first.combat.party.members[0].hp = 0;
  first.combat.party.members[1].hp = 412;
  first.combat.party.members[1].energy = 55;
  first.combat.party.index = 1;
  first.progress.chests.add("hien-nha");
  first.progress.puzzles.add("thap-den");
  first.progress.flags.add("metElder");
  expect(new SaveSlot(storage).write(captureGame(first.combat, first.progress))).toBe(true);

  const { found } = new SaveSlot(storage), second = game();
  if (found.status !== "ready") throw new Error(found.status);
  restoreProgress(found.data, second.progress);
  restoreParty(found.data, second.combat, village.world);
  second.wait(0.5);
  expect(second.player.position.distanceTo(first.player.position)).toBeLessThan(0.1);
  expect(second.combat.party.members.map(({ hp }) => hp)).toEqual([0, 412, 1000]);
  expect(second.combat.party.active.spec.id).toBe("nhien");
  expect(second.combat.party.members[1].energy).toBe(55);
  expect(second.progress).toEqual(first.progress);
});

test("bản lưu phiên bản 1 luôn đọc được (file mẫu này không bao giờ sửa)", () => {
  const read = readSave(sample);
  if (read.status !== "ready") throw new Error(read.status);
  expect(read.data).toMatchObject({ version: SAVE_VERSION, active: "moc", station: "lang", chests: ["hien-nha", "dinh-vach"], puzzles: ["chong-chong"], quest: { metElder: true, bossDown: false } });
  expect(read.data.members.nhien).toEqual({ hp: 333, energy: 100 });
  expect(read.data.place).toEqual({ x: 7.2, y: 0.4, z: 9.5, facing: 1.2 });
  // Có đủ hàm chuyển từ mọi phiên bản cũ.
  for (let version = 1; version < SAVE_VERSION; version += 1) expect(MIGRATIONS[version]).toBeTypeOf("function");
});

test("bản lưu hỏng được cất riêng rồi chơi như chưa có; mục nào sai thì chỉ mục đó về mặc định", () => {
  for (const json of ["{hỏng", "null", "[]", "3", "{}", '{"version":"1"}', '{"version":0}']) {
    const storage = memory(json), slot = new SaveSlot(storage);
    expect(slot.found.status, json).toBe("broken");
    expect(storage.items.get(BACKUP_KEY)).toBe(json);
    expect(slot.write(cleanSave({}))).toBe(true);
  }
  expect(new SaveSlot(memory()).found.status).toBe("none");
  const clean = cleanSave({ version: 1, place: { x: "đông", y: 0, z: 0 }, members: { lam: { hp: -5 }, moc: 7 }, chests: ["a", "a", 3, null, "bản-sau"], puzzles: "hết", quest: { gateOpen: 1, bossDown: true } });
  expect(clean.place).toBeNull();
  expect(clean.members).toEqual({ lam: { hp: 0, energy: 0 } });
  expect(clean.chests).toEqual(["a", "bản-sau"]);
  expect(clean.puzzles).toEqual([]);
  expect(clean.quest).toEqual({ metElder: false, gateOpen: false, bossDown: true, shardTaken: false, metDam: false, damFixed: false, thachJoined: false, bullDown: false, shard2Taken: false });
});

test("bản lưu của game mới hơn không bị ghi đè; chọn Chơi mới thì cất riêng rồi mới thay", () => {
  const json = JSON.stringify({ version: SAVE_VERSION + 1, bí: "mật" }), storage = memory(json), slot = new SaveSlot(storage);
  expect(slot.found.status).toBe("newer");
  expect(slot.write(cleanSave({}))).toBe(false);
  expect(storage.items.get(SAVE_KEY)).toBe(json);
  slot.startOver();
  expect(storage.items.get(BACKUP_KEY)).toBe(json);
  expect(slot.write(cleanSave({}))).toBe(true);
});

test("trình duyệt cấm lưu thì vẫn chơi được, chỉ báo là không lưu", () => {
  const locked: SaveStorage = { getItem() { throw new Error("cấm"); }, setItem() { throw new Error("cấm"); } };
  for (const slot of [new SaveSlot(locked), new SaveSlot(null)]) {
    expect(slot.found.status).toBe("none");
    slot.startOver();
    expect(slot.write(cleanSave({}))).toBe(false);
  }
});

test("chỗ đã lưu không còn đất, cả đội đã gục, máu quá mức: về trạm, đầy máu, cắt về tối đa", () => {
  const { combat, player, wait } = game(), save = cleanSave({ version: 1, place: { x: 47, y: 30, z: 40, facing: 0 }, members: { lam: { hp: 0 }, nhien: { hp: 0 }, moc: { hp: 0 } } });
  restoreParty(save, combat, village.world);
  expect(player.position.distanceTo(village.station.point)).toBeLessThan(0.01);
  expect(combat.party.members.every(({ hp, maxHp }) => hp === maxHp)).toBe(true);
  save.members.lam.hp = 99999;
  save.active = "ai đó";
  restoreParty(save, combat, village.world);
  expect(combat.party.members[0].hp).toBe(900);
  expect(combat.party.index).toBe(0);
  wait(0.5);
  expect(player.state).toBe("ground");
});

test("đang bay hay leo thì lưu chỗ đứng an toàn gần nhất", () => {
  const { combat, player, progress, input, wait } = game(), from = player.position.clone();
  input.press();
  wait(0.4);
  expect(player.state).not.toBe("ground");
  const { place } = captureGame(combat, progress);
  expect(new THREE.Vector3(place!.x, place!.y, place!.z).distanceTo(from)).toBeLessThan(0.3);
});

test("mỗi lượt ghé trạm chỉ báo một lần; đi ra rồi vào lại mới báo tiếp", () => {
  const { combat, player, wait } = game(), visits = () => combat.drain().filter(event => event.type === "station").length;
  visits();
  player.teleport(village.station.point);
  wait(3);
  expect(visits()).toBe(1);
  player.teleport(village.spawn);
  wait(0.5);
  player.teleport(village.station.point);
  wait(1);
  expect(visits()).toBe(1);
});

test("mở rồi lưu nhiều lần liền: chỗ đứng không cao dần lên, hướng nhìn luôn trong một vòng", () => {
  const { player, combat, progress } = game([12, 1.2, 9]);
  player.facing += 40 * Math.PI;
  const first = captureGame(combat, progress);
  expect(Math.abs(first.place!.facing)).toBeLessThanOrEqual(Math.PI + 0.001);
  expect(Math.sin(first.place!.facing)).toBeCloseTo(Math.sin(player.facing), 2);
  let save = first;
  for (let i = 0; i < 20; i += 1) { restoreParty(save, combat, village.world); save = captureGame(combat, progress); }
  expect(Math.abs(save.place!.y - first.place!.y)).toBeLessThan(0.05);
});
