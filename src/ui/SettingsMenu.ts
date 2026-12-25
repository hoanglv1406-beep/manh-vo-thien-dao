import { ACTIONS } from "../data/controls";
import { SETTINGS_TEXT as T, TEXT } from "../data/strings";
import { assignKey, keyName, type KeySlot } from "../settings/keys";
import { PRESETS, presetOf, RANGES, settings, type Group, type Preset, type Range, type SettingsData, type ShadowLevel } from "../settings/settings";

type Names<G extends Group, V> = { [K in keyof SettingsData[G]]: SettingsData[G][K] extends V ? K : never }[keyof SettingsData[G]] & string;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

/** Bảng Cài đặt ba tab. Mọi thay đổi đi thẳng vào settings; bảng tự vẽ lại theo settings.watch. */
export function createSettingsMenu(layer: HTMLElement, onClose: () => void) {
  const panel = make("section", "card settings gone");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "settings-title");
  panel.inert = true;
  const title = make("h1", "", T.title), tabs = make("div", "tabs"), foot = make("div", "settings-foot");
  title.id = "settings-title";
  tabs.setAttribute("role", "tablist");
  const reset = make("button", "quiet", T.reset), done = make("button", "play", T.done);
  reset.type = done.type = "button";
  foot.append(reset, done);

  let current: Group = "controls", count = 0;
  let waiting: KeySlot | null = null;
  let justTook = false;
  const pages = {} as Record<Group, HTMLElement>, heads = {} as Record<Group, HTMLButtonElement>;
  const syncs: ((value: SettingsData) => void)[] = [];

  // --- Các kiểu dòng ---
  const section = (page: HTMLElement, text: string) => page.append(make("h2", "", text));
  function row(page: HTMLElement, name: HTMLElement, note = "") {
    const line = make("div", "row");
    if (note) name.append(make("small", "", note));
    line.append(name);
    page.append(line);
    return line;
  }
  /** Dòng có một ô nhập: bấm vào tên là tới ô đó. */
  function field(page: HTMLElement, label: string, input: HTMLInputElement, note = "") {
    const name = make("label", "row-name", label);
    name.htmlFor = input.id = `setting-${count += 1}`;
    return row(page, name, note);
  }

  function slider<G extends Group>(page: HTMLElement, group: G, key: Names<G, number>, label: string, { unit = "", percent = false, note = "" } = {}) {
    const range = (RANGES[group] as Record<string, Range>)[key], scale = percent ? 100 : 1, digits = percent || range.step >= 1 ? 0 : 1;
    const bar = make("input", "slider"), box = make("input", "number"), line = field(page, label, bar, note);
    bar.type = "range";
    box.type = "number";
    box.id = `${bar.id}-number`;
    box.setAttribute("aria-label", label);
    for (const input of [bar, box]) {
      input.min = String(Math.round(range.min * scale * 100) / 100);
      input.max = String(Math.round(range.max * scale * 100) / 100);
      input.step = String(Math.round(range.step * scale * 100) / 100);
    }
    const holder = make("span", "number-box");
    holder.append(box, make("span", "unit", percent ? "%" : unit));
    line.append(bar, holder);
    const read = () => settings.value[group][key] as number;
    const write = (value: number) => settings.set(group, { [key]: value / scale } as unknown as Partial<SettingsData[G]>);
    // Tối đa hai số lẻ, bỏ số 0 thừa nhưng giữ đủ digits.
    const text = (value: number) => { const short = String(Math.round(value * scale * 100) / 100); return short.includes(".") ? short : Number(short).toFixed(digits); };
    bar.addEventListener("input", () => write(bar.valueAsNumber));
    box.addEventListener("input", () => {
      const value = box.valueAsNumber;
      // Đang gõ dở (ví dụ "0" trong "0.5") thì chưa áp dụng.
      if (Number.isFinite(value) && value >= Number(box.min) && value <= Number(box.max)) write(value);
    });
    box.addEventListener("change", () => {
      if (Number.isFinite(box.valueAsNumber)) write(box.valueAsNumber);
      box.value = text(read());
    });
    syncs.push(() => {
      bar.value = String(read() * scale);
      bar.style.setProperty("--fill", `${((read() - range.min) / (range.max - range.min)) * 100}%`);
      if (document.activeElement !== box) box.value = text(read());
    });
  }

  function toggle<G extends Group>(page: HTMLElement, group: G, key: Names<G, boolean>, label: string) {
    const box = make("input", "switch"), line = field(page, label, box);
    box.type = "checkbox";
    box.setAttribute("role", "switch");
    box.addEventListener("change", () => settings.set(group, { [key]: box.checked } as unknown as Partial<SettingsData[G]>));
    line.append(box);
    syncs.push(() => { box.checked = settings.value[group][key] as boolean; });
  }

  function choice<V extends string>(page: HTMLElement, label: string, options: Record<V, string>, read: () => V | null, write: (value: V) => void) {
    const line = row(page, make("span", "row-name", label)), holder = make("div", "choice");
    holder.setAttribute("role", "group");
    holder.setAttribute("aria-label", label);
    line.append(holder);
    for (const value of Object.keys(options) as V[]) {
      const button = make("button", "", options[value]);
      button.type = "button";
      button.addEventListener("click", () => write(value));
      holder.append(button);
      syncs.push(() => button.setAttribute("aria-pressed", String(read() === value)));
    }
    return line;
  }

  // --- Phím ---
  const alarm = make("div", "key-alarm"), slots: { at: KeySlot; button: HTMLButtonElement }[] = [];
  alarm.setAttribute("role", "status");
  const say = (text: string, ...buttons: HTMLElement[]) => { alarm.replaceChildren(...(text ? [make("p", "", text)] : []), ...buttons); };
  const listen = (at: KeySlot | null) => {
    waiting = at;
    say(at ? T.waiting : "");
    paintKeys();
  };
  function paintKeys() {
    const { keys } = settings.value.controls;
    for (const { at, button } of slots) {
      const on = waiting?.action === at.action && waiting.slot === at.slot;
      button.textContent = on ? T.pressKey : keyName(keys[at.action][at.slot]);
      button.classList.toggle("waiting", on);
      button.classList.toggle("vacant", !on && keys[at.action][at.slot] === null);
      if (at.slot === 1) button.nextElementSibling!.toggleAttribute("hidden", keys[at.action][1] === null);
    }
  }
  function take(code: string) {
    const at = waiting!, answer = assignKey(settings.value.controls.keys, at, code);
    if (answer.result === "forbidden") { say(T.forbidden); return; }
    if (answer.result === "ok") {
      listen(null);
      settings.set("controls", { keys: answer.keys });
      return;
    }
    const owner = T.actions[answer.by.action], back = slots.find(({ at: other }) => other.action === at.action && other.slot === at.slot)!.button;
    listen(null);
    const button = (text: string, act: () => void) => {
      const made = make("button", "quiet", text);
      made.type = "button";
      made.addEventListener("click", () => { say(""); act(); back.focus(); });
      return made;
    };
    const keep = button(T.keep, () => {});
    if (!answer.canSwap) { say(`${T.taken(keyName(code), owner)} ${T.onlyKey}`, keep); return; }
    const swap = button(settings.value.controls.keys[at.action][at.slot] === null ? T.steal : T.swap, () => {
      const swapped = assignKey(settings.value.controls.keys, at, code, true);
      if (swapped.result === "ok") settings.set("controls", { keys: swapped.keys });
    });
    say(T.taken(keyName(code), owner), swap, keep);
    swap.focus();
  }
  function keyRows(page: HTMLElement) {
    const head = make("div", "key-row key-head");
    head.append(make("span"), make("span", "", T.mainKey), make("span", "", T.spareKey));
    page.append(head);
    for (const action of ACTIONS) {
      const line = make("div", "key-row");
      line.append(make("span", "row-name", T.actions[action]));
      for (const slot of [0, 1] as const) {
        const cell = make("span", "key-cell"), button = make("button", "key");
        button.type = "button";
        button.setAttribute("aria-label", `${T.actions[action]}, ${slot ? T.spareKey : T.mainKey}`);
        button.addEventListener("click", () => { if (justTook) justTook = false; else listen({ action, slot }); });
        button.addEventListener("contextmenu", event => event.preventDefault());
        // Đang chờ phím mà bấm chuột ngay trên ô thì lấy nút chuột đó. Bỏ cú click sinh ra ngay sau, nếu không ô lại chờ tiếp.
        button.addEventListener("mousedown", event => {
          justTook = false;
          if (waiting?.action !== action || waiting.slot !== slot) return;
          event.preventDefault();
          event.stopPropagation();
          justTook = event.button === 0;
          take(`Mouse${event.button}`);
        });
        slots.push({ at: { action, slot }, button });
        cell.append(button);
        if (slot === 1) {
          const clear = make("button", "key-clear", "×");
          clear.type = "button";
          clear.setAttribute("aria-label", `${T.clearKey}: ${T.actions[action]}`);
          clear.addEventListener("click", () => {
            const { keys } = settings.value.controls;
            listen(null);
            settings.set("controls", { keys: { ...keys, [action]: [keys[action][0], null] } });
            button.focus();
          });
          cell.append(clear);
        }
        line.append(cell);
      }
      page.append(line);
    }
    page.append(alarm);
    syncs.push(paintKeys);
  }
  addEventListener("keydown", event => {
    if (!waiting) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code === "Escape") listen(null); else take(event.code);
  }, { capture: true });
  // Bấm chuột ra chỗ khác trong lúc đang chờ phím thì thôi chờ.
  panel.addEventListener("pointerdown", event => { if (waiting && !(event.target as Element).closest(".key")) listen(null); });

  // --- Ba tab ---
  for (const group of ["controls", "graphics", "audio"] as const) {
    const head = heads[group] = make("button", "tab", T.tabs[group]), page = pages[group] = make("div", "page");
    head.type = "button";
    head.id = `tab-${group}`;
    head.setAttribute("role", "tab");
    head.setAttribute("aria-controls", page.id = `page-${group}`);
    page.setAttribute("role", "tabpanel");
    page.setAttribute("aria-labelledby", head.id);
    head.addEventListener("click", () => open(group));
    tabs.append(head);
  }
  tabs.addEventListener("keydown", event => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0, names = Object.keys(heads) as Group[];
    if (!step) return;
    open(names[(names.indexOf(current) + step + names.length) % names.length]);
    heads[current].focus();
  });

  const { controls, graphics, audio } = pages;
  section(controls, T.mouse);
  slider(controls, "controls", "mouseX", T.mouseX);
  slider(controls, "controls", "mouseY", T.mouseY);
  toggle(controls, "controls", "invertY", T.invertY);
  slider(controls, "controls", "smoothing", T.smoothing, { percent: true, note: T.smoothingNote });
  slider(controls, "controls", "distance", T.distance, { unit: "m" });
  slider(controls, "controls", "wheel", T.wheel, { note: T.wheelNote });
  section(controls, T.keys);
  keyRows(controls);
  section(controls, T.phone);
  slider(controls, "controls", "touchSpeed", T.touchSpeed);
  slider(controls, "controls", "buttonSize", T.buttonSize, { percent: true });
  slider(controls, "controls", "buttonOpacity", T.buttonOpacity, { percent: true, note: T.buttonOpacityNote });
  const sample = make("div", "touch-sample");
  sample.append(make("span", "row-name", T.buttonSample), make("span", "touch-jump", TEXT.touchJump));
  controls.append(sample);

  const preset = choice<Preset>(graphics, T.quality, T.presets, () => presetOf(settings.value.graphics), name => settings.set("graphics", PRESETS[name]));
  const custom = make("small", "", T.custom);
  preset.querySelector(".row-name")!.append(custom);
  syncs.push(value => { custom.hidden = presetOf(value.graphics) !== null; });
  choice<ShadowLevel>(graphics, T.shadows, T.shadowLevels, () => settings.value.graphics.shadows, shadows => settings.set("graphics", { shadows }));
  slider(graphics, "graphics", "grass", T.grass, { percent: true });
  slider(graphics, "graphics", "view", T.view, { percent: true });
  slider(graphics, "graphics", "resolution", T.resolution, { percent: true, note: T.resolutionNote });
  slider(graphics, "graphics", "outline", T.outline, { percent: true });
  section(graphics, T.camera);
  slider(graphics, "graphics", "fov", T.fov, { unit: "°" });
  toggle(graphics, "graphics", "shake", T.shake);
  toggle(graphics, "graphics", "showFps", T.showFps);

  audio.append(make("p", "page-note", T.silent));
  slider(audio, "audio", "master", T.master, { percent: true });
  slider(audio, "audio", "music", T.music, { percent: true });
  slider(audio, "audio", "effects", T.effects, { percent: true });
  toggle(audio, "audio", "muted", T.muted);

  panel.append(title, tabs, ...Object.values(pages), foot);
  layer.append(panel);

  function open(group: Group) {
    current = group;
    listen(null);
    for (const name of Object.keys(pages) as Group[]) {
      pages[name].hidden = name !== group;
      heads[name].setAttribute("aria-selected", String(name === group));
      heads[name].tabIndex = name === group ? 0 : -1;
    }
  }
  const sync = (value: SettingsData) => { for (const each of syncs) each(value); };
  function close() {
    // Ô số đang gõ dở được chốt lại trước khi đóng.
    (document.activeElement as HTMLElement | null)?.blur();
    listen(null);
    panel.classList.add("gone");
    panel.inert = true;
    onClose();
  }
  reset.addEventListener("click", () => { listen(null); settings.reset(current); });
  done.addEventListener("click", close);
  open(current);
  settings.watch(sync);

  return {
    get isOpen() { return !panel.inert; },
    show() {
      panel.classList.remove("gone");
      panel.inert = false;
      heads[current].focus({ preventScroll: true });
    },
    close,
  };
}
