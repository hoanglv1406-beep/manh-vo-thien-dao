import * as THREE from "three";

export interface MarkerSpot {
  x: number; y: number;
  /** null: đích đang ở trong khung nhìn. Còn lại là góc mũi tên, 0 chỉ sang phải, dương là quay xuống. */
  angle: number | null;
}
/** Chừa lề để ghim không đè lên các góc giao diện, điểm ảnh. */
export interface MarkerRoom { width: number; height: number; left: number; right: number; top: number; bottom: number }

const spot = new THREE.Vector3();

/** Đặt dấu chỉ hướng: đúng chỗ khi thấy đích, dồn ra mép về phía phải quay khi đích ở ngoài màn hình hay sau lưng. */
export function markerSpot(camera: THREE.PerspectiveCamera, at: THREE.Vector3, { width, height, top, bottom, ...room }: MarkerRoom): MarkerSpot {
  spot.copy(at).applyMatrix4(camera.matrixWorldInverse);
  const ahead = -spot.z, tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), cx = width / 2, cy = height / 2;
  const left = room.left, right = width - room.right, floor = height - bottom;
  if (ahead > 0.1) {
    const x = cx + (spot.x / (ahead * tall * camera.aspect)) * cx, y = cy - (spot.y / (ahead * tall)) * cy;
    if (x >= left && x <= right && y >= top && y <= floor) return { x, y, angle: null };
  }
  // Ở sau lưng thì chỉ còn trái hay phải là có nghĩa: hướng xuống dưới một chút để không lẫn với đích ở trên cao phía trước.
  let dx = spot.x, dy = -spot.y;
  if (ahead <= 0.1) dy = Math.max(0.35 * Math.abs(dx), 0.2);
  if (Math.hypot(dx, dy) < 1e-3) dy = 1;
  const reach = Math.min(dx > 0 ? (right - cx) / dx : dx < 0 ? (left - cx) / dx : Infinity, dy > 0 ? (floor - cy) / dy : dy < 0 ? (top - cy) / dy : Infinity);
  return { x: cx + dx * reach, y: cy + dy * reach, angle: Math.atan2(dy, dx) };
}

/** Một ô giao diện, điểm ảnh tính từ góc trên bên trái. */
export interface MarkerBlock { left: number; top: number; right: number; bottom: number }

/** Số mét nằm dưới mũi tên, nên phía trên một ô phải chừa thêm chừng này. */
const LABEL = 18;

/** Mũi tên dồn ra mép mà rơi vào ô giao diện thì trượt vào phía trong, hoặc lên xuống về phía giữa màn hình, lấy đường ngắn hơn. Ghim đúng chỗ đích thì để yên. */
export function clearOf(spot: MarkerSpot, blocks: readonly MarkerBlock[], width: number, height: number, gap = 26): MarkerSpot {
  if (spot.angle === null) return spot;
  for (const { left, top, right, bottom } of blocks) {
    if (spot.x < left - gap || spot.x > right + gap || spot.y < top - gap - LABEL || spot.y > bottom + gap) continue;
    const inward = left + right < width ? right + gap : left - gap, along = top + bottom > height * 1.2 ? top - gap - LABEL : bottom + gap;
    if (Math.abs(inward - spot.x) <= Math.abs(along - spot.y)) spot.x = inward; else spot.y = along;
  }
  return spot;
}
