import * as THREE from "three";
import { AREAS } from "../data/map";
import type { NpcId } from "../data/quest";
import { CONTENT, type Need, type Speech, type Spot, type StepSpec, type ZoneContent } from "../data/zones";
import type { Progress } from "./Progress";

/** Nhiệm vụ của mọi vùng. Bước, mục tiêu, dấu chỉ và lời thoại đều suy ra từ Progress và bảng khai báo trong data/zones, nên không bao giờ lệch với việc đã làm. */

type Ground = (x: number, z: number) => number;
const unsolved = ({ puzzles }: ZoneContent, progress: Progress) => puzzles.filter(({ id }) => !progress.puzzles.has(id));
export const puzzlesLeft = (content: ZoneContent, progress: Progress) => unsolved(content, progress).length;

function met(need: Need | undefined, content: ZoneContent, progress: Progress): boolean {
  if (!need) return false;
  if (need === "puzzles") return !puzzlesLeft(content, progress);
  if (need === "visited") return AREAS.some(({ id, zone }) => zone === content.id && progress.areas.has(id));
  return progress.flags.has(need);
}

/** Bước đang làm trong một vùng: bước đầu tiên chưa xong. Có cờ của bước sau rồi thì các bước trước coi như xong. */
export function stepOf(content: ZoneContent, progress: Progress): StepSpec {
  const { steps } = content, done = ({ done }: StepSpec) => met(done, content, progress);
  const barred = steps.find(step => step.first && !done(step));
  if (barred) return barred;
  let from = 0;
  steps.forEach((step, i) => { if (step.done !== "puzzles" && step.done !== "visited" && done(step)) from = i + 1; });
  return steps.slice(from).find(step => !done(step))!;
}

/** Vùng của nhiệm vụ chính lúc này: vùng đầu tiên chưa xong, xong hết thì là vùng cuối. */
export const currentZone = (progress: Progress) => CONTENT.find(content => stepOf(content, progress).done) ?? CONTENT[CONTENT.length - 1];

/** Mục tiêu hiện trên màn hình. key đổi là lúc mục tiêu vừa đổi. */
export function goalOf(progress: Progress): { key: string; text: string; count: string } {
  const content = currentZone(progress), { id, text, count } = stepOf(content, progress), left = puzzlesLeft(content, progress), all = content.puzzles.length;
  return { key: `${id} ${left}`, text, count: count?.(all - left, all) ?? "" };
}

/** Chỗ dấu chỉ hướng trỏ tới trong một vùng, null khi không còn gì phải tìm. wayUp: lối tạm của câu đố đang hiện, nên việc tiếp theo là đi qua nó. */
export function targetIn(content: ZoneContent, progress: Progress, from: Spot, ground: Ground, out = new THREE.Vector3(), wayUp = false): THREE.Vector3 | null {
  const { target } = stepOf(content, progress);
  if (!target) return null;
  const { x, y, z } = target === "puzzles" ? puzzleSpot(content, progress, from, wayUp) : typeof target === "function" ? target(from) : target;
  return out.set(x, y ?? (content.ground ?? ground)(x, z), z);
}
function puzzleSpot(content: ZoneContent, progress: Progress, from: Spot, wayUp: boolean): Spot {
  const left = unsolved(content, progress), across = wayUp && left.find(({ across }) => across)?.across, far = ({ x, z }: Spot) => Math.hypot(x - from.x, z - from.z);
  return across || left.map(({ at }) => at).reduce((best, spot) => (far(spot) < far(best) ? spot : best));
}
export const goalTarget = (progress: Progress, from: Spot, ground: Ground, out?: THREE.Vector3, wayUp?: boolean) => targetIn(currentZone(progress), progress, from, ground, out, wayUp);

/** Người này nói gì lúc này, ở mọi vùng. */
export function linesOf(npc: NpcId, progress: Progress): readonly string[] {
  for (const content of CONTENT) for (const { id, says } of content.people) if (id === npc) return speak(says, content, progress);
  return [];
}

function speak(says: Speech, content: ZoneContent, progress: Progress): readonly string[] {
  const [puzzle] = unsolved(content, progress);
  if (says.by === "step") {
    const { steps } = content, { lines } = says, at = stepOf(content, progress), now = steps.indexOf(at);
    // Bước chưa có lời riêng: lấy lời của bước trước đó, chưa có bước nào thì lấy lời đầu tiên.
    const known = steps.filter(({ id }) => lines[id]), step = known.filter(each => steps.indexOf(each) <= now).pop() ?? known[0], words = lines[step.id]!;
    return says.hints && at.done === "puzzles" && puzzle ? [...words, ...puzzle.hint] : words;
  }
  if (says.by === "hint") {
    if (puzzle) return puzzle.hint;
    const { chests } = content, chest = chests.find(({ id }) => !progress.chests.has(id) && says.chests[id]);
    if (chest) return says.chests[chest.id];
    return chests.every(({ id }) => progress.chests.has(id)) ? says.allFound : says.nothingLeft;
  }
  const { finds = [] } = content, left = finds.filter(({ id }) => !progress.flocks.has(id));
  if (!left.length) return says.done;
  return left.length === finds.length ? [...says.ask, left[0].hint] : [says.more(left.length), left[0].hint];
}
