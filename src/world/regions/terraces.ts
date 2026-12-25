import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { DETAIL, TERRACE_REGION } from "../../data/regions";
import { TERRACE_COLORS, TERRACE_HOUSES, WATCHTOWERS } from "../../data/terraces";
import { COLORS, HOUSE } from "../../data/world";
import { paint } from "../Batch";
import { hideFar } from "../Place";
import { signTexts } from "../Signs";
import { paintedMaterial } from "../toon";
import { bytesOf, terraceBytes, terraceGeometry } from "../terraces/terrain";
import { groundInfo, spot, terraceGround } from "../terraces/shape";
import { raiseTerraces, terraceSigns, terraceTrees, type WaterView } from "../terraces/Terraces";
import type { RegionSpec } from "./Regions";
import { farTree } from "./village";

export const terraceRegion = (water?: WaterView): RegionSpec => ({
  id: "ruong-bac-thang", ...TERRACE_REGION, ground: terraceGround, detail: DETAIL.terraces,
  *raise() {
    const { group, solids, update } = yield* raiseTerraces(water);
    const texts = signTexts(terraceGround, terraceSigns), nearTexts = hideFar(texts);
    group.add(texts);
    return { group, solids, update: (time, dt, eye, lam, shade) => { update(time, dt, eye, lam, shade); nearTexts(eye); } };
  },
  far: farTerraces,
});

/** Núi ruộng nhìn từ làng: các tầng, màu nước và màu lúa theo mặt, vài mái nhà và tán cây. Một mesh, dưới 6.000 tam giác. */
export function farTerraces() {
  const { top, under } = terraceGeometry(4.4, 6, false), flat = paint(top, "#ffffff"), points = flat.getAttribute("position"), colors = flat.getAttribute("color"), normals = flat.getAttribute("normal");
  const tint = new THREE.Color(), out: number[] = [], bank = TERRACE_COLORS.bank.map(bytesOf), pond = bytesOf(TERRACE_COLORS.field.none);
  for (let i = 0; i < points.count; i += 3) {
    const x = (points.getX(i) + points.getX(i + 1) + points.getX(i + 2)) / 3, z = (points.getZ(i) + points.getZ(i + 1) + points.getZ(i + 2)) / 3;
    let bytes: number[];
    if (normals.getY(i) < 0.6) bytes = bank[(i / 3) % 3];
    else {
      const { wet, lake } = groundInfo(x, z), field = wet || lake > 0.1 ? pond : null;
      bytes = field ?? terraceBytes(x, z, out);
    }
    tint.setRGB(bytes[0] / 255, bytes[1] / 255, bytes[2] / 255, THREE.SRGBColorSpace);
    for (let j = 0; j < 3; j += 1) colors.setXYZ(i + j, tint.r, tint.g, tint.b);
  }
  const parts: THREE.BufferGeometry[] = [flat, under];
  terraceTrees.oaks.forEach(({ x, y, z, scale }, i) => parts.push(...farTree(x, y, z, scale, COLORS.leaves[i % 3])));
  const roof = ({ angle, out: far }: { angle: number; out: number }, wide: number, high: number) => {
    const { x, z } = spot(angle, far), y = terraceGround(x, z);
    parts.push(paint(new THREE.BoxGeometry(wide * 0.8, high, wide * 0.7).translate(x, y + high / 2, z), COLORS.bambooWall), paint(new THREE.ConeGeometry(wide * 0.75, wide * 0.42, 4).rotateY(Math.PI / 4).translate(x, y + high + wide * 0.18, z), COLORS.thatch[0]));
  };
  for (const house of TERRACE_HOUSES) roof(house, HOUSE.width, HOUSE.floor + HOUSE.wall);
  for (const tower of WATCHTOWERS) roof(tower, 3, 5.2);
  const mesh = new THREE.Mesh(mergeGeometries(parts), paintedMaterial);
  mesh.name = "ruộng nhìn từ xa";
  return mesh;
}
