import { KEYS, LOOK, TOUCH, type Action } from "../data/controls";
import { TEXT } from "../data/strings";
import type { PlayerInput } from "../player/PlayerController";

export interface GameInput extends PlayerInput {
  readonly touch: boolean;
  /** Đọc bàn phím, cần ảo, tay cầm thành x, y. Gọi một lần đầu mỗi bước luật. */
  update(dt: number): void;
  /** Góc nhìn đã xoay từ lần gọi trước, radian. */
  takeLook(): { x: number; y: number };
  /** Bật khi vào chơi, tắt khi tạm dừng. */
  setActive(value: boolean): void;
  setJumpLabel(label: string): void;
}

/** Bàn phím, chuột khóa con trỏ, cảm ứng và tay cầm gộp thành một. */
export function createInput(canvas: HTMLCanvasElement, layer: HTMLElement, onPause: () => void): GameInput {
  const down = new Set<Action>();
  const look = { x: 0, y: 0 };
  const stick = { x: 0, y: 0 };
  let jumpPresses = 0;
  let padJump = false;
  let active = false;
  let wasLocked = false;
  const state = { x: 0, y: 0, touch: matchMedia("(pointer: coarse)").matches };

  const press = (name: Action) => {
    if (!active) return;
    if (name === "jump" && !down.has("jump")) jumpPresses += 1;
    down.add(name);
  };
  const releaseAll = () => {
    down.clear();
    stick.x = stick.y = 0;
    jumpPresses = 0;
  };

  addEventListener("keydown", event => {
    if (event.code === "Escape" && active) { onPause(); return; }
    const name = KEYS[event.code];
    if (!name || !active || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (!event.repeat) press(name);
  });
  addEventListener("keyup", event => {
    const name = KEYS[event.code];
    if (name) down.delete(name);
  });
  addEventListener("blur", () => { if (active) onPause(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && active) onPause(); });

  // --- Chuột ---
  const lock = () => {
    // Trình duyệt từ chối khóa con trỏ ngay sau khi vừa bấm Esc. Khi đó vẫn xoay được bằng cách kéo chuột.
    try {
      const result = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      result?.catch?.(() => {});
    } catch { /* như trên */ }
  };
  document.addEventListener("pointerlockchange", () => {
    const locked = document.pointerLockElement === canvas;
    if (wasLocked && !locked && active) onPause();
    wasLocked = locked;
  });
  document.addEventListener("mousemove", event => {
    if (!active || document.pointerLockElement !== canvas) return;
    if (Math.abs(event.movementX) > LOOK.spike || Math.abs(event.movementY) > LOOK.spike) return;
    look.x += event.movementX * LOOK.mouse;
    look.y += event.movementY * LOOK.mouse;
  });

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
  pauseButton.className = "touch-pause";
  pauseButton.setAttribute("aria-label", TEXT.touchPause);
  layer.append(ring, jumpButton, pauseButton);
  const showTouch = () => layer.classList.toggle("touch-on", state.touch && active);

  const fingers = new Map<number, { left: boolean; x: number; y: number; startX: number; startY: number }>();
  canvas.addEventListener("pointerdown", event => {
    if (!active) return;
    canvas.focus({ preventScroll: true });
    const isTouch = event.pointerType === "touch";
    if (!isTouch && document.pointerLockElement !== canvas) lock();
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
    if (!finger || document.pointerLockElement === canvas) return;
    if (finger.left) {
      const dx = event.clientX - finger.startX, dy = event.clientY - finger.startY;
      const far = Math.max(1, Math.hypot(dx, dy) / TOUCH.stickRadius);
      stick.x = dx / far / TOUCH.stickRadius;
      stick.y = -dy / far / TOUCH.stickRadius;
      knob.style.transform = `translate(${dx / far}px, ${dy / far}px)`;
    } else {
      const speed = event.pointerType === "touch" ? LOOK.touch : LOOK.drag;
      look.x += (event.clientX - finger.x) * speed;
      look.y += (event.clientY - finger.y) * speed;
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
  for (const end of ["pointerup", "pointercancel"] as const) jumpButton.addEventListener(end, () => down.delete("jump"));
  pauseButton.addEventListener("click", () => { if (active) onPause(); });
  canvas.addEventListener("contextmenu", event => event.preventDefault());

  const axis = (value: number | undefined) => (Math.abs(value ?? 0) > LOOK.padDeadZone ? value ?? 0 : 0);

  return {
    get x() { return state.x; },
    get y() { return state.y; },
    get touch() { return state.touch; },
    get jumpHeld() { return down.has("jump") || padJump; },
    takeJumpPress() {
      const had = jumpPresses > 0;
      jumpPresses = 0;
      return had;
    },
    update(dt) {
      const pad = navigator.getGamepads?.().find(Boolean);
      const padDown = Boolean(pad?.buttons[0]?.pressed);
      if (padDown && !padJump) jumpPresses += 1;
      padJump = padDown;
      look.x += axis(pad?.axes[2]) * LOOK.padX * dt;
      look.y += axis(pad?.axes[3]) * LOOK.padY * dt;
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
      releaseAll();
      look.x = look.y = 0;
      fingers.clear();
      ring.classList.remove("on");
      knob.style.transform = "";
      showTouch();
      if (value) {
        canvas.focus({ preventScroll: true });
        if (!state.touch) lock();
      } else if (document.pointerLockElement === canvas) {
        document.exitPointerLock();
      }
    },
    setJumpLabel(label) { if (jumpButton.textContent !== label) jumpButton.textContent = label; },
  };
}
