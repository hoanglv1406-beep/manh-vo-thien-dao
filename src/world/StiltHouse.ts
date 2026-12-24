import * as THREE from "three";
import { COLORS, HOUSE, LANTERN } from "../data/world";
import type { Batch } from "./Batch";
import type { Hook } from "./Lanterns";

const THIN = { camera: false } as const;

/** Khối lăng trụ: mặt cắt (z, y) kéo dài theo trục x, tâm ở x = 0. */
function prism(section: [number, number][], length: number) {
  const shape = new THREE.Shape(section.map(([z, y]) => new THREE.Vector2(-z, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false }).translate(0, 0, -length / 2).rotateY(Math.PI / 2);
}

/** Cầu thang đi xuống theo +z, bậc trên cùng ở (x, floor, z). Bậc chỉ để nhìn, chân đi trên mặt dốc ẩn. */
export function addStairs(batch: Batch, x: number, z: number, floor: number, run: number, width: number, steps: number) {
  for (let step = 0; step < steps; step += 1) {
    const share = (step + 0.5) / steps;
    batch.box(width, 0.09, (run / steps) * 1.15, x, floor * (1 - share), z + run * share, COLORS.plank[step % 3]);
  }
  const slope = Math.atan2(floor, run), length = Math.hypot(floor, run);
  // Dốc kéo dài xuống dưới đất để chân cầu thang không bao giờ hở.
  const extra = 0.9, thick = 0.4;
  const middle = (length + extra) / 2;
  batch.ghostBox(width, thick, length + extra,
    x, floor - Math.sin(slope) * middle - Math.cos(slope) * (thick / 2) + 0.05,
    z + Math.cos(slope) * middle - Math.sin(slope) * (thick / 2), { rx: slope });
  for (const side of [-1, 1]) {
    const at = x + side * (width / 2 + 0.03);
    batch.beam(new THREE.Vector3(at, floor - 0.08, z), new THREE.Vector3(at, -0.25, z + run * 1.06), 0.07, COLORS.woodDark);
    batch.beam(new THREE.Vector3(at, floor + HOUSE.railHeight, z), new THREE.Vector3(at, HOUSE.railHeight, z + run), 0.045, COLORS.woodLight);
    batch.post(0.05, HOUSE.railHeight + 0.4, at, -0.35, z + run, COLORS.wood);
  }
}

/** Lan can thẳng giữa hai điểm trên cùng một sàn. */
export function addRail(batch: Batch, x1: number, z1: number, x2: number, z2: number, floor: number) {
  const height = HOUSE.railHeight, length = Math.hypot(x2 - x1, z2 - z1);
  if (length < 0.15) return;
  for (const y of [height, height * 0.5]) {
    batch.beam(new THREE.Vector3(x1, floor + y, z1), new THREE.Vector3(x2, floor + y, z2), 0.045, COLORS.woodLight);
  }
  const posts = Math.max(1, Math.round(length / 0.8));
  for (let i = 0; i <= posts; i += 1) {
    batch.post(0.045, height + 0.06, x1 + ((x2 - x1) * i) / posts, floor, z1 + ((z2 - z1) * i) / posts, COLORS.wood, { sides: 5 });
  }
  batch.ghostBox(length, height, 0.14, (x1 + x2) / 2, floor + height / 2, (z1 + z2) / 2, { ry: -Math.atan2(z2 - z1, x2 - x1), ...THIN });
}

/** Nhà sàn quay mặt về +z, gốc ở mặt đất giữa nhà. Trả về chỗ treo đèn dưới mái hiên, tọa độ thế giới. */
export function addStiltHouse(batch: Batch, roofTone: number, cloth: string): Hook[] {
  const { width, depth, floor, wall, veranda, ridge, eave } = HOUSE;
  const half = width / 2, back = -depth / 2, front = depth / 2, edge = front + veranda;
  const stairX = half - HOUSE.stairWidth / 2 - 0.15;

  // Cột, sàn
  for (const x of [-half + 0.2, 0, half - 0.2]) {
    for (const z of [back + 0.2, front, edge - 0.2]) {
      const tall = z > front && x !== 0 ? floor + wall : floor;
      batch.post(HOUSE.postRadius, tall + 0.8, x, -0.8, z, COLORS.woodDark, { solid: THIN });
      batch.box(0.5, 0.22, 0.5, x, 0.02, z, COLORS.rock[2]);
    }
  }
  batch.box(width + 0.4, 0.24, depth + veranda + 0.2, 0, floor - 0.12, veranda / 2, COLORS.wood, { solid: {} });
  for (let i = 0; i < 12; i += 1) {
    batch.box((width + 0.36) / 12 - 0.04, 0.03, veranda, -half - 0.18 + ((width + 0.36) * (i + 0.5)) / 12, floor + 0.005, front + veranda / 2, COLORS.plank[i % 3]);
  }

  // Vách tre đan
  batch.box(width - 0.3, wall, depth - 0.3, 0, floor + wall / 2, 0, COLORS.bambooWall, { solid: {} });
  const fz = front - 0.13;
  for (let i = 0; i <= 10; i += 1) {
    const x = -half + 0.15 + ((width - 0.3) * i) / 10;
    batch.box(0.06, wall, 0.05, x, floor + wall / 2, fz, COLORS.bambooWallDark);
    batch.box(0.06, wall, 0.05, x, floor + wall / 2, -fz, COLORS.bambooWallDark);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 7; i += 1) {
      batch.box(0.05, wall, 0.06, side * (half - 0.13), floor + wall / 2, back + 0.15 + ((depth - 0.3) * i) / 7, COLORS.bambooWallDark);
    }
    batch.box(0.1, 0.9, 1.1, side * (half - 0.12), floor + 1.35, 0, COLORS.windowGlow);
    for (const z of [-0.6, 0, 0.6]) batch.box(0.14, 1, 0.07, side * (half - 0.12), floor + 1.35, z, COLORS.woodDark);
    for (const y of [0.85, 1.85]) batch.box(0.16, 0.08, 1.35, side * (half - 0.12), floor + y, 0, COLORS.woodDark);
  }

  // Cửa, cửa sổ, vải treo
  const doorX = stairX - 0.9;
  batch.box(1.15, 2.05, 0.1, doorX, floor + 1.02, front - 0.13, COLORS.door);
  for (const x of [-0.62, 0.62]) batch.box(0.12, 2.15, 0.18, doorX + x, floor + 1.07, front - 0.13, COLORS.wood);
  batch.box(1.4, 0.13, 0.18, doorX, floor + 2.12, front - 0.13, COLORS.wood);
  batch.box(0.95, 0.62, 0.04, doorX, floor + 1.74, front - 0.04, cloth);
  const windowX = -half + 1.6;
  batch.box(1.3, 0.9, 0.08, windowX, floor + 1.4, front - 0.13, COLORS.windowGlow);
  for (const x of [-0.68, 0, 0.68]) batch.box(0.09, 1.05, 0.14, windowX + x, floor + 1.4, front - 0.13, COLORS.woodDark);
  for (const y of [0.9, 1.9]) batch.box(1.55, 0.09, 0.2, windowX, floor + y, front - 0.13, COLORS.woodDark);

  // Lan can, cầu thang
  const railZ = edge - 0.08, sideX = half + 0.1;
  addRail(batch, -sideX, railZ, stairX - HOUSE.stairWidth / 2, railZ, floor);
  addRail(batch, stairX + HOUSE.stairWidth / 2, railZ, sideX, railZ, floor);
  addRail(batch, -sideX, front, -sideX, railZ, floor);
  addRail(batch, sideX, front, sideX, railZ, floor);
  addStairs(batch, stairX, edge + 0.05, floor, HOUSE.stairRun, HOUSE.stairWidth, HOUSE.stairSteps);

  // Mái tranh
  const eaveFront = edge + 0.35, eaveBack = back - eave, low = floor + wall - 0.12, top = floor + wall + ridge, mid = (eaveFront + eaveBack) / 2;
  const long = width + eave * 2;
  batch.put(prism([[eaveFront, low], [mid, top], [eaveBack, low]], long), COLORS.bambooWallDark, {});
  for (const [end, sign] of [[eaveFront, 1], [eaveBack, -1]] as const) {
    const run = Math.abs(end - mid), rise = top - low, slope = Math.atan2(rise, run), length = Math.hypot(run, rise);
    const rows = 5;
    for (let row = 0; row < rows; row += 1) {
      const share = (row + 0.5) / rows;
      batch.box(long + 0.24 - row * 0.03, 0.15, (length / rows) * 1.22,
        0, low + rise * share + 0.09, end - sign * run * share, COLORS.thatch[(row + roofTone) % 3], { rx: sign * (slope - 0.05) });
    }
  }
  batch.box(long + 0.3, 0.24, 0.42, 0, top + 0.1, mid, COLORS.thatch[(roofTone + 1) % 3]);
  // Hai thanh gỗ bắt chéo ở đầu nóc
  for (const side of [-1, 1]) {
    for (const lean of [-1, 1]) batch.box(0.09, 1.25, 0.13, side * (long / 2 + 0.05), top + 0.4, mid + lean * 0.24, COLORS.woodDark, { rx: lean * 0.62 });
  }

  // Đồ dưới gầm sàn
  batch.post(0.3, 0.62, -half + 1, 0, back + 0.9, COLORS.clay, { top: 0.2, sides: 9 });
  batch.post(0.24, 0.46, -half + 1.65, 0, back + 1.1, COLORS.clay, { top: 0.17, sides: 9 });
  for (let i = 0; i < 6; i += 1) batch.beam(new THREE.Vector3(0.6 + i * 0.13, 0.1 + (i % 2) * 0.12, back + 0.5), new THREE.Vector3(0.6 + i * 0.13, 0.1 + (i % 2) * 0.12, front - 0.6), 0.07, COLORS.bamboo);

  const hang = low - 0.06;
  return [-half + 0.5, 0].map(x => ({ at: batch.point(x, hang, edge + 0.12), cord: LANTERN.houseCord }));
}

/** Chân cầu thang trong tọa độ của nhà, để nối đường đất tới. */
export const STAIR_FOOT = { x: HOUSE.width / 2 - HOUSE.stairWidth / 2 - 0.15, z: HOUSE.depth / 2 + HOUSE.veranda + HOUSE.stairRun + 0.5 };
