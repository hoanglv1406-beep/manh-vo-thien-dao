import * as THREE from "three";
import type { Adventure } from "../adventure/Adventure";
import type { Progress } from "../adventure/Progress";
import { goalOf, goalTarget } from "../adventure/Journey";
import type { GameInput } from "../core/input";

import { TEXT } from "../data/strings";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";
import { clearOf, markerSpot, type MarkerBlock } from "./marker";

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

  /** Lề an toàn quanh màn hình (20px cộng tai thỏ), đọc từ CSS mỗi khi màn hình đổi cỡ hay xoay. */
  const safe = { left: 20, right: 20, top: 20, bottom: 20 };
  new ResizeObserver(() => {
    const { paddingLeft, paddingRight, paddingTop, paddingBottom } = getComputedStyle(root), read = (text: string) => parseFloat(text) || 20;
    Object.assign(safe, { left: read(paddingLeft), right: read(paddingRight), top: read(paddingTop), bottom: read(paddingBottom) });
  }).observe(root, { box: "content-box" });
  /** Các ô mà mũi tên chỉ hướng phải tránh. Đo lại nửa giây một lần, vì ô mục tiêu đổi cỡ theo chữ. */
  let blocks: MarkerBlock[] = [], measured = -1;
  const measure = () => {
    const base = layer.getBoundingClientRect();
    blocks = [...layer.querySelectorAll(".team, .vital, .goal, .spell, .gear, .pad-flask")].map(item => item.getBoundingClientRect()).filter(box => box.width > 0)
      .map(box => ({ left: box.left - base.left, top: box.top - base.top, right: box.right - base.left, bottom: box.bottom - base.top }))
      // Xếp từ trên xuống để trượt khỏi ô này thì xét tiếp ô dưới nó
      .sort((a, b) => a.top - b.top);
  };

  let shownPrompt = "", shownGoal = "", shownTalk = "", shownAway = -1, marked = false;
  const at = new THREE.Vector3();
  return {
    /** feet: chỗ vẽ người chơi trong khung hình này. */
    update(camera: THREE.PerspectiveCamera, feet: THREE.Vector3) {
      const { key: goalNow, text, count } = goalOf(progress);
      if (goalNow !== shownGoal) {
        goalText.textContent = text;
        goalCount.textContent = count;
        goalCount.hidden = !count;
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

      const target = speech || adventure.fighting ? null : goalTarget(progress, feet, ground, at, adventure.bridge.shown), far = target ? target.distanceTo(feet) : 0, show = target !== null && far > ARRIVED;
      if (show !== marked) { marked = show; marker.classList.toggle("on", show); }
      if (!show) return;
      at.y += 2.6;
      // Cụm nút cảm ứng ở góc phải dưới: màn hình ngang thì chừa bên phải, màn hình đứng thì chừa bên dưới
      const width = layer.clientWidth, height = layer.clientHeight, buttons = input.touch ? settings.value.controls.buttonSize : 0, wide = width > height;
      const now = performance.now();
      if (measured < 0 || now - measured > 500) { measured = now; measure(); }
      const { x, y, angle } = clearOf(markerSpot(camera, at, { width, height, left: safe.left + 24, right: safe.right + (buttons && wide ? 28 + 238 * buttons : 24), top: safe.top + 44, bottom: safe.bottom + (buttons && !wide ? 40 + 260 * buttons : 76) }), blocks, width, height);
      marker.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      pin.hidden = angle !== null;
      arrow.hidden = angle === null;
      if (angle !== null) arrow.style.transform = `rotate(${angle.toFixed(3)}rad)`;
      const meters = Math.round(far);
      if (meters !== shownAway) { shownAway = meters; away.textContent = `${meters} m`; }
    },
  };
}
