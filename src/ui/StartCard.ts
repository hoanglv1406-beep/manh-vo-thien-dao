import { TEXT } from "../data/strings";

/** Thẻ bắt đầu, tạm dừng và báo lỗi. */
export function createStartCard(layer: HTMLElement, onPlay: () => void) {
  const card = document.createElement("section");
  card.className = "card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", "card-title");
  const rows = (list: readonly (readonly string[])[]) => list.map(([key, what]) => `<div><dt>${key}</dt><dd>${what}</dd></div>`).join("");
  card.innerHTML = `
    <p class="card-chapter">${TEXT.chapter}</p>
    <h1 id="card-title">${TEXT.title}</h1>
    <p class="card-note">${TEXT.intro}</p>
    <dl class="keys keys-desktop">${rows(TEXT.controlsDesktop)}</dl>
    <dl class="keys keys-touch">${rows(TEXT.controlsTouch)}</dl>
    <button type="button" class="play" disabled>${TEXT.loading}</button>`;
  layer.append(card);
  const title = card.querySelector("h1")!, note = card.querySelector(".card-note")!, button = card.querySelector("button")!;
  let failed = false;
  button.addEventListener("click", () => { if (failed) location.reload(); else onPlay(); });

  return {
    ready() {
      button.disabled = false;
      button.textContent = TEXT.start;
      button.focus({ preventScroll: true });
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
      card.classList.remove("gone");
      card.inert = false;
      button.focus({ preventScroll: true });
    },
  };
}
