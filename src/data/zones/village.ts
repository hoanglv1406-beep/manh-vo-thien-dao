import { CHESTS, LAMPS, MIST_BRIDGE, MIST_ISLE, PINWHEELS } from "../adventure";
import { CAMPS } from "../enemies";
import { LOOT } from "../growth";
import { ALL_CHESTS, CHEST_LINES, ELDER_LINES, GATE, HINT_LINES, NOTHING_LEFT, NPCS, STEP_TEXT, TEMPLE, TEMPLE_ISLE } from "../quest";
import { TEXT } from "../strings";
import type { ZoneContent } from "./spec";

const [elder, lampwright] = NPCS, court = { x: TEMPLE.court.x, y: TEMPLE_ISLE.y + TEMPLE.court.lift, z: TEMPLE.court.z };

/** Làng Diều. */
export const VILLAGE_ZONE: ZoneContent = {
  id: "lang",
  chests: CHESTS,
  puzzles: [
    { id: "chong-chong", at: PINWHEELS.posts[1], solved: "Cả ba chong chóng đã đón gió", hint: HINT_LINES["chong-chong"] },
    { id: "thap-den", at: LAMPS.stele, solved: "Bốn ngọn đèn đã sáng đúng thứ tự", hint: HINT_LINES["thap-den"], needs: { hero: "nhien", x: 33.6, z: -9.8 } },
    { id: "cau-suong", at: MIST_BRIDGE.basin, solved: "Cầu sương đã đọng lại, đi được mãi", hint: HINT_LINES["cau-suong"], needs: { hero: "moc", ...MIST_BRIDGE.basin }, across: { x: MIST_ISLE.x, z: MIST_ISLE.z } },
  ],
  people: [
    { ...elder, says: { by: "step", lines: ELDER_LINES }, meets: "metElder" },
    { ...lampwright, says: { by: "hint", chests: CHEST_LINES, nothingLeft: NOTHING_LEFT, allFound: ALL_CHESTS } },
  ],
  camps: CAMPS,
  steps: [
    { id: "meet", text: STEP_TEXT.meet, done: "metElder", first: true, target: { x: elder.x, z: elder.z } },
    { id: "puzzles", text: STEP_TEXT.puzzles, done: "puzzles", target: "puzzles", count: TEXT.seals },
    { id: "gate", text: STEP_TEXT.gate, done: "gateOpen", target: { x: GATE.x, y: GATE.y, z: GATE.z } },
    { id: "boss", text: STEP_TEXT.boss, done: "bossDown", target: court },
    { id: "shard", text: STEP_TEXT.shard, done: "shardTaken", target: court },
    { id: "done", text: STEP_TEXT.done },
  ],
  boss: { fight: "duel", down: "bossDown", taken: "shardTaken", shard: court, got: "Đã nhận Mảnh Lõi Gió. Còn 4 mảnh nữa." },
  loot: { chests: LOOT.chests, puzzle: LOOT.puzzle, flags: { gateOpen: LOOT.gate, bossDown: LOOT.boss } },
};
