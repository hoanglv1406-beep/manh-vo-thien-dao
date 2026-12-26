import * as THREE from "three";
import { Adventure } from "../src/adventure/Adventure";
import { Progress } from "../src/adventure/Progress";
import { stepOf, targetIn } from "../src/adventure/Quest";
import type { CombatOptions } from "../src/combat/Combat";
import { ground } from "../src/world/Village";
import { PUZZLES } from "../src/data/adventure";
import type { CampSpec } from "../src/data/enemies";
import { TERRACE_ZONE, VILLAGE_ZONE } from "../src/data/zones";
import { Growth } from "../src/growth/Growth";
import { Water } from "../src/water/Water";
import { spot, terraceGround } from "../src/world/terraces/shape";
import { buildTerraces, terraceStations } from "../src/world/terraces/Terraces";
import { arena } from "./combatHelpers";
import { DT } from "./helpers";
import { village } from "./villageHelpers";

type Target = Parameters<typeof targetIn>;
/** Bước nhiệm vụ ở làng; bước ở ruộng, null khi chưa xong làng; chỗ dấu chỉ trỏ tới ở làng. */
export const questStep = (progress: Progress) => stepOf(VILLAGE_ZONE, progress).id;
export const fieldStep = (progress: Progress) => stepOf(VILLAGE_ZONE, progress).done ? null : stepOf(TERRACE_ZONE, progress).id;
export const questTarget = (progress: Progress, from: Target[2], ground: Target[3], out?: Target[4], wayUp?: Target[5]) => targetIn(VILLAGE_ZONE, progress, from, ground, out, wayUp);

/** Các test dùng chung một bản đồ, nên cầu của lần trước phải tắt đi. */
let last: Adventure | undefined;

function tidy() {
  if (!last) return;
  const { village: { bridge, gate }, fields, zones } = last;
  for (const toggle of [bridge["toggle"], gate["bridge"], gate["doors"], fields["rubble"], fields.raft["toggle"], ...zones.flatMap(zone => [...zone["late"], ...zone["leavers"]]).map(({ box }) => box), ...last["options"].combat.bull?.pillars.map(({ box }) => box) ?? []]) toggle.on = false;
}

/** Bản đồ thật với chiến đấu, rương và câu đố; mặc định không có địch. */
export function quest(at: [number, number, number] = [0, 0.5, 20], progress = new Progress(), options: Partial<Omit<CombatOptions, "player">> = {}) {
  let adventure: Adventure | undefined;
  tidy();
  const made = arena([], {
    world: village.world, at, ground, station: village.station, stations: village.stations, player: { killY: village.killY, updrafts: village.updrafts },
    onBlow: blow => adventure?.blow(blow), onFightWon: id => adventure?.fightWon(id), ...options,
  });
  adventure = new Adventure({ world: village.world, ground, combat: made.combat, progress });
  return drive(made, adventure, progress);
}

let terraces: ReturnType<typeof buildTerraces> | undefined;
/** Ruộng Bậc Thang thật, đã xong làng; mặc định không có địch. */
export function fieldQuest(at: { angle: number; out: number }, progress = afterVillage(), camps: CampSpec[] = [], options: Partial<Omit<CombatOptions, "player">> = {}) {
  terraces ??= buildTerraces();
  tidy();
  const { world } = terraces, { x, z } = spot(at.angle, at.out), water = new Water(progress), growth = new Growth(progress);
  let adventure: Adventure | undefined;
  const made = arena(camps, { world, at: [x, terraceGround(x, z) + 0.05, z], ground: terraceGround, stations: terraceStations, water, player: { water }, onSlain: foe => adventure?.slain(foe), onFightWon: id => adventure?.fightWon(id), ...options });
  adventure = new Adventure({ world, ground: terraceGround, combat: made.combat, progress, water, growth });
  adventure.restore();
  return { ...drive(made, adventure, progress), water, growth, world };
}
export function afterVillage() {
  const progress = new Progress();
  for (const id of PUZZLES) progress.puzzles.add(id);
  for (const flag of ["metElder", "gateOpen", "bossDown", "shardTaken"] as const) progress.flags.add(flag);
  return progress;
}

function drive(made: ReturnType<typeof arena>, adventure: Adventure, progress: Progress) {
  const main = last = adventure, input = made.input, seen: string[] = [];
  const play = (seconds: number, each?: (time: number) => boolean | void, view = 0) => made.play(seconds, time => {
    main.step(DT, made.input);
    // Khu mới và trạm mới có test riêng (map.test.ts), để riêng ra cho các test khác dễ đọc.
    seen.push(...main.drain().map(event => event.type).filter(type => type !== "area" && type !== "stationFound"));
    return each?.(time);
  }, view);
  const put = (x: number, y: number, z: number, facing = 0) => { made.player.teleport(new THREE.Vector3(x, y, z), facing); play(0.4); };
  /** Đứng trước một điểm, cách chừng ahead mét về phía góc turn, quay mặt về nó. */
  const face = (spot: { x: number; z: number }, y: number, turn: number, ahead: number) => put(spot.x + Math.sin(turn) * ahead, y + 0.05, spot.z + Math.cos(turn) * ahead, turn + Math.PI);
  return { ...made, adventure: main, progress, input, seen, play, put, face };
}
