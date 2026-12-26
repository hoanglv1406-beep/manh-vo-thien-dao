import * as THREE from "three";
import { seeded } from "../../core/random";
import { PADDIES, RICE, TIERS } from "../../data/terraces";
import { createGrass, type GrassField } from "../Grass";
import { bytesOf } from "./terrain";
import { riceTones } from "./tones";
import { edgeAt, groundInfo, rad, spot } from "./shape";

/** Khóm lúa: lá mảnh xòe từ một gốc, ngọn trĩu ra ngoài. */
function riceTuft() {
  const points: number[] = [], normals: number[] = [], colors: number[] = [], random = seeded(5);
  for (let blade = 0; blade < RICE.blades; blade += 1) {
    const angle = blade * 2.4, x = Math.cos(angle), z = Math.sin(angle), tall = RICE.height * (0.72 + random() * 0.4), out = RICE.spread * (0.7 + random() * 0.8), wide = 0.038;
    points.push(x * 0.03 - z * wide, 0, z * 0.03 + x * wide, x * 0.03 + z * wide, 0, z * 0.03 - x * wide, x * out, tall, z * out);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    const tip = blade % 3 ? 1.12 : 1.3;
    colors.push(0.66, 0.72, 0.6, 0.66, 0.72, 0.6, tip, tip, tip * 0.92);
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  tuft.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  tuft.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return tuft;
}

/** Lúa cấy theo hàng trong từng thửa. Thưa dần theo khoảng cách như cỏ. */
export function* createRice() {
  const fields = PADDIES.filter(({ crop }) => crop !== "none").map(({ tier, from, to, crop }): GrassField => {
    const low = (a: number) => edgeAt(tier + 1, a) + TIERS.riser + TIERS.foot + 0.75, high = (a: number) => edgeAt(tier, a) - TIERS.dyke - 0.7;
    const middle = rad((from + to) / 2), area = rad(to - from) * TIERS.edges[tier] * (high(middle) - low(middle)), tones = riceTones(tier, crop).map(bytesOf);
    const gap = 0.44;
    return {
      count: Math.round(area * RICE.perMeter * (crop === "young" ? 0.62 : 1)),
      pick: random => {
        const angle = from + random() * (to - from), a = rad(angle), row = Math.round((low(a) + random() * (high(a) - low(a))) / gap) * gap;
        return spot(angle, row + (random() - 0.5) * 0.14);
      },
      open: (x, z) => groundInfo(x, z).wet >= 1,
      height: (x, z) => groundInfo(x, z).y,
      color: (x, z) => { const mix = Math.sin(x * 0.7 + z * 0.4) * 0.25 + 0.3; return tones[0].map((value, i) => value + (tones[1][i] - value) * mix); },
    };
  });
  const rice = yield* createGrass(fields, { key: "rice", ...RICE, tuft: riceTuft, flowers: false });
  rice.group.name = "lúa";
  return rice;
}
