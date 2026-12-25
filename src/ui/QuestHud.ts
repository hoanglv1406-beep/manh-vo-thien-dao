import type { Prompt } from "../adventure/Adventure";
import type { GameInput } from "../core/input";
import { TEXT } from "../data/strings";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";

/** Lời nhắc việc làm được ngay tại chỗ. Trên điện thoại chính nó là nút bấm. */
export function createQuestHud(layer: HTMLElement, input: GameInput) {
  const prompt = document.createElement("button"), key = document.createElement("span"), label = document.createElement("span");
  prompt.type = "button";
  prompt.tabIndex = -1;
  prompt.className = "prompt";
  key.className = "prompt-key";
  prompt.append(key, label);
  prompt.addEventListener("pointerdown", event => { event.preventDefault(); input.press("interact"); input.release("interact"); });
  layer.prepend(prompt);
  settings.watch(({ controls }) => { key.textContent = keyName(controls.keys.interact[0] ?? controls.keys.interact[1]); });

  let shown: Prompt["kind"] | null = null;
  return {
    update(next: Prompt | null) {
      const kind = next?.kind ?? null;
      if (kind === shown) return;
      shown = kind;
      if (kind) label.textContent = TEXT.prompts[kind];
      prompt.classList.toggle("on", kind !== null);
    },
  };
}
