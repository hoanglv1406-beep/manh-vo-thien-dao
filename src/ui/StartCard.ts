import { ACTIONS, type Action } from "../data/controls";
import { TEXT } from "../data/strings";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";

export interface CardActions { resume(): void; continueGame(): void; newGame(): void; settings(): void; station(): void; team(): void; map(): void }

/** Bản lưu tìm thấy lúc mở game, để hiện ở menu chính. */
export interface SaveSummary {
  /** Dòng tả hành trình đang có. null: chưa có. */
  journey: string | null;
  /** Có bản lưu nhưng không dùng được. */
  problem: "broken" | "newer" | null;
}

/** Menu chính (Chơi tiếp, Chơi mới), thẻ tạm dừng và thẻ báo lỗi. */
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
    <div class="card-choices">
      <p class="card-save" hidden></p>
      <button type="button" class="play" disabled>${TEXT.loading}</button>
      <div class="card-more">
        <button type="button" class="quiet to-new" hidden>${TEXT.newGame}</button>
        <button type="button" class="quiet to-team" hidden>${TEXT.openTeam}</button>
        <button type="button" class="quiet to-map" hidden>${TEXT.openMap}</button>
        <button type="button" class="quiet to-settings">${TEXT.settings}</button>
        <button type="button" class="quiet to-station" hidden>${TEXT.toStation}</button>
      </div>
    </div>
    <div class="card-confirm" role="alertdialog" aria-labelledby="card-ask" aria-describedby="card-ask-note" hidden>
      <h2 id="card-ask">${TEXT.eraseAsk}</h2>
      <p id="card-ask-note"></p>
      <button type="button" class="play keep">${TEXT.eraseNo}</button>
      <button type="button" class="quiet erase">${TEXT.eraseYes}</button>
    </div>`;
  layer.append(card);
  const find = <T extends HTMLElement>(selector: string) => card.querySelector<T>(selector)!;
  const title = find("h1"), note = find(".card-note"), saveNote = find(".card-save"), button = find<HTMLButtonElement>(".card-choices .play");
  const toNew = find(".to-new"), toTeam = find(".to-team"), toMap = find(".to-map"), toSettings = find(".to-settings"), toStation = find(".to-station"), choices = find(".card-choices"), confirm = find(".card-confirm"), keep = find(".keep");
  find(".keys-touch").append(...rows(TEXT.controlsTouch));
  settings.watch(({ controls }) => {
    const names = Object.fromEntries(ACTIONS.map(action => [action, keyName(controls.keys[action][0])])) as Record<Action, string>;
    find(".keys-desktop").replaceChildren(...rows(TEXT.controlsDesktop(names)));
  });

  /** Nút chính đang làm việc gì. */
  let main: () => void = () => {};
  const ask = (value: boolean) => {
    confirm.hidden = !value;
    choices.hidden = value;
    // Giấu bảng phím để câu hỏi luôn nằm trong khung, kể cả trên điện thoại.
    card.classList.toggle("asking", value);
    (value ? keep : toNew).focus({ preventScroll: true });
  };
  button.addEventListener("click", () => main());
  toNew.addEventListener("click", () => ask(true));
  keep.addEventListener("click", () => ask(false));
  find(".erase").addEventListener("click", () => actions.newGame());
  toSettings.addEventListener("click", () => actions.settings());
  toTeam.addEventListener("click", () => actions.team());
  toMap.addEventListener("click", () => actions.map());
  toStation.addEventListener("click", () => actions.station());

  const show = (focus: HTMLElement) => {
    card.classList.remove("gone");
    card.inert = false;
    focus.focus({ preventScroll: true });
  };
  return {
    ready({ journey, problem }: SaveSummary) {
      button.disabled = false;
      const again = journey !== null;
      // Bản lưu của game mới hơn vẫn quý, nên bấm Chơi mới cũng phải hỏi.
      button.textContent = again ? TEXT.continueGame : TEXT.newGame;
      main = again ? actions.continueGame : problem === "newer" ? () => ask(true) : actions.newGame;
      toNew.hidden = !again;
      find("#card-ask-note").textContent = problem === "newer" ? TEXT.eraseNewer : TEXT.eraseNote;
      saveNote.textContent = journey ?? (problem ? TEXT.saveProblem[problem] : "");
      saveNote.hidden = !saveNote.textContent;
      if (!card.inert) button.focus({ preventScroll: true });
    },
    fail() {
      note.textContent = TEXT.loadError;
      button.disabled = false;
      button.textContent = TEXT.reload;
      main = () => location.reload();
    },
    hide() {
      card.classList.add("gone");
      card.inert = true;
    },
    showPause() {
      title.textContent = TEXT.paused;
      note.textContent = TEXT.pausedNote;
      button.textContent = TEXT.resume;
      main = actions.resume;
      saveNote.hidden = toNew.hidden = confirm.hidden = true;
      choices.hidden = toStation.hidden = toTeam.hidden = toMap.hidden = false;
      card.classList.remove("asking");
      show(button);
    },
    /** Hiện lại thẻ sau khi đóng Cài đặt, Đội hình hoặc bản đồ. */
    back(from: "settings" | "team" | "map" = "settings") { show({ settings: toSettings, team: toTeam, map: toMap }[from]); },
  };
}
