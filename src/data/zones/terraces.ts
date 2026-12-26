import { outward, spot, steps, terraceGround } from "../../world/terraces/shape";
import { ropeBridgeEnds } from "../../world/terraces/ropeBridge";
import { BULL_DUEL } from "../bull";
import { DAM_LINES, DUCK_LINES, FIELD_CAMPS, FIELD_CHESTS, FIELD_HINTS, FIELD_NPCS, FIELD_STEP_TEXT, FLOCKS, POTTER_LINES } from "../fieldQuest";
import { LOOT } from "../growth";
import { FIELD_TEXT } from "../strings";
import { ARENA, CAVE, PIER, STELE_OUT, WHEELS } from "../terraces";
import type { PersonSpec, ZoneContent } from "./spec";

const [damkeeper, potter, duckgirl] = FIELD_NPCS.map(({ id, name, angle, out, aside }) => ({ id, name, ...spot(angle, out), turn: outward(angle) + aside })), { dam, water, repair } = POTTER_LINES;
const flat = ({ x, z }: { x: number; z: number }) => ({ x, z });
const people: PersonSpec[] = [
  { ...damkeeper, says: { by: "step", lines: DAM_LINES, hints: true }, meets: "metDam" },
  { ...potter, says: { by: "step", lines: { dam, water, repair } }, leaves: "thachJoined" },
  { ...duckgirl, says: { by: "finds", ...DUCK_LINES } },
];

/** Ruộng Bậc Thang. */
export const TERRACE_ZONE: ZoneContent = {
  id: "ruong-bac-thang",
  ground: terraceGround,
  chests: FIELD_CHESTS,
  puzzles: [
    { id: "bac-nuoc", at: spot(CAVE.angle, 66), solved: "Đã lấy được đá kè để sửa đập", hint: [FIELD_HINTS["bac-nuoc"]] },
    { id: "be-tre", at: spot(PIER.angle, PIER.out), solved: "Đã chở được gỗ lim để sửa đập", hint: [FIELD_HINTS["be-tre"]] },
    { id: "ba-guong", at: spot(WHEELS[1].angle, STELE_OUT), solved: "Ba guồng cùng quay, đưa đất sét lên để sửa đập", hint: [FIELD_HINTS["ba-guong"]] },
  ],
  people,
  camps: FIELD_CAMPS,
  finds: FLOCKS,
  steps: [
    { id: "cross", text: FIELD_STEP_TEXT.cross, done: "visited", target: from => { const { north, south } = ropeBridgeEnds(); return from.z < north.z - 2 ? north : south; } },
    { id: "dam", text: FIELD_STEP_TEXT.dam, done: "metDam", target: flat(damkeeper) },
    { id: "water", text: FIELD_STEP_TEXT.water, done: "puzzles", target: "puzzles", count: FIELD_TEXT.parts },
    { id: "repair", text: FIELD_STEP_TEXT.repair, done: "damFixed", target: flat(steps[5].foot) },
    { id: "bull", text: FIELD_STEP_TEXT.bull, done: "bullDown", target: flat(ARENA) },
    { id: "shard2", text: FIELD_STEP_TEXT.shard2, done: "shard2Taken", target: flat(BULL_DUEL.shard) },
    { id: "rest", text: FIELD_STEP_TEXT.rest },
  ],
  boss: { fight: "bull", down: "bullDown", taken: "shard2Taken", shard: { ...flat(BULL_DUEL.shard), y: BULL_DUEL.floor }, got: "Đã nhận Mảnh Lõi Gió thứ hai. Còn 3 mảnh nữa." },
  loot: { chests: LOOT.fields.chests, puzzle: LOOT.fields.puzzle, find: LOOT.fields.flock, flags: { damFixed: LOOT.fields.dam, bullDown: LOOT.fields.boss } },
};
