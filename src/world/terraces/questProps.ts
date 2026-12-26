import * as THREE from "three";
import { addChestSolids, addFolkSolids } from "../../adventure/solids";
import { SCARECROWS } from "../../data/fieldQuest";
import { LONE_DOLLS } from "../../data/scenery";
import { TERRACE_ZONE } from "../../data/zones/terraces";
import type { Part } from "../../player/HeroRig";
import { type Batch, THIN } from "../Batch";
import { outward, spot, terraceGround } from "./shape";
import { DOLL, strawDoll } from "./strawDoll";


/** Phần đứng yên của nhiệm vụ: bù nhìn thật kèm sẻ, khối va chạm của rương và dân làng. */
export function addQuestProps(batch: Batch) {
  addChestSolids(batch, TERRACE_ZONE.chests, terraceGround);
  addFolkSolids(batch, TERRACE_ZONE.people, terraceGround);

  [...SCARECROWS, ...LONE_DOLLS].forEach(({ angle, out, turn = 0 }, i) => {
    const { x, z } = spot(angle, out), { pole, body, head, face, arm } = strawDoll();
    const put = (parts: Part[], x = 0, y = 0, turnZ = 0, line = true) => { for (const [shape, color] of parts) batch.put(shape.rotateZ(turnZ).translate(x, y, 0), color, false, line); };
    batch.at(x, terraceGround(x, z), z, outward(angle) + turn, () => {
      put(pole, 0, DOLL.hip);
      put(body, 0, DOLL.hip);
      put(head, 0, DOLL.hip + DOLL.neck);
      put(face, 0, DOLL.hip + DOLL.neck, 0, false);
      for (const side of [-1, 1]) {
        put(arm(), side * DOLL.shoulder.x, DOLL.hip + DOLL.shoulder.y, side * DOLL.spread);
        // Hai chú sẻ, mỗi tay một chú, có con chỉ một
        if (side < 0 && i % 3 === 0) continue;
        batch.at(side * (0.42 + (i % 2) * 0.08), DOLL.hip + DOLL.shoulder.y + 0.1, 0, (i * 1.3 + side) % 3, () => sparrow(batch));
      }
      if (i % 2) batch.at(0.02, DOLL.hip + DOLL.neck + 0.51, -0.02, i, () => sparrow(batch));
      batch.ghostBox(0.4, 1.8, 0.4, 0, 0.9, 0, THIN);
    });
  });
}

function sparrow(batch: Batch) {
  batch.put(new THREE.SphereGeometry(0.075, 6, 5).scale(0.9, 0.95, 1.2).translate(0, 0.075, 0), "#9a6a42");
  batch.put(new THREE.SphereGeometry(0.058, 6, 4).translate(0, 0.055, 0.035), "#efe0c4", false, false);
  batch.put(new THREE.SphereGeometry(0.052, 6, 5).translate(0, 0.158, 0.055), "#7a4b30");
  batch.put(new THREE.ConeGeometry(0.018, 0.045, 4).rotateX(Math.PI / 2).translate(0, 0.152, 0.115), "#3a2b28", false, false);
  batch.put(new THREE.BoxGeometry(0.05, 0.014, 0.12).rotateX(0.5).translate(0, 0.1, -0.12), "#6b432a", false, false);
}
