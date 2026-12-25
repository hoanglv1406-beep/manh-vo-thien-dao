import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { CHESTS, HIDDEN_ISLE, MIST_ISLE, PUZZLES } from "../src/data/adventure";
import { DEFAULT_KEYS } from "../src/data/controls";
import { AREAS, CLOUD_ZONES, MAP_STATIONS, MAP_VIEWS } from "../src/data/map";
import { TEMPLE_ISLE } from "../src/data/quest";
import { ZONES } from "../src/data/regions";
import { TERRACE_ISLAND } from "../src/data/terraces";
import { KITE_ISLAND, VILLAGE_ISLAND } from "../src/data/world";
import { cleanSave, readSave } from "../src/save/save";
import { areaAt } from "../src/world/areas";
import { insideRim } from "../src/world/Island";
import { ground, VILLAGE } from "../src/world/Village";
import { terraceStations } from "../src/world/terraces/Terraces";
import { quest } from "./adventureHelpers";

test("mọi chỗ đứng được đều thuộc một khu có tên, đúng vùng của nó", () => {
  const found = new Set<string>();
  for (const [zone, islands] of [["lang", [VILLAGE_ISLAND, KITE_ISLAND, TEMPLE_ISLE, HIDDEN_ISLE, MIST_ISLE]], ["ruong-bac-thang", [TERRACE_ISLAND]]] as const) {
    for (const island of islands) {
      const far = island.radius * 1.1;
      for (let x = island.x - far; x <= island.x + far; x += 1) for (let z = island.z - far; z <= island.z + far; z += 1) {
        if (insideRim(island, x, z) < 0) continue;
        const area = areaAt(x, z);
        expect(area?.zone, `${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(zone);
        found.add(area!.id);
      }
    }
  }
  expect([...found].sort()).toEqual(AREAS.map(({ id }) => id).sort());
  // Tên ghi đúng trong khu của nó.
  for (const { id, x, z } of AREAS) expect(areaAt(x, z)?.id).toBe(id);
});

test("trạm trên bản đồ khớp trạm trong game, và nằm trong khung nhìn của vùng", () => {
  const stations = [...VILLAGE.stations, ...terraceStations];
  expect(MAP_STATIONS.map(({ id }) => id).sort()).toEqual(stations.map(({ id }) => id).sort());
  for (const { id, zone } of MAP_STATIONS) {
    const { point: { x, z } } = stations.find(each => each.id === id)!;
    expect(areaAt(x, z)?.zone).toBe(zone);
    for (const view of MAP_VIEWS.filter(each => each.id === zone || each.id === "all")) expect(x > view.west && x < view.east && z > view.north && z < view.south).toBe(true);
  }
  // Vùng nào cũng có chỗ trên toàn cảnh.
  expect(ZONES.filter(({ built }) => !built).map(({ id }) => id)).toEqual(CLOUD_ZONES.map(({ zone }) => zone));
});

test("đi tới đâu khu đó hiện ra và chỉ báo một lần; ghé trạm thì trạm được nhớ", () => {
  const made = quest([0, 0.5, 20]), { progress, adventure } = made, news: string[] = [], drain = adventure.drain.bind(adventure);
  adventure.drain = () => { const events = drain(); news.push(...events.flatMap(event => (event.type === "area" ? [event.name] : []))); return events; };
  made.play(0.2);
  expect([...progress.areas]).toEqual(["san-lang"]);
  expect([...progress.stations]).toEqual(["lang"]);
  for (const [x, z] of [[29, 2], [0, 12], [29, 2]]) made.put(x, ground(x, z) + 0.1, z);
  expect(news).toEqual(["Sân Làng", "Bãi Đông"]);
  const { point } = VILLAGE.stations[1];
  made.put(point.x, point.y, point.z);
  expect([...progress.stations]).toEqual(["lang", "den"]);
  expect(progress.areas.has("den")).toBe(true);
});

test("dịch chuyển bỏ mọi thứ đang dở nhưng không hồi máu, không đặt lại bình", () => {
  const { combat, play, input } = quest(), [, den] = combat.stations;
  play(0.3);
  combat.party.members[0].hp = 300;
  combat.flasks = 1;
  input.tap("skill");
  play(0.1);
  expect(combat.fighter.busy).toBe(true);
  const hurt = combat.party.members[0].hp;
  expect(hurt).toBeLessThan(combat.party.members[0].maxHp);
  combat.settleAt(den);
  expect(combat.fighter.busy).toBe(false);
  expect(combat.party.members[0].hp).toBe(hurt);
  expect(combat.flasks).toBe(1);
  expect(combat.station).toBe(den);
});

test("bản lưu cũ: khu và trạm suy ra từ việc đã làm, đã có Thạch; việc chưa làm thì để trống", () => {
  const read = (version: number, more = {}) => {
    const raw = JSON.parse(readFileSync(new URL(`./saves/v${version}.json`, import.meta.url), "utf8")), found = readSave(JSON.stringify({ ...raw, ...more }));
    if (found.status !== "ready") throw new Error(found.status);
    return found.data;
  };
  for (const version of [1, 2, 3]) expect(read(version).quest).toMatchObject({ thachJoined: true, metDam: false, damFixed: false, bullDown: false, shard2Taken: false });
  const old = read(3);
  expect(old.areas).toEqual(["san-lang", "mep-tay", "vach-gio", "bai-dong"]);
  expect(old.stations).toEqual(["lang"]);
  const all = read(3, { chests: CHESTS.map(({ id }) => id), puzzles: PUZZLES, quest: { metElder: true, gateOpen: true, bossDown: true, shardTaken: true } });
  expect(all.areas.sort()).toEqual(AREAS.filter(({ zone }) => zone === "lang").map(({ id }) => id).sort());
  expect(all.stations).toEqual(["lang", "den"]);
  // Ván mới thì chưa có gì.
  expect(cleanSave({})).toMatchObject({ areas: [], stations: [], quest: { thachJoined: false } });
  expect(new Progress().areas.size).toBe(0);
});

test("phím M mở bản đồ", () => { expect(DEFAULT_KEYS.map).toEqual(["KeyM", null]); });
