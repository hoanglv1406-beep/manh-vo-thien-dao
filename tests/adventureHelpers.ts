import * as THREE from "three";
import { Adventure } from "../src/adventure/Adventure";
import { Progress } from "../src/adventure/Progress";
import type { CombatOptions } from "../src/combat/Combat";
import { ground } from "../src/world/Village";
import { arena } from "./combatHelpers";
import { DT } from "./helpers";
import { village } from "./villageHelpers";

/** Các test dùng chung một bản đồ, nên cầu của lần trước phải tắt đi. */
let last: Adventure | undefined;

/** Bản đồ thật với chiến đấu, rương và câu đố; mặc định không có địch. */
export function quest(at: [number, number, number] = [0, 0.5, 20], progress = new Progress(), options: Partial<Omit<CombatOptions, "player">> = {}) {
  let adventure: Adventure | undefined;
  if (last) for (const toggle of [last.bridge["toggle"], last.gate["bridge"], last.gate["doors"]]) toggle.on = false;
  const made = arena([], {
    world: village.world, at, ground, station: village.station, stations: village.stations, player: { killY: village.killY, updrafts: village.updrafts },
    onBlow: blow => adventure?.blow(blow), onBossDown: () => adventure?.bossDown(), ...options,
  });
  adventure = new Adventure({ world: village.world, ground, combat: made.combat, progress });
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
