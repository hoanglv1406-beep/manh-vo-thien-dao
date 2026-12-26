import * as THREE from "three";
import { seeded } from "../core/random";

/** Cạnh của tranh nhiễu, điểm ảnh. */
export const NOISE_SIZE = 128;
const CELLS = 7;

/**
 * Tranh nhiễu lặp liền mép, dùng chung cho mặt nước, thác và vách đất. Tính một lần, luôn ra cùng một tranh.
 * R: mây mờ, gợn lớn. G: hạt mịn. B: đá cuội, 1 ở giữa viên, 0 ở kẽ. A: số riêng của từng viên.
 */
function noiseBytes() {
  const random = seeded(404), data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  /** Lưới số ngẫu nhiên cạnh n, nội suy mượt, lặp lại ở mép. */
  const layer = (n: number) => {
    const grid = Float32Array.from({ length: n * n }, random);
    return (u: number, v: number) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (a: number, b: number) => grid[(b % n) * n + (a % n)];
      return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
    };
  };
  const soft = [layer(4), layer(8), layer(16)], fine = [layer(16), layer(32), layer(64)];
  const pebbles = Array.from({ length: CELLS * CELLS }, (_, i) => ({ x: ((i % CELLS) + 0.2 + random() * 0.6) / CELLS, y: (Math.floor(i / CELLS) + 0.2 + random() * 0.6) / CELLS, id: random(), wide: 0.7 + random() * 0.6 }));
  for (let row = 0; row < NOISE_SIZE; row += 1) for (let column = 0; column < NOISE_SIZE; column += 1) {
    const u = column / NOISE_SIZE, v = row / NOISE_SIZE, at = (row * NOISE_SIZE + column) * 4;
    let near = 9, id = 0;
    const cellX = Math.floor(u * CELLS), cellY = Math.floor(v * CELLS);
    // Viên gần nhất chỉ có thể ở ô này hoặc tám ô quanh nó
    for (let k = 0; k < 9; k += 1) {
      const pebble = pebbles[((cellY + CELLS + Math.floor(k / 3) - 1) % CELLS) * CELLS + ((cellX + CELLS + (k % 3) - 1) % CELLS)];
      let dx = Math.abs(u - pebble.x), dy = Math.abs(v - pebble.y);
      if (dx > 0.5) dx = 1 - dx;
      if (dy > 0.5) dy = 1 - dy;
      const away = Math.sqrt(dx * dx * pebble.wide + dy * dy * 1.7) * CELLS;
      if (away < near) { near = away; id = pebble.id; }
    }
    data[at] = 255 * (soft[0](u, v) * 0.55 + soft[1](u, v) * 0.3 + soft[2](u, v) * 0.15);
    data[at + 1] = 255 * (fine[0](u, v) * 0.45 + fine[1](u, v) * 0.33 + fine[2](u, v) * 0.22);
    data[at + 2] = 255 * Math.max(0, 1 - near);
    data[at + 3] = 255 * id;
  }
  return data;
}

let picture: THREE.DataTexture | null = null;
/** Dùng chung cho mọi vùng nên không bao giờ bị bỏ khi gỡ vùng. */
export function noiseTexture() {
  if (picture) return picture;
  picture = new THREE.DataTexture(noiseBytes(), NOISE_SIZE, NOISE_SIZE);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.userData.shared = true;
  picture.needsUpdate = true;
  return picture;
}
