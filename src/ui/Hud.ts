import * as THREE from "three";
import { PLAYER } from "../data/player";
import { TEXT } from "../data/strings";
import { settings } from "../settings/settings";
import type { Stamina } from "../player/Stamina";

const ARC = 100;
/** Giây. */
const HINT = { after: 2.3, until: 9 };

/** Thanh thể lực cong bên cạnh Lam, màn mờ khi rơi, số FPS và lời nhắc khóa chuột. */
export function createHud(layer: HTMLElement) {
  const holder = document.createElement("div");
  holder.className = "stamina";
  holder.setAttribute("aria-hidden", "true");
  const path = "M 14 8 A 46 46 0 0 1 14 88";
  holder.innerHTML = `<svg viewBox="0 0 48 96" width="48" height="96">
    <path class="stamina-back" d="${path}" pathLength="${ARC}"/><path class="stamina-fill" d="${path}" pathLength="${ARC}"/></svg>`;
  const fill = holder.querySelector<SVGPathElement>(".stamina-fill")!;
  const veil = document.createElement("div");
  veil.className = "veil";
  const bound = document.createElement("p");
  bound.setAttribute("role", "status");
  veil.append(bound);
  const fps = document.createElement("div"), hint = document.createElement("p");
  fps.className = "fps";
  hint.className = "lock-hint";
  hint.textContent = TEXT.lockHint;
  const saved = document.createElement("p");
  saved.className = "saved";
  saved.setAttribute("role", "status");
  layer.append(holder, veil, fps, hint, saved);
  settings.watch(({ graphics }) => { fps.hidden = !graphics.showFps; });
  // dt của khung hình bị chặn trên ở 0,1 giây, nên FPS đếm bằng đồng hồ thật.
  let frames = 0, since = performance.now(), loose = 0, savedLeft = 0;

  const point = new THREE.Vector3();
  // Vào game thể lực đang đầy nên thanh ẩn sẵn, không nháy lên lúc tải.
  let full = Infinity, veilNow = 0;
  return {
    /** Tên vùng đang chờ dựng sau màn mờ, null là tới nơi rồi. Chờ ngắn thì chữ chưa kịp hiện. */
    heading(place: string | null) {
      bound.textContent = place ? TEXT.heading(place) : "";
      veil.classList.toggle("waiting", place !== null);
    },
    /** Báo vừa lưu xong, hoặc lưu không được. */
    saved(done: boolean) {
      saved.textContent = done ? TEXT.saved : TEXT.saveFailed;
      savedLeft = done ? 1.8 : 5;
    },
    /** needsLock: đang chơi bằng chuột mà chuột chưa bị khóa. */
    update(dt: number, camera: THREE.PerspectiveCamera, feet: THREE.Vector3, stamina: Stamina, dark: number, needsLock: boolean) {
      frames += 1;
      const now = performance.now();
      if (now - since >= 500) {
        fps.textContent = `${Math.round((frames * 1000) / (now - since))} FPS`;
        frames = 0;
        since = now;
      }
      // Trình duyệt có thể mất hai giây mới cho khóa lại, nên chờ rồi mới nhắc.
      loose = needsLock ? loose + dt : 0;
      hint.classList.toggle("on", loose > HINT.after && loose < HINT.until);
      savedLeft -= dt;
      saved.classList.toggle("on", savedLeft > 0);
      full = stamina.ratio >= 1 ? full + dt : 0;
      holder.classList.toggle("on", full < 0.5);
      holder.classList.toggle("low", stamina.exhausted || stamina.ratio < PLAYER.stamina.lowRatio);
      holder.classList.toggle("empty", stamina.exhausted);
      fill.style.strokeDasharray = `${stamina.ratio * ARC} ${ARC * 2}`;
      point.set(feet.x, feet.y + 1.05, feet.z).project(camera);
      const x = (point.x * 0.5 + 0.5) * layer.clientWidth, y = (0.5 - point.y * 0.5) * layer.clientHeight;
      // Nằm lệch sang phải người, xa gần theo khoảng cách camera.
      const aside = Math.min(120, 0.62 * layer.clientHeight / Math.max(1, camera.position.distanceTo(feet)));
      holder.style.transform = `translate(${(x + aside).toFixed(1)}px, ${(y - 48).toFixed(1)}px)`;

      // Tối ngay theo độ rơi, sáng lại từ từ sau khi hồi sinh.
      veilNow = dark > veilNow ? dark : Math.max(dark, veilNow - dt * 2.2);
      veil.style.opacity = veilNow.toFixed(3);
    },
  };
}
