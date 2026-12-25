import * as THREE from "three";
import { PUZZLES } from "../data/adventure";
import { BULL_DUEL } from "../data/bull";
import { AREAS } from "../data/map";
import { DAM_LINES, DUCK_LINES, FIELD_HINTS, FIELD_NPCS, FIELD_STEP_TEXT, FLOCKS, POTTER_LINES, type FieldStep } from "../data/fieldQuest";
import { STEP_TEXT, type NpcId } from "../data/quest";
import { FIELD_TEXT, TEXT } from "../data/strings";
import { ARENA, CAVE, FIELD_PUZZLES, PIER, STELE_OUT, WHEELS, type FieldPuzzle } from "../data/terraces";
import { ropeBridgeEnds } from "../world/terraces/ropeBridge";
import { spot, steps } from "../world/terraces/shape";
import type { Progress } from "./Progress";
import { linesOf, questStep, questTarget, sealsLeft } from "./Quest";

/** Nhiệm vụ chính nối qua các vùng: xong làng thì tới ruộng. Cũng như Quest.ts, mọi thứ suy ra từ Progress. */

const FIELD_AREAS = AREAS.filter(({ zone }) => zone === "ruong-bac-thang").map(({ id }) => id);

/** Bước đang làm ở Ruộng Bậc Thang, null khi chưa xong làng. */
export function fieldStep(progress: Progress): FieldStep | null {
  const { flags, puzzles, areas } = progress;
  if (questStep(progress) !== "done") return null;
  if (flags.has("shard2Taken")) return "rest";
  if (flags.has("bullDown")) return "shard2";
  if (flags.has("damFixed")) return "bull";
  if (!flags.has("metDam")) return FIELD_AREAS.some(id => areas.has(id)) ? "dam" : "cross";
  return FIELD_PUZZLES.every(id => puzzles.has(id)) ? "repair" : "water";
}
export const partsLeft = ({ puzzles }: Progress) => FIELD_PUZZLES.filter(id => !puzzles.has(id)).length;

/** Mục tiêu hiện trên màn hình. key đổi là lúc mục tiêu vừa đổi. */
export function goalOf(progress: Progress): { key: string; text: string; count: string } {
  const step = fieldStep(progress);
  if (step) { const left = partsLeft(progress); return { key: `${step} ${left}`, text: FIELD_STEP_TEXT[step], count: step === "water" ? FIELD_TEXT.parts(FIELD_PUZZLES.length - left, FIELD_PUZZLES.length) : "" }; }
  const village = questStep(progress), left = sealsLeft(progress);
  return { key: `${village} ${left}`, text: STEP_TEXT[village], count: village === "puzzles" ? TEXT.seals(PUZZLES.length - left, PUZZLES.length) : "" };
}

const PUZZLE_SPOTS: Record<FieldPuzzle, { x: number; z: number }> = { "bac-nuoc": spot(CAVE.angle, 66), "be-tre": spot(PIER.angle, PIER.out), "ba-guong": spot(WHEELS[1].angle, STELE_OUT) };

/** Chỗ dấu chỉ hướng trỏ tới, null khi không còn gì phải tìm. */
export function goalTarget(progress: Progress, from: { x: number; z: number }, ground: (x: number, z: number) => number, out = new THREE.Vector3(), bridgeUp = false): THREE.Vector3 | null {
  const step = fieldStep(progress), on = ({ x, z }: { x: number; z: number }) => out.set(x, ground(x, z), z);
  if (!step) return questTarget(progress, from, ground, out, bridgeUp);
  if (step === "rest") return null;
  if (step === "cross") { const { north, south } = ropeBridgeEnds(); return out.copy(from.z < north.z - 2 ? north : south); }
  if (step === "dam") return on(spot(FIELD_NPCS[0].angle, FIELD_NPCS[0].out));
  if (step === "repair") return on(steps[5].foot);
  if (step === "bull") return on(ARENA);
  if (step === "shard2") return on(BULL_DUEL.shard);
  const spots = FIELD_PUZZLES.filter(id => !progress.puzzles.has(id)).map(id => PUZZLE_SPOTS[id]), far = (place: { x: number; z: number }) => Math.hypot(place.x - from.x, place.z - from.z);
  return on(spots.reduce((best, place) => (far(place) < far(best) ? place : best)));
}

/** Người này nói gì lúc này, ở mọi vùng. */
export function wordsOf(npc: NpcId, progress: Progress): readonly string[] {
  if (npc === "elder" || npc === "lampwright") return linesOf(npc, progress);
  if (npc === "duckgirl") {
    const left = FLOCKS.filter(({ id }) => !progress.flocks.has(id));
    if (!left.length) return DUCK_LINES.done;
    return left.length === FLOCKS.length ? [...DUCK_LINES.ask, left[0].hint] : [DUCK_LINES.more(left.length), left[0].hint];
  }
  const { flags, puzzles } = progress, missing = FIELD_PUZZLES.find(id => !puzzles.has(id));
  // Đi tới đây trước khi xong làng thì không thể, nhưng vẫn có lời để nói.
  const step = !flags.has("metDam") ? "dam" : flags.has("shard2Taken") ? "rest" : flags.has("bullDown") ? "shard2" : flags.has("damFixed") ? "bull" : missing ? "water" : "repair";
  if (npc === "potter") return POTTER_LINES[step === "dam" || step === "water" ? step : "repair"];
  return step === "water" ? [...DAM_LINES.water, FIELD_HINTS[missing!]] : DAM_LINES[step];
}
