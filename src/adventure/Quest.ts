import * as THREE from "three";
import { CHESTS, LAMPS, MIST_BRIDGE, MIST_ISLE, PINWHEELS, PUZZLES, type PuzzleId } from "../data/adventure";
import { ALL_CHESTS, CHEST_LINES, ELDER_LINES, GATE, HINT_LINES, NOTHING_LEFT, NPCS, TEMPLE, TEMPLE_ISLE, type NpcId, type StepId } from "../data/quest";
import type { Progress } from "./Progress";

/** Bước đang làm: bước đầu tiên chưa xong. Không lưu riêng, nên không bao giờ lệch với việc đã làm. */
export function questStep({ flags, puzzles }: Progress): StepId {
  if (!flags.has("metElder")) return "meet";
  if (flags.has("shardTaken")) return "done";
  if (flags.has("bossDown")) return "shard";
  if (flags.has("gateOpen")) return "boss";
  return PUZZLES.every(id => puzzles.has(id)) ? "gate" : "puzzles";
}

export const sealsLeft = ({ puzzles }: Progress) => PUZZLES.filter(id => !puzzles.has(id)).length;

const PUZZLE_SPOTS: Record<PuzzleId, { x: number; z: number }> = { "chong-chong": PINWHEELS.posts[1], "thap-den": LAMPS.stele, "cau-suong": MIST_BRIDGE.basin };

/** Chỗ dấu chỉ hướng trỏ tới. null khi không còn gì phải tìm. bridgeUp: cầu sương đang hiện, nên việc tiếp theo là đi qua nó. */
export function questTarget(progress: Progress, from: { x: number; z: number }, ground: (x: number, z: number) => number, out = new THREE.Vector3(), bridgeUp = false): THREE.Vector3 | null {
  const step = questStep(progress), on = ({ x, z }: { x: number; z: number }) => out.set(x, ground(x, z), z);
  if (step === "meet") return on(NPCS[0]);
  if (step === "gate") return out.set(GATE.x, GATE.y, GATE.z);
  if (step === "boss" || step === "shard") return out.set(TEMPLE.court.x, TEMPLE_ISLE.y + TEMPLE.court.lift, TEMPLE.court.z);
  if (step === "done") return null;
  if (bridgeUp && !progress.puzzles.has("cau-suong")) return on(MIST_ISLE);
  // Câu đố chưa giải gần nhất
  const spots = PUZZLES.filter(id => !progress.puzzles.has(id)).map(id => PUZZLE_SPOTS[id]), far = (spot: { x: number; z: number }) => Math.hypot(spot.x - from.x, spot.z - from.z);
  return on(spots.reduce((best, spot) => (far(spot) < far(best) ? spot : best)));
}

/** Người này nói gì lúc này. */
export function linesOf(npc: NpcId, progress: Progress): readonly string[] {
  if (npc === "elder") return ELDER_LINES[questStep(progress)];
  const puzzle = PUZZLES.find(id => !progress.puzzles.has(id));
  if (puzzle) return HINT_LINES[puzzle];
  const chest = CHESTS.find(({ id }) => !progress.chests.has(id) && CHEST_LINES[id]);
  if (chest) return CHEST_LINES[chest.id];
  return CHESTS.every(({ id }) => progress.chests.has(id)) ? ALL_CHESTS : NOTHING_LEFT;
}
