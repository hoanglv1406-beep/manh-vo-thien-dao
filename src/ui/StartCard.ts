import { ACTIONS, type Action } from "../data/controls";
import { TEXT } from "../data/strings";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";

export interface CardActions { play(): void; settings(): void; station(): void }

/** Thẻ bắt đầu, tạm dừng và báo lỗi. */
export function createStartCard(layer: HTMLElement, actions: CardActions) {
  const card = document.createElement("section");
  card.className = "card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", "card-title");
  const rows = (list: readonly (readonly string[])[]) => list.map(([key, what]) => {
    const row = document.createElement("div"), term = document.createElement("dt"), text = document.createElement("dd");
    term.textContent = key;
    text.textContent = what;
    row.append(term, text);
    return row;
  });
  card.innerHTML = `
    <p class="card-chapter">${TEXT.chapter}</p>
    <h1 id="card-title">${TEXT.title}</h1>
    <p class="card-note">${TEXT.intro}</p>
    <dl class="keys keys-desktop"></dl>
    <dl class="keys keys-touch"></dl>
    <button type="button" class="play" disabled>${TEXT.loading}</button>
    <div class="card-more">
      <button type="button" class="quiet to-settings">${TEXT.settings}</button>
      <button type="button" class="quiet to-station" hidden>${TEXT.toStation}</button>
    </div>`;
  layer.append(card);
  const find = <T extends HTMLElement>(selector: string) => card.querySelector<T>(selector)!;
  const title = find("h1"), note = find(".card-note"), button = find<HTMLButtonElement>(".play"), toSettings = find(".to-settings"), toStation = find(".to-station");
  find(".keys-touch").append(...rows(TEXT.controlsTouch));
  settings.watch(({ controls }) => {
    const names = Object.fromEntries(ACTIONS.map(action => [action, keyName(controls.keys[action][0])])) as Record<Action, string>;
    find(".keys-desktop").replaceChildren(...rows(TEXT.controlsDesktop(names)));
  });
  let failed = false;
  button.addEventListener("click", () => { if (failed) location.reload(); else actions.play(); });
  toSettings.addEventListener("click", () => actions.settings());
  toStation.addEventListener("click", () => actions.station());

  const show = (focus: HTMLElement) => {
    card.classList.remove("gone");
    card.inert = false;
    focus.focus({ preventScroll: true });
  };
  return {
    ready() {
      button.disabled = false;
      button.textContent = TEXT.start;
      if (!card.inert) button.focus({ preventScroll: true });
    },
    fail() {
      failed = true;
      note.textContent = TEXT.loadError;
      button.disabled = false;
      button.textContent = TEXT.reload;
    },
    hide() {
      card.classList.add("gone");
      card.inert = true;
    },
    showPause() {
      title.textContent = TEXT.paused;
      note.textContent = TEXT.pausedNote;
      button.textContent = TEXT.resume;
      toStation.hidden = false;
      show(button);
    },
    /** Hiện lại thẻ sau khi đóng Cài đặt. */
    back() { show(toSettings); },
  };
}
