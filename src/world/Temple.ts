import * as THREE from "three";
import { symbolGeometry } from "../adventure/props";
import { seeded } from "../core/random";
import { GATE, SEALS, TEMPLE, TEMPLE_ISLE } from "../data/quest";
import { COLORS } from "../data/world";
import type { Batch } from "./Batch";

const THIN = { camera: false } as const;
const PAVING = ["#cbbca4", "#bdae97", "#d6c8b1", "#b3a58f"], GROUT = "#8f8374", PILLAR = "#a93a2b", PILLAR_DARK = "#7c2a21", MOSS = "#8aa65a", BRONZE = "#4f9484", TILE = "#54708a", TILE_DARK = "#435b72";
const { x: cx, z: cz, radius: R, lift } = TEMPLE.court, Y = TEMPLE_ISLE.y;

/** Đảo đền: sân tròn lát đá, tường thấp, cột đổ, điện thờ hỏng phía bắc. Đặt trong một batch riêng để cả đền là một mesh. */
export function addTemple(batch: Batch) {
  const random = seeded(77), pick = (list: readonly string[]) => list[Math.floor(random() * list.length)];

  batch.at(cx, Y, cz, 0, () => {
    // Nền sân: vòng ngoài dày để đi bộ bước lên được, mặt lát là các mảnh hình quạt
    batch.put(new THREE.CylinderGeometry(R + 0.15, R + 0.4, 0.5 + lift, 44).translate(0, lift / 2 - 0.25, 0), GROUT, {});
    const rows = 6, wide = R / rows;
    for (let row = 0; row < rows; row += 1) {
      const count = 5 + row * 5, slice = (Math.PI * 2) / count, inner = row * wide + (row ? 0.05 : 0);
      for (let i = 0; i < count; i += 1) {
        if (random() < 0.05) continue;
        const gap = 0.05 / Math.max(1, inner + wide / 2);
        batch.put(new THREE.RingGeometry(inner, (row + 1) * wide - 0.05, row < 2 ? 3 : 2, 1, i * slice + row * 0.4 + gap, slice - gap * 2).rotateX(-Math.PI / 2).translate(0, lift + 0.008, 0), random() < 0.07 ? MOSS : pick(PAVING), false, false);
      }
    }
    // Tường thấp chừa lối vào phía nam, vài đoạn đã sụt
    const { radius, height, thick, gap } = TEMPLE.wall, parts = 26, long = (Math.PI * 2 * radius) / parts;
    for (let i = 0; i < parts; i += 1) {
      const angle = ((i + 0.5) / parts) * Math.PI * 2, off = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
      if (off < gap) continue;
      batch.at(Math.sin(angle) * radius, 0, Math.cos(angle) * radius, angle, () => {
        const tall = i % 7 === 3 ? height * 0.6 : height;
        batch.box(long + 0.12, tall, thick, 0, tall / 2 - 0.05, 0, COLORS.rock[2], { solid: THIN });
        if (tall === height) batch.box(long + 0.16, 0.13, thick + 0.18, 0, tall, 0, COLORS.rock[1]);
      });
    }
    // Cột quanh sân, gãy cao thấp khác nhau
    for (let i = 0; i < 10; i += 1) {
      const angle = ((i + 0.5) / 10) * Math.PI * 2, tall = [4.4, 2.1, 4.4, 1.3, 3.2][i % 5], far = radius + 1.5;
      batch.at(Math.sin(angle) * far, 0, Math.cos(angle) * far, angle, () => {
        batch.box(0.95, 0.4, 0.95, 0, 0.1, 0, COLORS.rock[1]);
        batch.post(0.3, tall, 0, 0.2, 0, i % 3 ? PILLAR : PILLAR_DARK, { top: 0.27, sides: 9, solid: THIN });
        if (tall > 4) { batch.box(0.8, 0.24, 0.8, 0, tall + 0.3, 0, TILE_DARK); batch.put(new THREE.ConeGeometry(0.62, 0.45, 4).rotateY(Math.PI / 4).translate(0, tall + 0.64, 0), TILE); }
        else batch.box(0.4, 0.18, 0.36, 0.05, tall + 0.2, 0, PILLAR_DARK, { rz: 0.3 });
      });
    }
  });

  // Cổng tam quan cũ ở lối vào sân: hai trụ và một thanh xà gãy
  batch.at(0, Y, cz + R + 3.4, 0, () => {
    for (const side of [-1, 1]) {
      batch.box(1.1, 4.2, 1.1, side * 3.6, 1.9, 0, COLORS.rock[2], { solid: THIN });
      batch.box(1.4, 0.24, 1.4, side * 3.6, 4.05, 0, TILE_DARK);
      batch.put(new THREE.ConeGeometry(1.05, 0.75, 4).rotateY(Math.PI / 4).translate(side * 3.6, 4.54, 0), TILE);
      batch.box(0.5, 1.9, 0.04, side * 3.6, 2.1, 0.55, PILLAR_DARK);
    }
    batch.box(2.6, 0.42, 0.5, -1.9, 3.5, 0, PILLAR, { rz: -0.12 });
    batch.box(1.3, 0.42, 0.5, 2.6, 3.3, 0, PILLAR, { rz: 0.2 });
  });

  // Điện thờ hỏng phía bắc
  batch.at(0, Y, cz - R - 4.2, 0, () => {
    batch.box(9, 0.7, 4.2, 0, 0.2, 0, COLORS.rock[1], { solid: THIN });
    for (const x of [-3.6, -1.3, 1.3, 3.6]) batch.post(0.24, x === 1.3 ? 1.8 : 3.6, x, 0.5, 1.2, PILLAR, { sides: 9, solid: THIN });
    batch.box(8.4, 3.2, 0.3, 0, 2.1, -1.4, COLORS.bambooWallDark, { solid: THIN });
    for (const [side, x, wide] of [[1, 0, 9.6], [-1, 0, 9.6]] as const) batch.box(wide, 0.22, 2.7, x, 4.55, side * 1.12, side > 0 ? TILE : TILE_DARK, { rx: side * 0.5 });
    batch.box(9.8, 0.3, 0.4, 0, 5.2, 0, TILE_DARK);
    // Giá treo chuông trống không: quả chuông giờ nằm trong ngực pho tượng
    batch.box(2.5, 0.2, 0.2, 0, 3, 0.2, PILLAR_DARK);
    batch.put(new THREE.TorusGeometry(0.2, 0.05, 5, 9, Math.PI * 1.4).translate(0, 2.75, 0.2), BRONZE);
  });
}

