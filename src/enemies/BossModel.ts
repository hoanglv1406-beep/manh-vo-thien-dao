import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { limb, skinLine, skinPieces, type Part, type RigPiece } from "../player/HeroRig";
import { paint } from "../world/Batch";
import { foeMaterial } from "./FoeModel";

const GLAZE = "#8fb9a8", GLAZE_LIGHT = "#b4d3c4", GLAZE_DARK = "#5f8a7c", CLAY = "#9c5138", CLAY_DARK = "#74382a", HOLLOW = "#26191f", BRONZE = "#c2923f", BRONZE_DARK = "#8a6428", CORD = "#a93a2b", GLOW = "#ffb64a", GLOW_HOT = "#fff0b0";
export type Spot = [x: number, y: number, z: number];
/** Mỗi vết nứt trên giáp vẽ thành chừng này phần. */
export const CRACK_PARTS = 4;

export type BossJoint = "root" | "hips" | "torso" | "head" | "bell" | "armL" | "foreL" | "armR" | "foreR" | "legL" | "legR";
export interface BossModel {
  group: THREE.Group;
  joints: Record<BossJoint, THREE.Bone>;
  /** Vỏ gốm men ngọc, mất hẳn khi vào giai đoạn 2. */
  shell: THREE.Bone[];
  /** Ba vết nứt trên giáp, mỗi vết chia bốn phần liền nhau: nứt thêm một phần tư thì vết dài ra một phần. */
  cracks: THREE.Bone[];
  look: THREE.Vector4;
}

