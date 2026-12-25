import * as THREE from "three";
import { symbolGeometry } from "../../adventure/props";

import { CAVE, CRANK, CRANKS, ISLET, LAKE, LAKES, LAKE_SYMBOLS, PIER, STELE_OUT, WHEEL_GOAL, WHEELS } from "../../data/terraces";
import { COLORS } from "../../data/world";
import type { Batch } from "../Batch";
import { caveFoot, outward, pierTop, spot, terraceGround, tierY } from "./shape";

const THIN = { camera: false } as const, [, , STONE] = COLORS.rock, STONE_DARK = COLORS.rock[1], PLATE = "#f1e6cb", INK = "#4a3a44", BLUE = "#3f9fc4";

/** Phần đứng yên của các câu đố nước: giá tay quay, hang đá, bệ đá, bia ở guồng, mỏm đá. */
export function addWaterProps(batch: Batch) {
  const at = (angle: number, out: number, build: () => void, y?: number) => { const { x, z } = spot(angle, out); batch.at(x, y ?? terraceGround(x, z), z, outward(angle), build); };

  // Giá tay quay: bệ đá, hai trụ gỗ, thước đo mực nước, bảng khắc dấu của hồ
  CRANKS.forEach(({ angle, out }, i) => at(angle, out, () => {
    batch.box(1.5, 0.3, 0.9, 0, 0.05, 0, STONE_DARK);
    for (const side of [-1, 1]) batch.box(0.16, CRANK.height + 0.25, 0.2, side * 0.42, (CRANK.height + 0.25) / 2, 0, COLORS.woodDark);
    batch.box(1.12, 0.14, 0.26, 0, CRANK.height + 0.3, 0, COLORS.wood);
    batch.box(0.62, 0.62, 0.06, 0, CRANK.height + 0.68, 0, PLATE);
    for (const side of [-1, 1]) batch.at(0, CRANK.height + 0.68, 0, side > 0 ? 0 : Math.PI, () => batch.put(symbolGeometry(LAKE_SYMBOLS[i], 0.2).translate(0, 0, 0.025), INK, false, false));
    // Thước tre bên cạnh: vạch trên là nước cao, vạch dưới là nước thấp
    batch.post(0.05, 1.9, 0.95, -0.1, 0, COLORS.bamboo, { sides: 6 });
    for (const y of [0.35, 1.6]) batch.box(0.26, 0.05, 0.1, 0.95, y, 0, COLORS.woodDark);
    batch.ghostBox(1.4, 1.7, 0.7, 0, 0.85, 0, THIN);
  }));

  // Hang đá dưới chân bờ dốc Hồ Cạn, mở ra phía hồ
  const { width, height, depth, wall } = CAVE;
  batch.at(caveFoot.x, caveFoot.y, caveFoot.z, outward(CAVE.angle), () => {
    for (const side of [-1, 1]) {
      batch.box(wall, height + 0.5, depth + 0.6, side * (width / 2 + wall / 2), height / 2 - 0.25, depth / 2 - 0.3, COLORS.rock[side > 0 ? 0 : 2], { solid: {} });
      batch.put(new THREE.DodecahedronGeometry(0.7, 0).scale(1, 1.2, 0.8).translate(side * (width / 2 + 0.75), 0.35, depth - 0.35), COLORS.rock[3], THIN);
    }
    batch.box(width + wall * 2 + 0.5, 0.42, depth + 0.9, 0, height + 0.21, depth / 2 - 0.3, STONE_DARK, { solid: {} });
    batch.box(width + wall * 2 + 0.7, 0.3, 0.34, 0, height + 0.3, depth + 0.1, COLORS.rock[2]);
    // Bệ đặt đá kè
    batch.box(1.3, 0.32, 0.7, 0, 0.1, 0.72, STONE_DARK);
  });

  // Bệ đá giữa Hồ Bè, chân cắm xuống đáy hồ
  const deep = LAKE.depth + 1, top = pierTop - tierY(LAKES[1].tier);
  at(PIER.angle, PIER.out, () => {
    batch.box(PIER.size, deep + top, PIER.size, 0, (top - deep) / 2, 0, STONE, { solid: {} });
    batch.box(PIER.size + 0.16, 0.2, PIER.size + 0.16, 0, top - 0.32, 0, STONE_DARK);
    batch.box(PIER.size + 0.12, 0.3, PIER.size + 0.12, 0, LAKE.high - 0.05, 0, COLORS.rock[3]);
    // Cọc buộc bè
    for (const side of [-1, 1]) batch.post(0.07, 1.3, side * (PIER.size / 2 - 0.12), top - 1.2, -PIER.size / 2 - 0.1, COLORS.bamboo, { sides: 6 });
  }, tierY(LAKES[1].tier));

  // Bia trước ba guồng: dấu của hồ, và mực nước guồng cần
  WHEEL_GOAL.forEach((high, i) => at(WHEELS[i].angle, STELE_OUT, () => {
    batch.box(1.25, 0.3, 0.5, 0, 0.05, 0, STONE_DARK);
    batch.box(1.06, 1.75, 0.24, 0, 0.95, 0, STONE, { solid: THIN });
    batch.box(0.9, 1.5, 0.03, 0, 0.98, 0.12, PLATE);
    batch.put(symbolGeometry(LAKE_SYMBOLS[i], 0.2).translate(0, 1.44, 0.115), INK, false, false);
    // Lòng hồ vẽ bằng nét: đầy tới miệng hoặc chỉ còn đáy
    const tall = high ? 0.5 : 0.13;
    batch.box(0.54, tall, 0.03, 0, 0.42 + tall / 2, 0.13, BLUE);
    for (const side of [-1, 1]) batch.box(0.06, 0.6, 0.035, side * 0.3, 0.7, 0.13, INK);
    batch.box(0.66, 0.06, 0.035, 0, 0.4, 0.13, INK);
  }));

  // Mỏm đá giữa Hồ Guồng
  at(ISLET.angle, ISLET.out, () => {
    const crown = LAKE.high + ISLET.above, low = -LAKE.depth - 0.6;
    batch.put(new THREE.CylinderGeometry(ISLET.radius, ISLET.radius * 1.25, crown - low, 9).translate(0, (crown + low) / 2, 0), COLORS.rock[0], {});
    batch.put(new THREE.CylinderGeometry(ISLET.radius * 0.9, ISLET.radius * 0.96, 0.1, 9).translate(0, crown + 0.02, 0), COLORS.grass[0]);
  }, tierY(LAKES[2].tier));
}
