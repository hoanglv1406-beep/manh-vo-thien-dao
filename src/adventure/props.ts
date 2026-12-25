import * as THREE from "three";
import { CHEST, LAMPS, MIST_BRIDGE, PINWHEELS, type ChestKind, type Symbol } from "../data/adventure";
import { NPCS } from "../data/quest";
import { COLORS } from "../data/world";
import type { Batch } from "../world/Batch";
import { chestSpots, INTO_WIND } from "./layout";

const THIN = { camera: false } as const;
export const GOLD = "#e8b23a", GOLD_DARK = "#a87722", STONE = COLORS.rock[2], STONE_DARK = COLORS.rock[1], PLATE = "#f1e6cb", INK = "#4a3a44";
export const CHEST_COLORS: Record<ChestKind, [string, string]> = { common: ["#a8683a", "#8a5230"], hidden: ["#2f8f88", "#226b69"], puzzle: ["#c23b2c", "#932a20"] };

/** Hình khắc phẳng, cao chừng 2 × size, quay về +z. */
export function symbolGeometry(kind: Symbol | "drop", size: number): THREE.BufferGeometry {
  const curve = (count: number, at: (t: number) => [number, number]) => Array.from({ length: count + 1 }, (_, i) => new THREE.Vector2(...at(i / count)));
  const shapes: THREE.Vector2[][] = [];
  if (kind === "leaf") shapes.push([...curve(7, t => [0.62 * Math.sin(Math.PI * t), 1 - 2 * t]), ...curve(7, t => [-0.62 * Math.sin(Math.PI * t), 2 * t - 1]).slice(1, -1)]);
  else if (kind === "moon") shapes.push([...curve(12, t => [Math.sin(Math.PI * 1.15 * t) - 0.3, Math.cos(Math.PI * 1.15 * t)]), ...curve(10, t => [0.62 * Math.sin(Math.PI * 1.15 * (1 - t)) - 0.42, 0.86 * Math.cos(Math.PI * 1.15 * (1 - t)) + 0.05]).slice(1, -1)]);
  else if (kind === "wave") for (const y of [-0.45, 0.45]) shapes.push([...curve(10, t => [t * 2 - 1, y + 0.17 + 0.24 * Math.sin(t * Math.PI * 3)]), ...curve(10, t => [1 - t * 2, y - 0.17 + 0.24 * Math.sin((1 - t) * Math.PI * 3)])]);
  else if (kind === "kite") shapes.push([[0, 1], [0.72, 0.3], [0, -0.55], [-0.72, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), [[0, -0.55], [0.26, -1], [-0.26, -1]].map(([x, y]) => new THREE.Vector2(x, y)));
  else shapes.push([new THREE.Vector2(0, 1.05), ...curve(12, t => [0.66 * Math.sin(0.55 + t * 5.183), -0.3 + 0.66 * Math.cos(0.55 + t * 5.183)])]);
  return new THREE.ExtrudeGeometry(shapes.map(points => new THREE.Shape(points)), { depth: 0.05 / size, bevelEnabled: false }).scale(size, size, size);
}

/** Phần đứng yên của câu đố: gộp vào khối làng nên không thêm lệnh vẽ. Rương, cánh chong chóng, lửa nằm ở AdventureView, ở đây chỉ có khối va chạm của rương. */
export function addAdventureProps(batch: Batch, ground: (x: number, z: number) => number) {
  const { width: w, height: h, depth: d } = CHEST;
  for (const { spec, at } of chestSpots(ground)) batch.at(at.x, at.y, at.z, spec.turn, () => {
    batch.ghostBox(w, h + 0.3, d, 0, (h + 0.3) / 2, 0, THIN);
  });

  const post = (x: number, z: number, build: () => void, turn = 0) => batch.at(x, ground(x, z), z, turn, build);
  for (const { x, z } of PINWHEELS.posts) post(x, z, () => {
    batch.post(0.085, PINWHEELS.height + 0.4, 0, -0.4, 0, COLORS.bamboo, { top: 0.065, solid: THIN });
    for (const y of [0.6, 1.25, 1.9]) batch.post(0.1, 0.05, 0, y, 0, COLORS.bambooWallDark);
    // Tay quay để biết là xoay được
    batch.box(0.62, 0.07, 0.07, 0, 1.02, 0, COLORS.woodDark);
    batch.post(0.24, 0.1, 0, -0.02, 0, STONE);
  });
  // Dải lụa bay theo gió, cùng hướng với diều trên trời
  const { ribbon } = PINWHEELS;
  post(ribbon.x, ribbon.z, () => {
    batch.post(0.07, 4.4, 0, -0.4, 0, COLORS.woodDark, { solid: THIN });
    for (const [y, color] of [[3.75, 0], [3.35, 1]] as const) for (let i = 0; i < 5; i += 1) {
      batch.box(0.03, 0.28 - i * 0.03, 0.4, 0, y + Math.sin(i * 1.4) * 0.07 - i * 0.03, -0.2 - i * 0.37, COLORS.cloth[color], { rx: Math.cos(i * 1.4) * 0.2 });
    }
  }, INTO_WIND);

  for (const { x, z, symbol } of LAMPS.posts) post(x, z, () => {
    batch.box(0.62, 0.36, 0.62, 0, 0, 0, STONE_DARK);
    batch.post(0.16, 0.62, 0, 0.15, 0, STONE, { sides: 6 });
    batch.box(0.6, 0.6, 0.6, 0, 1.02, 0, STONE);
    for (let side = 0; side < 4; side += 1) batch.at(0, 1.02, 0, (side * Math.PI) / 2, () => {
      batch.box(0.5, 0.5, 0.03, 0, 0, 0.302, PLATE);
      batch.put(symbolGeometry(symbol, 0.18).translate(0, 0, 0.3), INK, false, false);
    });
    // Chậu dầu trên đỉnh
    batch.post(0.2, 0.2, 0, 1.32, 0, STONE_DARK, { top: 0.34, sides: 8 });
    batch.post(0.27, 0.02, 0, 1.512, 0, "#3a2530", { sides: 8 });
    batch.ghostBox(0.62, 1.55, 0.62, 0, 0.775, 0, THIN);
  });
  const { stele, order } = LAMPS;
  post(stele.x, stele.z, () => {
    batch.box(1.3, 0.3, 0.6, 0, 0.05, 0, STONE_DARK);
    batch.box(1.06, 2.3, 0.26, 0, 1.25, 0, STONE, { solid: THIN });
    batch.box(1.22, 0.16, 0.4, 0, 2.44, 0, STONE_DARK);
    batch.box(0.86, 2.06, 0.03, 0, 1.28, 0.125, PLATE);
    order.forEach((symbol, row) => {
      const y = 2.06 - row * 0.51;
      batch.put(symbolGeometry(symbol, 0.19).translate(0.17, y, 0.12), INK, false, false);
      // Số chấm bên trái là thứ tự
      for (let dot = 0; dot <= row; dot += 1) batch.box(0.075, 0.075, 0.03, -0.31 + (dot % 2) * 0.13, y + 0.065 - Math.floor(dot / 2) * 0.13, 0.13, "#d8452a", { rz: Math.PI / 4 });
    });
    // Ngọn lửa đỏ trên đỉnh bia: phải thắp bằng lửa
    batch.put(symbolGeometry("drop", 0.2).translate(0, 2.76, -0.02), "#ff7a35");
  }, stele.turn);

  for (const { x, z } of NPCS) post(x, z, () => batch.ghost(new THREE.CylinderGeometry(0.33, 0.33, 1.6, 8).translate(0, 0.8, 0), THIN));

  const { basin } = MIST_BRIDGE;
  post(basin.x, basin.z, () => {
    batch.post(0.5, 0.5, 0, -0.1, 0, STONE_DARK, { top: 0.42, sides: 9 });
    batch.post(0.5, 0.3, 0, 0.4, 0, STONE, { top: 0.82, sides: 9 });
    batch.post(0.72, 0.02, 0, 0.695, 0, "#7cc7dc", { sides: 9 });
    batch.ghost(new THREE.CylinderGeometry(0.8, 0.55, 0.85, 9).translate(0, 0.33, 0), THIN);
  });
  // Tấm đá cạnh chậu khắc ba giọt sương bay lên
  post(basin.x + 0.5, basin.z + 1.7, () => {
    batch.box(1.1, 1.5, 0.2, 0, 0.65, 0, STONE, { solid: THIN });
    batch.box(0.92, 1.2, 0.03, 0, 0.75, 0.095, PLATE);
    for (const [x, y, size] of [[0, 0.48, 0.22], [-0.2, 0.92, 0.15], [0.2, 1.08, 0.12]] as const) batch.put(symbolGeometry("drop", size).translate(x, y, 0.09), "#4aa6cf", false, false);
  }, 2.2);
}
