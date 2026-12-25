import { ACTIONS, LOCK_RETRY, LOOK, PAD_BUTTONS, TOUCH, type Action, type CombatAction } from "../data/controls";
import { TEXT } from "../data/strings";
import type { CombatInput } from "../combat/Combat";
import { settings } from "../settings/settings";
import { Held } from "./held";

export interface GameInput extends CombatInput {
  takePress(action: Action): boolean;
  readonly touch: boolean;
  /** Chuột đang bị khóa vào game. */
  readonly locked: boolean;
  /** Đọc bàn phím, cần ảo, tay cầm thành x, y. Gọi một lần đầu mỗi bước luật. */
  update(dt: number): void;
  /** Góc nhìn đã xoay từ lần gọi trước, radian. */
  takeLook(): { x: number; y: number };
  /** Bật khi vào chơi, tắt khi tạm dừng. */
  setActive(value: boolean): void;
  setJumpLabel(label: string): void;
  /** Bấm một hành động từ nút trên màn hình, và nhả ra. */
  press(action: Action): void;
  release(action: Action): void;
  /** Ngón tay đang giữ một nút kéo đi chừng này điểm ảnh: xoay góc nhìn như vuốt trên màn hình. */
  drag(x: number, y: number): void;
}

const GEAR = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="12" cy="12" r="5.2" stroke-width="3.2"/>${
  Array.from({ length: 8 }, (_, i) => `<path d="M12 1.6v3.6" stroke-width="3.6" transform="rotate(${i * 45} 12 12)"/>`).join("")}</g></svg>`;

const PEOPLE = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="currentColor"><circle cx="12" cy="8" r="3.6"/><circle cx="4.800" cy="9.500" r="2.500"/><circle cx="19.200" cy="9.500" r="2.500"/><path d="M5.500 20c0-4.500 2.800-7 6.500-7s6.500 2.500 6.500 7zM.8 18.500c0-3.600 1.700-5.500 4.400-5.500.6 0 1.100.1 1.600.3-1.600 1.300-2.600 3-2.900 5.200zM23.200 18.500c0-3.600-1.700-5.500-4.400-5.500-.6 0-1.100.1-1.600.3 1.600 1.300 2.600 3 2.900 5.200z"/></svg>`;

const FOLDED = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"><path d="M2.500 6.500 9 4l6 2.500L21.500 4v13.500L15 20l-6-2.500L2.500 20zM9 4v13.500M15 6.500V20"/></svg>`;

