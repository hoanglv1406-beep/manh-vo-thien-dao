import * as THREE from "three";
import type { Station } from "../combat/Combat";
import { COLORS } from "../data/world";
import { Batch } from "../world/Batch";
import { CollisionLayer } from "../world/Collision";
import type { RegionSpec } from "../world/regions/Regions";

/** Sân thử: xa làng hơn 400 m nên vào đây là làng bị gỡ, về làng là sân bị gỡ. */
const X = 430, Z = 60, HALF = 26;
const point = (x: number, z: number, y = 0.05) => new THREE.Vector3(X + x, y, Z + z);
export const LAB = { x: X, z: Z, half: HALF };
export const LAB_START = { spawn: point(0, 14), facing: Math.PI };
export const LAB_STATION: Station = { id: "phong-thu", point: point(-18, 20), facing: Math.PI };

export const LAB_REGION: RegionSpec = {
  id: "phong-thu", x: X, z: Z, radius: 40, ground: () => 0,
  *raise() {
    const solids = new CollisionLayer(), batch = new Batch(solids), solid = {};
    batch.at(X, 0, Z, 0, () => {
      batch.box(HALF * 2, 2, HALF * 2, 0, -1, 0, "#c9c2ae", { solid });
      // Vạch kẻ mỗi 5 m để ước lượng tầm đòn
      for (let i = -5; i <= 5; i += 1) for (const turn of [0, Math.PI / 2]) batch.box(turn ? 0.06 : HALF * 2, 0.012, turn ? HALF * 2 : 0.06, turn ? i * 5 : 0, 0.004, turn ? 0 : i * 5, i ? "#a39b86" : "#7d745f");
      // Tường thử chặn đạn và dịch chuyển, bục cao, cột mảnh
      batch.box(8, 3.2, 0.5, 14, 1.6, -8, COLORS.rock[2], { solid });
      batch.box(6, 1.2, 6, -16, 0.6, -14, COLORS.woodLight, { solid });
      batch.box(3, 0.6, 6, -11.6, 0.3, -14, COLORS.woodLight, { solid });
      for (const x of [6, 9]) batch.post(0.18, 3.4, x, 0, 4, COLORS.woodDark, { solid: { camera: false } });
      // Đèn đánh dấu trạm hồi máu
      batch.post(0.1, 2.4, -20.5, 0, 20, COLORS.woodDark, { solid: { camera: false } });
      batch.box(0.5, 0.6, 0.5, -20.5, 2.6, 20, COLORS.lanterns[0]);
    });
    yield;
    // Vách leo được
    solids.add(new THREE.BoxGeometry(14, 9, 4).translate(X, 4.5, Z - HALF + 2), { climbable: true });
    batch.putPainted(paintBox());
    const group = new THREE.Group();
    group.name = "phòng thử nghiệm";
    group.add(yield* batch.group("sân thử"));
    yield* solids.build();
    return { group, solids };
  },
};

function paintBox() {
  const box = new THREE.BoxGeometry(14, 9, 4).toNonIndexed().translate(X, 4.5, Z - HALF + 2), color = new THREE.Color(COLORS.rock[0]), count = box.getAttribute("position").count;
  box.deleteAttribute("uv");
  box.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [color.r, color.g, color.b]).flat(), 3));
  return box;
}