/** Điểm trên mặt một khối bầu dục, để vết nứt bám sát thân. */
const onEgg = (rx: number, ry: number, rz: number, cy: number) => (angle: number, y: number): Spot => {
  const around = Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2));
  return [Math.sin(angle) * rx * around, y, Math.cos(angle) * rz * around];
};
/** Đường nứt gấp khúc đi qua các điểm. */
export const fissure = (points: Spot[], thick: number, color: string): Part[] => points.slice(1).map((to, i) => {
  const a = new THREE.Vector3(...points[i]), b = new THREE.Vector3(...to), along = b.clone().sub(a);
  return [new THREE.CylinderGeometry(thick * (0.7 + (i % 2) * 0.5), thick, along.length() + thick, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color];
});
/** Chia đường gấp khúc thành count đoạn liền nhau, dài bằng nhau. */
export const split = (points: Spot[], count: number): Spot[][] => {
  const path = points.map(point => new THREE.Vector3(...point)), ends = [0];
  for (let i = 1; i < path.length; i += 1) ends.push(ends[i - 1] + path[i].distanceTo(path[i - 1]));
  const all = ends[ends.length - 1], at = (far: number): Spot => {
    const i = Math.max(1, ends.findIndex(end => end >= far - 1e-9));
    return path[i - 1].clone().lerp(path[i], (far - ends[i - 1]) / (ends[i] - ends[i - 1])).toArray();
  };
  return Array.from({ length: count }, (_, part) => {
    const from = (all * part) / count, to = (all * (part + 1)) / count;
    return [at(from), ...points.filter((_, i) => ends[i] > from + 1e-6 && ends[i] < to - 1e-6), at(to)];
  });
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const egg = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, wide = 14, tall = 9) => new THREE.SphereGeometry(r, wide, tall).scale(sx, sy, sz).translate(x, y, z);

/**
 * Hộ Vệ Chuông Vỡ: ruột đất nung, vỏ men ngọc, ngực rỗng treo quả chuông đồng nứt. Tay phải to gấp rưỡi tay trái.
 * Cao khoảng 4,5 m, mặt nhìn về +z. Cả tượng là một mesh có xương: thân, viền, bóng.
 */
export function createBoss(): BossModel {
  const group = new THREE.Group(), bones: THREE.Bone[] = [], pieces: RigPiece[] = [];
  const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    parent.add(bone);
    bones.push(bone);
    return bone;
  };
  const attach = (bone: THREE.Bone, parts: Part[], { ember = 0, outline = true } = {}) => {
    const geometry = mergeGeometries(parts.map(([shape, color]) => paint(shape, color))), { count } = geometry.getAttribute("position");
    geometry.setAttribute("owner", new THREE.BufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute("ember", new THREE.BufferAttribute(new Float32Array(count).fill(ember), 1));
    pieces.push({ bone, geometry, outline });
  };
  const glow = (bone: THREE.Bone, parts: Part[]) => attach(bone, parts, { ember: 1, outline: false });
  const shell: THREE.Bone[] = [], plate = (parent: THREE.Bone, parts: Part[]) => { const bone = joint(parent, 0, 0, 0); shell.push(bone); attach(bone, parts); return bone; };

  const root = joint(group, 0, 0, 0), hips = joint(root, 0, 1.2, 0), torso = joint(hips, 0, 0.3, 0), head = joint(torso, 0, 2.02, 0.12);
  const armL = joint(torso, 1.2, 1.5, 0), foreL = joint(armL, 0.06, -0.86, 0), armR = joint(torso, -1.28, 1.52, 0), foreR = joint(armR, -0.08, -0.95, 0);
  const legL = joint(root, 0.48, 1.2, 0), legR = joint(root, -0.48, 1.2, 0), bell = joint(torso, 0, 1.62, 0.8);

  // Chân: cột ngắn, bàn chân đá vuông
  for (const leg of [legL, legR]) {
    attach(leg, [[limb(0.36, 0.42, 1.05), CLAY], [box(0.86, 0.3, 1.08, 0, -1.05, 0.14), CLAY_DARK]]);
    plate(leg, [[new THREE.CylinderGeometry(0.45, 0.52, 0.52, 10, 1, true).translate(0, -0.66, 0), GLAZE], [new THREE.TorusGeometry(0.5, 0.05, 4, 12).rotateX(Math.PI / 2).translate(0, -0.42, 0), GLAZE_DARK]]);
  }
  // Hông: đai thừng đỏ và các phiến che
  attach(hips, [
    [egg(0.8, 1, 0.55, 0.85, 0, 0, 0, 12, 6), CLAY_DARK], [new THREE.TorusGeometry(0.8, 0.1, 5, 16).rotateX(Math.PI / 2).scale(1, 1, 0.86).translate(0, 0.22, 0), CORD],
    [box(0.24, 0.72, 0.09, 0.08, -0.18, 0.74), CORD], [box(0.2, 0.55, 0.09, -0.16, -0.1, 0.72), CORD],
  ]);
  plate(hips, Array.from({ length: 7 }, (_, i) => {
    const angle = 0.62 + (i / 6) * (Math.PI * 2 - 1.24);
    return [new THREE.BoxGeometry(0.56, 0.62, 0.1).rotateX(-0.16).translate(0, -0.2, 0.78).rotateY(angle), i % 2 ? GLAZE : GLAZE_DARK] as Part;
  }));

  // Thân: ruột đất nung với hốc tối trước ngực
  const core = onEgg(1.02, 1.12, 0.8, 0.98);
  attach(torso, [
    [egg(1, 1, 1.1, 0.78, 0, 0.98, 0, 16, 11), CLAY],
    [egg(0.62, 1, 1.12, 0.3, 0, 1.18, 0.6, 14, 8), HOLLOW],
    [new THREE.TorusGeometry(0.66, 0.1, 6, 18).scale(1, 1.12, 1).translate(0, 1.18, 0.62), CLAY_DARK],
    [box(1.5, 0.3, 0.7, 0, 1.92, 0), CLAY_DARK],
  ]);
  glow(torso, [
    ...fissure([core(1, 1.5), core(1.25, 1.1), core(0.95, 0.75), core(1.2, 0.35)], 0.05, GLOW), ...fissure([core(-1.1, 1.6), core(-0.9, 1.05), core(-1.3, 0.6)], 0.05, GLOW),
    ...fissure([core(2.6, 1.7), core(2.9, 1.2), core(2.5, 0.8), core(3, 0.3)], 0.055, GLOW), ...fissure([core(-2.5, 1.4), core(-2.8, 0.9), core(-2.4, 0.5)], 0.05, GLOW), ...fissure([core(0.35, 0.42), core(-0.1, 0.25), core(-0.5, 0.45)], 0.045, GLOW),
  ]);
  // Vỏ men: mai lưng chừa trống phía ngực, yếm bụng, hai vai
  const open = 0.86;
  plate(torso, [
    [new THREE.SphereGeometry(1.13, 16, 9, Math.PI / 2 + open, Math.PI * 2 - open * 2, 0.35, 2).scale(1, 1.08, 0.82).translate(0, 0.98, 0), GLAZE],
    [new THREE.TorusGeometry(1.02, 0.07, 5, 16, Math.PI * 2 - open * 2).rotateX(Math.PI / 2).rotateY(-Math.PI / 2 - open + Math.PI * 2 - 0).scale(1, 1, 0.82).translate(0, 0.35, 0), GLAZE_DARK],
    [new THREE.SphereGeometry(0.98, 12, 4, Math.PI / 2 - 0.8, 1.6, 1.95, 0.62).scale(1.02, 1.1, 0.95).translate(0, 0.98, 0), GLAZE_LIGHT],
  ]);
  plate(torso, [[egg(0.56, 1.1, 0.8, 1.05, 1.16, 1.68, 0, 12, 7), GLAZE], [new THREE.TorusGeometry(0.5, 0.07, 5, 14).rotateX(Math.PI / 2).translate(1.2, 1.5, 0), GLAZE_DARK]]);
  plate(torso, [[egg(0.74, 1.1, 0.8, 1.05, -1.22, 1.74, 0, 12, 7), GLAZE_LIGHT], [new THREE.TorusGeometry(0.68, 0.08, 5, 14).rotateX(Math.PI / 2).translate(-1.27, 1.52, 0), GLAZE_DARK], [new THREE.ConeGeometry(0.2, 0.5, 6).translate(-1.35, 2.45, 0), BRONZE]]);
  // Ba vết nứt trên vỏ, mỗi vết thấy được cả từ trước lẫn sau, và mọi phần tư đều dài ra ở cả hai phía
  const over = onEgg(1.17, 1.24, 0.97, 0.98), lines: Spot[][][] = [
    [[[-1.75, 2.1, 0.35], [-1.35, 2.15, 0.62], [-1.2, 1.8, 0.8], [-0.95, 1.95, 0.6]], [over(-2.5, 1.9), over(-2.8, 1.45), over(-2.45, 1.1)]],
    [[over(1, 1.5), over(1.3, 1.1), over(1.05, 0.7), over(1.3, 0.3)], [over(3.1, 1.9), over(2.85, 1.3), over(3.2, 0.9), over(2.9, 0.4)]],
    [[[0.8, 2.05, 0.45], [1.1, 1.98, 0.6], [1.3, 1.65, 0.62], [1.62, 1.75, 0.4]], [over(-1, 1.2), over(-1.35, 0.8), over(-1.05, 0.4)], [over(2.2, 1.6), over(2.45, 1), over(2.1, 0.5)]],
  ];
  const cracks = lines.flatMap(each => {
    const cut = each.map(points => split(points, CRACK_PARTS));
    return Array.from({ length: CRACK_PARTS }, (_, part) => { const bone = joint(torso, 0, 0, 0); glow(bone, cut.flatMap(parts => fissure(parts[part], 0.055, GLOW_HOT))); return bone; });
  });

  // Chuông đồng treo trong ngực, có vết nứt rực
  const curve = [[0.02, 0], [0.17, -0.03], [0.24, -0.16], [0.28, -0.42], [0.33, -0.62], [0.42, -0.74], [0.38, -0.76]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  attach(bell, [[new THREE.LatheGeometry(curve, 14), BRONZE], [new THREE.TorusGeometry(0.09, 0.03, 5, 9).translate(0, 0.07, 0), BRONZE_DARK], [new THREE.TorusGeometry(0.3, 0.022, 4, 14).rotateX(Math.PI / 2).translate(0, -0.42, 0), BRONZE_DARK], [egg(0.12, 1, 1, 1, 0, -0.78, 0, 8, 6), BRONZE_DARK]]);
  glow(bell, fissure([[0.06, -0.08, 0.2], [0.14, -0.26, 0.24], [0.02, -0.42, 0.31], [0.12, -0.56, 0.32], [0.04, -0.72, 0.42]], 0.032, GLOW_HOT));

  // Đầu: mặt hộ pháp, mày chau, búi tóc
  attach(head, [
    [egg(0.46, 1, 1.05, 0.95, 0, 0.36, 0, 14, 9), CLAY], [box(0.8, 0.24, 0.6, 0, 0.02, 0.08), CLAY_DARK],
    [box(0.13, 0.22, 0.2, 0, 0.32, 0.46), CLAY], ...[-1, 1].map(side => [egg(0.13, 0.6, 1.3, 0.8, side * 0.47, 0.32, 0, 7, 5), CLAY] as Part),
    ...[-0.18, 0.18].map(x => [new THREE.ConeGeometry(0.05, 0.16, 5).rotateX(Math.PI).translate(x, 0.06, 0.44), GLAZE_LIGHT] as Part),
  ]);
  glow(head, [
    ...[-1, 1].map(side => [box(0.19, 0.075, 0.06, 0, 0, 0).rotateZ(side * 0.3).translate(side * 0.19, 0.4, 0.42), GLOW_HOT] as Part), [box(0.34, 0.07, 0.05, 0, 0.12, 0.43), GLOW],
    ...fissure([[0.05, 0.78, 0.2], [0.17, 0.62, 0.38], [0.08, 0.52, 0.44]], 0.03, GLOW),
  ]);
  plate(head, [
    [new THREE.SphereGeometry(0.52, 14, 6, 0, Math.PI * 2, 0, 1.25).scale(1, 1.05, 0.98).translate(0, 0.38, -0.02), GLAZE],
    [new THREE.TorusGeometry(0.5, 0.06, 5, 16).rotateX(Math.PI / 2 - 0.12).translate(0, 0.55, 0), GLAZE_DARK], [new THREE.CylinderGeometry(0.17, 0.22, 0.2, 9).translate(0, 0.95, -0.02), BRONZE], [egg(0.2, 1, 0.9, 1, 0, 1.1, -0.02, 9, 6), GLAZE_DARK],
    ...[-1, 1].map(side => [box(0.36, 0.11, 0.14, 0, 0, 0).rotateZ(side * 0.38).translate(side * 0.2, 0.52, 0.44), GLAZE_DARK] as Part),
    ...[-1, 1].map(side => [box(0.1, 0.5, 0.34, side * 0.51, 0.28, -0.06), GLAZE] as Part),
  ]);

  // Hai tay lệch cỡ: size nhân vào mọi bề dày
  for (const [upper, fore, size, long] of [[armL, foreL, 0.78, 0.86], [armR, foreR, 1.12, 0.95]] as const) {
    attach(upper, [[limb(0.26 * size, 0.3 * size, long), CLAY], [egg(0.31 * size, 1, 1, 1, 0, -long, 0, 9, 6), CLAY_DARK]]);
    const fist = 0.5 * size;
    attach(fore, [
      [limb(0.28 * size, 0.4 * size, 0.82), CLAY], [new THREE.BoxGeometry(fist * 1.7, fist * 1.45, fist * 1.75, 2, 2, 2).translate(0, -0.82 - fist * 0.55, 0.04), CLAY_DARK],
      ...[-0.55, -0.18, 0.18, 0.55].map(x => [box(fist * 0.34, fist * 0.9, fist * 0.32, x * fist * 1.05, -0.86 - fist * 0.62, fist * 0.98), CLAY] as Part),
    ]);
    glow(fore, fissure([[0.05, -0.2, 0.33 * size], [-0.08, -0.45, 0.38 * size], [0.08, -0.66, 0.42 * size]], 0.035, GLOW));
    plate(fore, [[new THREE.CylinderGeometry(0.42 * size, 0.54 * size, 0.58, 10, 1, true).translate(0, -0.42, 0), GLAZE], ...[-0.14, -0.7].map((y, i) => [new THREE.TorusGeometry((i ? 0.53 : 0.43) * size, 0.05, 4, 12).rotateX(Math.PI / 2).translate(0, y, 0), i ? BRONZE_DARK : GLAZE_DARK] as Part)]);
  }

  const { material, looks } = foeMaterial();
  material.side = THREE.DoubleSide;
  skinPieces(group, bones, pieces, material, skinLine({ color: "#1c1216" }));
  group.name = "Hộ Vệ Chuông Vỡ";
  return { group, joints: { root, hips, torso, head, bell, armL, foreL, armR, foreR, legL, legR }, shell, cracks, look: looks[0] };
}