/** Bàn phím, chuột khóa con trỏ, cảm ứng và tay cầm gộp thành một. */
export function createInput(canvas: HTMLCanvasElement, layer: HTMLElement, onPause: () => void): GameInput {
  const down = new Held();
  const look = { x: 0, y: 0 };
  const stick = { x: 0, y: 0 };
  /** Lần bấm chưa được luật chơi đọc tới. */
  const presses = new Set<Action>();
  const padDown = new Set<Action>();
  let active = false;
  let wasLocked = false;
  /** Lúc khóa được chuột, và lúc chuột nhích lần cuối (mili giây, cùng đồng hồ với event.timeStamp). */
  let lockedAt = 0, movedAt = 0, retry = 0;
  const state = { x: 0, y: 0, touch: matchMedia("(pointer: coarse)").matches };

  let keys = new Map<string, Action>();
  settings.watch(({ controls }) => {
    keys = new Map(ACTIONS.flatMap(action => controls.keys[action].filter(code => code !== null).map(code => [code, action] as const)));
    layer.style.setProperty("--touch-size", String(controls.buttonSize));
    layer.style.setProperty("--touch-opacity", String(controls.buttonOpacity));
  });
  /** Quãng đường chuột hoặc ngón tay (đã đổi ra radian) → góc nhìn. Không nhân với thời gian khung hình. */
  const turn = (x: number, y: number) => {
    look.x += x;
    look.y += settings.value.controls.invertY ? -y : y;
  };

  /** source: phím hay nút nào đang giữ. Nút trên màn hình dùng luôn tên hành động. */
  const press = (name: Action, source: string = name) => {
    if (active && down.press(source, name)) presses.add(name);
  };
  const releaseAll = () => {
    down.clear();
    stick.x = stick.y = 0;
    presses.clear();
  };

  addEventListener("keydown", event => {
    const name = keys.get(event.code);
    if (!name || !active || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (!event.repeat) press(name, event.code);
  });
  addEventListener("keyup", event => {
    down.release(event.code);
  });
  addEventListener("blur", () => { if (active) onPause(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && active) onPause(); });

  // --- Chuột ---
  const isLocked = () => document.pointerLockElement === canvas;
  // Trình duyệt từ chối khóa chuột trong khoảng một giây sau khi vừa bấm Esc, nên thử lại vài lần.
  // Vẫn không được thì người chơi bấm vào màn hình, hoặc giữ chuột kéo để xoay.
  const lock = (tries: number = LOCK_RETRY.times) => {
    clearTimeout(retry);
    if (!active || isLocked()) return;
    try {
      const result = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      result?.catch?.(() => {});
    } catch { /* như trên */ }
    if (tries > 1) retry = window.setTimeout(() => lock(tries - 1), LOCK_RETRY.every);
  };
  document.addEventListener("pointerlockchange", () => {
    const locked = isLocked();
    if (locked) {
      clearTimeout(retry);
      lockedAt = performance.now();
      // Khóa được đúng lúc menu vừa mở lại: trả chuột ngay.
      if (!active) document.exitPointerLock();
    } else if (wasLocked && active) onPause();
    wasLocked = locked;
  });
  document.addEventListener("mousemove", event => {
    if (!active || !isLocked()) return;
    const gap = Math.min(50, Math.max(1, event.timeStamp - movedAt)), far = Math.max(Math.abs(event.movementX), Math.abs(event.movementY));
    movedAt = event.timeStamp;
    if (event.timeStamp - lockedAt < LOOK.settle || (far > LOOK.spike && far / gap > LOOK.spikeRate)) return;
    const { mouseX, mouseY } = settings.value.controls;
    turn(event.movementX * LOOK.mouse * mouseX, event.movementY * LOOK.mouse * mouseY);
  });
  // Nút chuột chỉ là phím khi chuột đang khóa: cú bấm để khóa chuột không tính là đánh.
  // Dùng mousedown vì pointerdown không báo nút thứ hai khi nút thứ nhất còn giữ.
  document.addEventListener("mousedown", event => {
    if (!active || !isLocked()) return;
    event.preventDefault();
    const code = `Mouse${event.button}`, name = keys.get(code);
    if (name) press(name, code);
  });
  document.addEventListener("mouseup", event => {
    down.release(`Mouse${event.button}`);
  });
  canvas.addEventListener("wheel", event => {
    if (!active) return;
    event.preventDefault();
    // Mỗi trình duyệt báo cuộn theo đơn vị khác nhau: điểm ảnh, dòng hoặc trang.
    const notches = Math.max(-3, Math.min(3, event.deltaY / [100, 3, 1][event.deltaMode]));
    const { distance, wheel } = settings.value.controls;
    settings.set("controls", { distance: distance + notches * LOOK.wheel * wheel });
  }, { passive: false });

  // --- Cảm ứng và kéo chuột ---
  const ring = document.createElement("div");
  ring.className = "stick";
  const knob = document.createElement("div");
  knob.className = "stick-knob";
  ring.append(knob);
  const jumpButton = document.createElement("button");
  jumpButton.type = "button";
  jumpButton.className = "touch-jump";
  jumpButton.textContent = TEXT.touchJump;
  const pauseButton = document.createElement("button");
  pauseButton.type = "button";
  pauseButton.className = "gear";
  pauseButton.setAttribute("aria-label", TEXT.openMenu);
  pauseButton.innerHTML = GEAR;
  const teamButton = document.createElement("button");
  teamButton.type = "button";
  teamButton.className = "gear team-open";
  teamButton.setAttribute("aria-label", TEXT.openTeam);
  teamButton.innerHTML = PEOPLE;
  const mapButton = document.createElement("button");
  mapButton.type = "button";
  mapButton.className = "gear map-open";
  mapButton.setAttribute("aria-label", TEXT.openMap);
  mapButton.innerHTML = FOLDED;
  layer.append(ring, jumpButton, mapButton, teamButton, pauseButton);
  const showTouch = () => {
    layer.classList.toggle("playing", active);
    layer.classList.toggle("touch-on", state.touch && active);
  };

  const fingers = new Map<number, { left: boolean; x: number; y: number; startX: number; startY: number }>();
  canvas.addEventListener("pointerdown", event => {
    if (!active) return;
    canvas.focus({ preventScroll: true });
    const isTouch = event.pointerType === "touch";
    if (!isTouch) lock();
    if (isTouch && !state.touch) { state.touch = true; showTouch(); }
    if (isTouch) canvas.setPointerCapture(event.pointerId);
    const left = isTouch && event.clientX < innerWidth / 2 && ![...fingers.values()].some(finger => finger.left);
    fingers.set(event.pointerId, { left, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
    if (left) {
      ring.style.left = `${event.clientX}px`;
      ring.style.top = `${event.clientY}px`;
      ring.classList.add("on");
    }
  });
  canvas.addEventListener("pointermove", event => {
    const finger = fingers.get(event.pointerId);
    if (!finger || isLocked()) return;
    if (finger.left) {
      const dx = event.clientX - finger.startX, dy = event.clientY - finger.startY;
      const radius = TOUCH.stickRadius * settings.value.controls.buttonSize, far = Math.max(1, Math.hypot(dx, dy) / radius);
      stick.x = dx / far / radius;
      stick.y = -dy / far / radius;
      knob.style.transform = `translate(${dx / far}px, ${dy / far}px)`;
    } else {
      const { mouseX, mouseY, touchSpeed } = settings.value.controls, touch = event.pointerType === "touch";
      turn((event.clientX - finger.x) * (touch ? LOOK.touch * touchSpeed : LOOK.drag * mouseX), (event.clientY - finger.y) * (touch ? LOOK.touch * touchSpeed : LOOK.drag * mouseY));
    }
    finger.x = event.clientX;
    finger.y = event.clientY;
  });
  const lift = (event: PointerEvent) => {
    if (fingers.get(event.pointerId)?.left) {
      stick.x = stick.y = 0;
      ring.classList.remove("on");
      knob.style.transform = "";
    }
    fingers.delete(event.pointerId);
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  jumpButton.addEventListener("pointerdown", event => {
    event.preventDefault();
    jumpButton.setPointerCapture(event.pointerId);
    press("jump");
  });
  for (const end of ["pointerup", "pointercancel"] as const) jumpButton.addEventListener(end, () => down.release("jump"));
  pauseButton.addEventListener("click", () => { if (active) onPause(); });
  teamButton.addEventListener("click", () => { press("team"); down.release("team"); });
  mapButton.addEventListener("click", () => { press("map"); down.release("map"); });
  canvas.addEventListener("contextmenu", event => event.preventDefault());

  const axis = (value: number | undefined) => (Math.abs(value ?? 0) > LOOK.padDeadZone ? value ?? 0 : 0);

  return {
    get x() { return state.x; },
    get y() { return state.y; },
    get touch() { return state.touch; },
    get locked() { return isLocked(); },
    get jumpHeld() { return down.has("jump") || padDown.has("jump"); },
    takeJumpPress() { return presses.delete("jump"); },
    held(action: CombatAction) { return down.has(action) || padDown.has(action); },
    takePress(action: Action) { return presses.delete(action); },
    press: action => press(action),
    release(action) { down.release(action); },
    drag(x, y) { const speed = LOOK.touch * settings.value.controls.touchSpeed; if (active) turn(x * speed, y * speed); },
    update(dt) {
      const pad = navigator.getGamepads?.().find(Boolean);
      for (const [action, button] of Object.entries(PAD_BUTTONS) as [Action, number][]) {
        const pressed = Boolean(pad?.buttons[button]?.pressed);
        if (pressed && !padDown.has(action)) presses.add(action);
        if (pressed) padDown.add(action); else padDown.delete(action);
      }
      turn(axis(pad?.axes[2]) * LOOK.padX * dt, axis(pad?.axes[3]) * LOOK.padY * dt);
      const x = (down.has("right") ? 1 : 0) - (down.has("left") ? 1 : 0) + stick.x + axis(pad?.axes[0]);
      const y = (down.has("up") ? 1 : 0) - (down.has("down") ? 1 : 0) + stick.y - axis(pad?.axes[1]);
      // Đi chéo không được nhanh hơn đi thẳng.
      const far = Math.max(1, Math.hypot(x, y));
      state.x = x / far;
      state.y = y / far;
    },
    takeLook() {
      const taken = { x: look.x, y: look.y };
      look.x = look.y = 0;
      return taken;
    },
    setActive(value) {
      active = value;
      clearTimeout(retry);
      releaseAll();
      look.x = look.y = 0;
      fingers.clear();
      ring.classList.remove("on");
      knob.style.transform = "";
      showTouch();
      if (value) {
        canvas.focus({ preventScroll: true });
        if (!state.touch) lock();
      } else if (isLocked()) {
        document.exitPointerLock();
      }
    },
    setJumpLabel(label) { if (jumpButton.textContent !== label) jumpButton.textContent = label; },
  };
}
