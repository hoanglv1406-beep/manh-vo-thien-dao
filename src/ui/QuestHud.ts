import * as THREE from "three";
import type { Adventure } from "../adventure/Adventure";
import type { Progress } from "../adventure/Progress";
import { questStep, questTarget, sealsLeft } from "../adventure/Quest";
import type { GameInput } from "../core/input";
import { PUZZLES } from "../data/adventure";
import { STEP_TEXT } from "../data/quest";
import { TEXT } from "../data/strings";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";
import { markerSpot } from "./marker";

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent?: HTMLElement): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = className;
  parent?.append(element);
  return element;
};
/** Gần đích hơn chừng này mét thì ẩn dấu chỉ: đã thấy tận mắt rồi. */
const ARRIVED = 3;

/** Mục tiêu hiện tại, dấu chỉ hướng, lời nhắc việc làm được ngay, và khung hội thoại. */
export function createQuestHud(layer: HTMLElement, input: GameInput, adventure: Adventure, progress: Progress, ground: (x: number, z: number) => number) {
  const root = make("div", "quest-hud");
  const goal = make("section", "goal", root), goalText = make("p", "goal-text", goal), goalCount = make("p", "goal-count", goal);
  goal.setAttribute("aria-label", TEXT.goal);
  goal.setAttribute("aria-live", "polite");
  const marker = make("div", "marker", root), pin = make("i", "marker-pin", marker), arrow = make("i", "marker-arrow", marker), away = make("span", "marker-away", marker);
  marker.setAttribute("aria-hidden", "true");

  const press = (event: Event) => { event.preventDefault(); input.press("interact"); input.release("interact"); };
  const prompt = make("button", "prompt", root), key = make("span", "prompt-key", prompt), label = make("span", "", prompt);
  prompt.type = "button";
  prompt.tabIndex = -1;
  prompt.addEventListener("pointerdown", press);

  const talk = make("section", "talk", root), who = make("h2", "talk-name", talk), line = make("p", "talk-line", talk), next = make("p", "talk-next", talk);
  talk.setAttribute("aria-live", "polite");
  talk.addEventListener("pointerdown", press);
  layer.prepend(root);

  let keyText = "";
  settings.watch(({ controls }) => { key.textContent = keyText = keyName(controls.keys.interact[0] ?? controls.keys.interact[1]); });

  let shownPrompt = "", shownGoal = "", shownTalk = "", shownAway = -1, marked = false;
  const at = new THREE.Vector3();
  return {
    /** feet: chỗ vẽ người chơi trong khung hình này. */
    update(camera: THREE.PerspectiveCamera, feet: THREE.Vector3) {
      const step = questStep(progress), left = sealsLeft(progress), goalNow = `${step} ${left}`;
      if (goalNow !== shownGoal) {
        goalText.textContent = STEP_TEXT[step];
        goalCount.textContent = step === "puzzles" ? TEXT.seals(PUZZLES.length - left, PUZZLES.length) : "";
        goalCount.hidden = step !== "puzzles";
        // Nháy một cái cho biết mục tiêu vừa đổi
        if (shownGoal) { goal.classList.remove("fresh"); void goal.offsetWidth; goal.classList.add("fresh"); }
        shownGoal = goalNow;
      }

      const offered = adventure.prompt, words = offered ? offered.label ?? TEXT.prompts[offered.kind] : "";
      if (words !== shownPrompt) {
        shownPrompt = words;
        if (words) label.textContent = words;
        prompt.classList.toggle("on", words !== "");
      }

      const speech = adventure.talk, talkNow = speech ? `${speech.npc} ${speech.index}` : "";
      if (talkNow !== shownTalk) {
        shownTalk = talkNow;
        layer.classList.toggle("talking", speech !== null);
        if (speech) {
          who.textContent = speech.name;
          line.textContent = speech.lines[speech.index];
          next.textContent = TEXT.talkNext(input.touch ? null : keyText, speech.index === speech.lines.length - 1);
        }
      }

      const target = speech || adventure.fighting ? null : questTarget(progress, feet, ground, at, adventure.bridge.shown), far = target ? target.distanceTo(feet) : 0, show = target !== null && far > ARRIVED;
      if (show !== marked) { marked = show; marker.classList.toggle("on", show); }
      if (!show) return;
      at.y += 2.6;
      // Cụm nút cảm ứng ở góc phải dưới: màn hình ngang thì chừa bên phải, màn hình đứng thì chừa bên dưới
      const width = layer.clientWidth, height = layer.clientHeight, buttons = input.touch ? settings.value.controls.buttonSize : 0, wide = width > height;
      const { x, y, angle } = markerSpot(camera, at, { width, height, left: 44, right: buttons && wide ? 48 + 238 * buttons : 44, top: 64, bottom: buttons && !wide ? 60 + 260 * buttons : 96 });
      marker.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      pin.hidden = angle !== null;
      arrow.hidden = angle === null;
      if (angle !== null) arrow.style.transform = `rotate(${angle.toFixed(3)}rad)`;
      const meters = Math.round(far);
      if (meters !== shownAway) { shownAway = meters; away.textContent = `${meters} m`; }
    },
  };
}