/** Cổng đền trên đỉnh vách: trụ, xà và ba ô ấn còn tối. Cánh cổng và phần ấn phát sáng nằm ở AdventureView. */
export function addTempleGate(batch: Batch) {
  const { x, y, z, width, height } = GATE, half = width / 2;
  batch.at(x, y, z, 0, () => {
    for (const side of [-1, 1]) {
      batch.box(0.75, height + 1.6, 0.85, side * (half + 0.36), (height + 1.6) / 2 - 0.8, 0, COLORS.rock[2], { solid: THIN });
      batch.box(1, 0.4, 1.1, side * (half + 0.36), 0.05, 0, COLORS.rock[1]);
      // Lan can đá hai bên để không đi vòng ra sau cổng rồi rơi
      batch.box(2.2, 0.8, 0.4, side * (half + 1.8), 0.25, 0.1, COLORS.rock[2], { ry: side * -0.25 });
    }
    batch.box(width + 2.3, 0.72, 0.7, 0, height + 0.42, 0, PILLAR_DARK);
    batch.box(width + 2.9, 0.16, 1.5, 0, height + 0.86, 0, TILE_DARK);
    for (const side of [1, -1]) batch.box(width + 3, 0.16, 1, 0, height + 1.12, side * 0.42, TILE, { rx: side * 0.55 });
    batch.box(width + 3.1, 0.2, 0.26, 0, height + 1.42, 0, TILE_DARK);
    SEALS.forEach((_, i) => {
      batch.put(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 14).rotateX(Math.PI / 2).translate((i - 1) * 0.95, height + 0.42, 0.37), "#3b2a30");
    });
  });
}

/** Hình trên từng ô ấn, quay về +z. */
export function sealGeometry(symbol: (typeof SEALS)[number]["symbol"], size: number): THREE.BufferGeometry {
  if (symbol === "mist") return symbolGeometry("drop", size);
  if (symbol === "wind") return symbolGeometry("wave", size);
  // Ngọn lửa: ba lưỡi
  const flame = new THREE.Shape([[0, 1], [0.3, 0.42], [0.55, 0.62], [0.68, -0.2], [0.42, -0.8], [-0.42, -0.8], [-0.68, -0.2], [-0.42, 0.35], [-0.22, 0.12]].map(([px, py]) => new THREE.Vector2(px, py)));
  return new THREE.ExtrudeGeometry(flame, { depth: 0.05 / size, bevelEnabled: false }).scale(size, size, size);
}
