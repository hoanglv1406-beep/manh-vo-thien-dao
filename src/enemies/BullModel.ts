import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PILLAR } from "../data/bull";
import { COLORS } from "../data/world";
import { limb, skinLine, skinPieces, type Part, type RigPiece } from "../player/HeroRig";
import { paint } from "../world/Batch";
import { CRACK_PARTS, fissure, split, type Spot } from "./BossModel";
import { fadeable, patch } from "../world/toon";
import { foeMaterial } from "./FoeModel";

const HIDE = "#6d6675", HIDE_DARK = "#544d5c", BELLY = "#8d8189", MUZZLE = "#c9b2a6", HORN = "#453c48", HORN_RING = "#cdb88a", HOOF = "#33292f";
const CRUST = "#94724e", CRUST_DARK = "#77593d", CRUST_LIGHT = "#b08f63", WET = "#3a2a28", WET_LIGHT = "#54403a", REED = "#7f9a4a", MOSS = "#6f8f46";
const GLOW = "#ff9a3c", GLOW_HOT = "#ffe9a8", PETAL = "#f39ab8", PETAL_LIGHT = "#ffd3e0", LEAF = "#5fae5a";

export type BullJoint = "root" | "body" | "neck" | "head" | "jaw" | "earL" | "earR" | "tail" | "tuft" | "legFL" | "shinFL" | "legFR" | "shinFR" | "legBL" | "shinBL" | "legBR" | "shinBR";
export interface BullModel {
  group: THREE.Group;
  joints: Record<BullJoint, THREE.Bone>;
  /** Vỏ bùn khô, mất ở giai đoạn 2. */
  shell: THREE.Bone[];
  /** Bùn đen còn ướt, chỉ trôi đi khi trâu tỉnh. */
  mud: THREE.Bone[];
  /** Vòng sen đội khi đã tỉnh. */
  lotus: THREE.Bone;
  cracks: THREE.Bone[];
  pillars: THREE.Bone[];
  /** Bánh xe và tấm chắn của hai cửa nước. */
  sluices: { wheel: THREE.Bone; gate: THREE.Bone; lamp: THREE.Bone }[];
  look: THREE.Vector4;
  /** Độ rõ của từng món quanh sân, để không che người chơi: ô 0 là trâu (luôn 1), rồi bốn cột, rồi hai cửa nước. */
  seen: number[];
  /** Nhìn từ dưới ruộng lên thì chỉ vẽ cột đá và cửa nước, trâu nằm khuất sau mép đầm. */
  brief(on: boolean): void;
}

/** Khớp vai và hông cao chừng này mét. */
export const LEG = 1.36;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const egg = (rx: number, ry: number, rz: number, x: number, y: number, z: number, wide = 12, tall = 8) => new THREE.SphereGeometry(1, wide, tall).scale(rx, ry, rz).translate(x, y, z);
/** Ống thon dần đi qua các điểm. */
const taper = (points: Spot[], from: number, to: number, parts: number, sides: number, color: string, ring?: string): Part[] => {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point))), up = new THREE.Vector3(0, 1, 0);
  return Array.from({ length: parts }, (_, i) => {
    const a = curve.getPoint(i / parts), b = curve.getPoint((i + 1) / parts), along = b.clone().sub(a), long = along.length(), low = from + ((to - from) * i) / parts, high = from + ((to - from) * (i + 1)) / parts;
    return [new THREE.CylinderGeometry(high, low * (ring && i % 2 ? 1.12 : 1), long * 1.06, sides).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, along.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), ring && i % 2 ? ring : color];
  });
};
/** Mảng bùn khô: khối đá dẹt áp vào mặt thân. */
const clod = (angle: number, z: number, size: number, color: string, wide = 1): Part => {
  // Thân là khối bầu dục, đo góc quanh trục dài: 0 là đỉnh lưng.
  const lean = Math.sqrt(Math.max(0.2, 1 - (z / 1.75) ** 2)), x = Math.sin(angle) * 0.98 * lean, y = 0.04 + Math.cos(angle) * 0.94 * lean;
  return [new THREE.DodecahedronGeometry(size, 0).scale(wide, 0.36, 1.1).rotateZ(-angle).translate(x, y, z), color];
};

/**
 * Trâu Bùn Ngàn Năm: trâu nước già, sừng cong hình lưỡi liềm có khắc vòng, lưng đóng vỏ bùn mọc lau.
 * Dài khoảng 4 m, mặt nhìn về +z. Trâu, bốn cột đá và hai cửa nước là một mesh có xương: thân, viền, bóng.
 */
/** Mỗi món quanh sân có độ rõ riêng, tan theo lưới chấm như mọi vật che người chơi. Viền tan trước vật. */
const veiled = <T extends THREE.Material>(material: T, seen: number[], line = false) => patch(material, `món quanh sân ${line}`, shader => {
  shader.uniforms.yardSeen = { value: seen };
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nattribute float veil;\nuniform float yardSeen[${seen.length}];\nvarying float vSeen;`)
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSeen = yardSeen[int(veil + 0.5)];");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vSeen;")
    .replace("#include <clipping_planes_fragment>", /* glsl */ `
      #include <clipping_planes_fragment>
      float yardKeep = ${line ? "smoothstep(0.8, 1.0, vSeen)" : "vSeen"};
      if (yardKeep < 0.999 && yardKeep <= fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;`);
});

export function createBull(posts: { pillars: readonly { at: THREE.Vector3 }[]; sluices: readonly { at: THREE.Vector3; turn: number }[] }): BullModel {
  const group = new THREE.Group(), bones: THREE.Bone[] = [], pieces: RigPiece[] = [];
  const joint = (parent: THREE.Object3D, x: number, y: number, z: number, turn = 0) => {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    bone.rotation.y = turn;
    parent.add(bone);
    bones.push(bone);
    return bone;
  };
  /** owner 0 là trâu, 1 là đồ quanh sân: hai bộ màu nháy riêng. */
  const attach = (bone: THREE.Bone, parts: Part[], { ember = 0, outline = true, owner = 0, veil = 0 } = {}) => {
    const geometry = mergeGeometries(parts.map(([shape, color]) => paint(shape, color))), { count } = geometry.getAttribute("position");
    geometry.setAttribute("owner", new THREE.BufferAttribute(new Float32Array(count).fill(owner), 1));
    geometry.setAttribute("ember", new THREE.BufferAttribute(new Float32Array(count).fill(ember), 1));
    geometry.setAttribute("veil", new THREE.BufferAttribute(new Float32Array(count).fill(veil), 1));
    pieces.push({ bone, geometry, outline });
  };
  const glow = (bone: THREE.Bone, parts: Part[]) => attach(bone, parts, { ember: 1, outline: false });
  const shell: THREE.Bone[] = [], mud: THREE.Bone[] = [];
  const layer = (list: THREE.Bone[], parent: THREE.Bone, parts: Part[]) => { const bone = joint(parent, 0, 0, 0); list.push(bone); attach(bone, parts); };

  const root = joint(group, 0, 0, 0), body = joint(root, 0, 1.6, 0), neck = joint(body, 0, 0.22, 1.25), head = joint(neck, 0, 0.12, 0.72), jaw = joint(head, 0, -0.14, 0.3);
  const earL = joint(head, 0.38, 0.1, 0), earR = joint(head, -0.38, 0.1, 0), tail = joint(body, 0, 0.42, -1.62), tuft = joint(tail, 0, -0.72, 0);

  // Thân: bầu bụng, u vai, mông
  attach(body, [
    [egg(0.98, 0.92, 1.62, 0, 0, 0, 16, 11), HIDE], [egg(0.82, 0.72, 0.86, 0, 0.36, 0.72, 13, 8), HIDE], [egg(0.86, 0.8, 0.8, 0, 0.12, -0.95, 13, 8), HIDE],
    [egg(0.8, 0.56, 1.25, 0, -0.44, 0.02, 12, 7), BELLY],
  ]);
  attach(neck, [[egg(0.56, 0.66, 0.82, 0, -0.04, 0.12, 12, 8), HIDE], [egg(0.4, 0.34, 0.56, 0, -0.44, 0.18, 9, 6), HIDE_DARK]]);
  // Đầu: trán rộng, mõm dài, sừng lưỡi liềm quặp về sau rồi vểnh lên
  attach(head, [
    [egg(0.42, 0.4, 0.5, 0, 0.08, 0.08, 12, 8), HIDE], [egg(0.32, 0.3, 0.46, 0, -0.06, 0.5, 11, 7), HIDE], [egg(0.33, 0.24, 0.24, 0, -0.1, 0.82, 11, 7), MUZZLE],
    ...[-1, 1].flatMap(side => [
      [egg(0.055, 0.065, 0.05, side * 0.13, -0.04, 1.02, 6, 4), HOOF], [box(0.24, 0.08, 0.16, 0, 0, 0).rotateZ(side * -0.35).translate(side * 0.3, 0.27, 0.32), HIDE_DARK],
      ...taper([[side * 0.26, 0.34, 0.02], [side * 0.78, 0.42, -0.12], [side * 1.28, 0.62, -0.42], [side * 1.42, 1.02, -0.62], [side * 1.2, 1.38, -0.62]], 0.2, 0.035, 9, 8, HORN, HORN_RING),
    ] as Part[]),
    [box(0.62, 0.2, 0.34, 0, 0.36, 0), HORN],
  ]);
  // Mắt: rực lên khi còn dữ, tắt đi thành mắt đen hiền
  attach(head, [-1, 1].map(side => [egg(0.05, 0.075, 0.09, side * 0.36, 0.16, 0.34, 8, 6), GLOW_HOT] as Part), { ember: 2, outline: false });
  attach(jaw, [[egg(0.26, 0.13, 0.34, 0, -0.1, 0.34, 9, 6), MUZZLE], [egg(0.2, 0.16, 0.3, 0, -0.08, 0, 8, 5), HIDE_DARK]]);
  for (const [ear, side] of [[earL, 1], [earR, -1]] as const) attach(ear, [[egg(0.3, 0.05, 0.15, side * 0.26, -0.04, 0, 9, 5), HIDE_DARK], [egg(0.2, 0.03, 0.09, side * 0.26, -0.025, 0.05, 7, 4), MUZZLE]]);
  attach(tail, [[limb(0.075, 0.045, 0.76), HIDE_DARK]]);
  attach(tuft, [[egg(0.1, 0.24, 0.1, 0, -0.14, 0, 7, 6), HORN]]);
  const legs = ([["FL", 0.56, 0.98], ["FR", -0.56, 0.98], ["BL", 0.56, -1.02], ["BR", -0.56, -1.02]] as const).map(([name, x, z]) => {
    const front = z > 0, leg = joint(root, x, LEG, z), shin = joint(leg, 0, -0.64, front ? 0.02 : -0.06);
    attach(leg, [[limb(front ? 0.31 : 0.38, 0.2, 0.72, 0.1), HIDE], [egg(0.2, 0.17, 0.2, 0, -0.63, 0, 7, 5), HIDE_DARK]]);
    attach(shin, [[limb(0.18, 0.15, 0.56), HIDE_DARK], [new THREE.CylinderGeometry(0.17, 0.23, 0.2, 9).translate(0, -0.62, 0.03), HOOF]]);
    layer(shell, shin, [[new THREE.CylinderGeometry(0.24, 0.29, 0.34, 7).translate(0, -0.22, 0), front ? CRUST : CRUST_DARK]]);
    layer(mud, leg, [[new THREE.CylinderGeometry(0.29, 0.25, 0.3, 8, 1).translate(0, -0.4, 0), WET]]);
    return [[`leg${name}`, leg], [`shin${name}`, shin]] as const;
  }).flat();

  // Bùn đen ướt: chảy dài hai bên sườn, bết trên trán. Còn tới khi trâu tỉnh.
  layer(mud, body, [
    [egg(1.03, 0.5, 1.36, 0, 0.52, -0.1, 14, 6), WET],
    ...[-1, 1].flatMap(side => [-1.05, -0.62, -0.2, 0.24, 0.66, 1.04].map((z, i) => [egg(0.1, 0.4 + ((i * 7 + (side > 0 ? 3 : 0)) % 4) * 0.09, 0.25, side * 0.93 * Math.sqrt(1 - (z / 1.85) ** 2), 0.04 - ((i * 5) % 3) * 0.08, z, 7, 6), i % 2 ? WET : WET_LIGHT] as Part)),
  ]);
  layer(mud, head, [[egg(0.4, 0.17, 0.42, 0, 0.36, 0.14, 10, 5), WET], ...[-0.16, 0.06, 0.22].map((x, i) => [egg(0.07, 0.17 + i * 0.03, 0.05, x, 0.17 - i * 0.02, 0.5, 6, 5), WET_LIGHT] as Part)]);
  // Vân rực nằm trên lớp bùn ướt
  const veins = joint(body, 0, 0, 0), over = (angle: number, z: number, lift = 1.05): Spot => { const lean = Math.sqrt(Math.max(0.1, 1 - (z / 1.72) ** 2)) * lift; return [Math.sin(angle) * lean, 0.06 + Math.cos(angle) * 0.98 * lean, z]; };
  mud.push(veins);
  glow(veins, [-1, 1].flatMap(side => [
    ...fissure([over(side * 1, -1), over(side * 1.35, -0.7), over(side * 1.05, -0.35), over(side * 1.4, 0)], 0.045, GLOW), ...fissure([over(side * 0.9, 0.35), over(side * 1.3, 0.6), over(side * 1, 0.95)], 0.045, GLOW),
    ...fissure([over(side * 1.7, -0.5), over(side * 1.9, -0.15), over(side * 1.65, 0.3)], 0.035, GLOW),
  ]));

  // Vỏ bùn khô: mảng nứt nẻ trên lưng, mọc lau và rêu; mặt nạ bùn trên trán
  const clods: Part[] = [];
  for (let row = 0; row < 5; row += 1) for (let i = -2; i <= 2; i += 1) clods.push(clod(i * 0.52 + (row % 2) * 0.2 - 0.1, -1.2 + row * 0.56, 0.36 + ((row * 3 + i + 2) % 3) * 0.05, [CRUST, CRUST_DARK, CRUST_LIGHT][(row + i + 2) % 3], 1.15));
  layer(shell, body, clods);
  const reeds: Part[] = [];
  for (let i = 0; i < 9; i += 1) { const x = ((i * 5) % 9) / 9 - 0.44, z = -0.95 + (i % 5) * 0.4, tall = 0.42 + ((i * 7) % 5) * 0.08; reeds.push([new THREE.ConeGeometry(0.035, tall, 4).rotateZ(-x * 0.7).rotateX((i % 3 - 1) * 0.2).translate(x, 1.12 + tall / 2, z), i % 3 ? REED : MOSS]); }
  reeds.push([egg(0.3, 0.09, 0.36, 0.2, 1.16, -0.4, 8, 5), MOSS], [egg(0.24, 0.08, 0.26, -0.3, 1.13, 0.3, 8, 5), MOSS]);
  layer(shell, body, reeds);
  layer(shell, neck, [-1, 0, 1].map(i => [new THREE.DodecahedronGeometry(0.34, 0).scale(1.1, 0.4, 1.1).rotateZ(-i * 0.8).translate(i * 0.42, 0.56 - Math.abs(i) * 0.2, 0.05), i ? CRUST_DARK : CRUST] as Part));
  layer(shell, head, [[new THREE.DodecahedronGeometry(0.36, 0).scale(1, 0.42, 1.05).rotateX(0.4).translate(0, 0.42, 0.26), CRUST_LIGHT], [new THREE.DodecahedronGeometry(0.2, 0).scale(1, 0.4, 1.2).rotateX(0.25).translate(0, 0.2, 0.62), CRUST]]);

  // Ba vết nứt trên vỏ, vết nào cũng thấy được từ cả hai sườn
  const lines: Spot[][][] = [
    [[over(0.35, -1.25, 1.15), over(0.75, -1, 1.17), over(0.55, -0.7, 1.17), over(1.05, -0.5, 1.17)], [over(-0.35, -1.25, 1.15), over(-0.7, -0.95, 1.17), over(-0.6, -0.65, 1.17), over(-1.05, -0.45, 1.17)]],
    [[over(0.2, -0.3, 1.17), over(0.65, -0.1, 1.17), over(0.5, 0.25, 1.17), over(1.05, 0.4, 1.17)], [over(-0.25, -0.25, 1.17), over(-0.6, 0.02, 1.17), over(-0.5, 0.3, 1.17), over(-1.05, 0.42, 1.17)]],
    [[over(0.25, 0.7, 1.18), over(0.7, 0.8, 1.18), over(0.55, 1.05, 1.2), over(1, 1.15, 1.2)], [over(-0.25, 0.72, 1.18), over(-0.65, 0.85, 1.18), over(-0.55, 1.05, 1.2), over(-1, 1.18, 1.2)]],
  ];
  const cracks = lines.flatMap(each => {
    const cut = each.map(points => split(points, CRACK_PARTS));
    return Array.from({ length: CRACK_PARTS }, (_, part) => { const bone = joint(body, 0, 0, 0); glow(bone, cut.flatMap(parts => fissure(parts[part], 0.055, "#ffc93a"))); return bone; });
  });

  // Vòng sen quanh gốc sừng
  const lotus = joint(head, 0, 0.44, 0.04), wreath: Part[] = [];
  for (const [x, z, size] of [[0, 0.2, 1], [-0.3, 0.1, 0.72], [0.3, 0.1, 0.72]]) {
    wreath.push([new THREE.CylinderGeometry(0.2 * size, 0.14 * size, 0.03, 9).translate(x, 0, z), LEAF], [egg(0.05 * size, 0.05 * size, 0.05 * size, x, 0.08, z, 6, 4), "#f2c14e"]);
    for (let i = 0; i < 6; i += 1) wreath.push([egg(0.055 * size, 0.13 * size, 0.03 * size, 0, 0.1 * size, 0, 6, 4).rotateX(0.62).rotateY(i * 1.047).translate(x + Math.sin(i * 1.047) * 0.08 * size, 0.03, z + Math.cos(i * 1.047) * 0.08 * size), i % 2 ? PETAL : PETAL_LIGHT]);
  }
  attach(lotus, wreath);

  // Cột đá: ba khúc chồng, vòng khắc sóng nước ở giữa, chóp rêu
  const pillars = posts.pillars.map(({ at }, i) => {
    const bone = joint(group, at.x, at.y, at.z, i * 0.7), { radius: r, height: h } = PILLAR;
    attach(bone, [
      [new THREE.CylinderGeometry(r, r * 1.14, h * 0.36, 8).translate(0, h * 0.13, 0), COLORS.rock[1]], [new THREE.CylinderGeometry(r * 0.9, r * 0.98, h * 0.32, 8).rotateY(0.35).translate(0, h * 0.46, 0), COLORS.rock[0]],
      [new THREE.CylinderGeometry(r * 0.96, r * 0.92, h * 0.3, 8).rotateY(0.1).translate(0, h * 0.77, 0), COLORS.rock[2]], [new THREE.CylinderGeometry(r * 0.72, r * 0.98, h * 0.12, 8).translate(0, h * 0.96, 0), MOSS],
      [new THREE.TorusGeometry(r * 0.94, 0.07, 4, 10).rotateX(Math.PI / 2).translate(0, h * 0.62, 0), CRUST_LIGHT], [new THREE.TorusGeometry(r * 1, 0.06, 4, 10).rotateX(Math.PI / 2).translate(0, h * 0.31, 0), CRUST_LIGHT],
      ...[0, 1, 2, 3].map(k => [new THREE.TorusGeometry(0.15, 0.045, 3, 7, 4.6).translate(0, h * 0.77, r * 0.96).rotateY(k * 1.571 + 0.1), HORN_RING] as Part),
    ], { owner: 1, veil: 1 + i });
    return bone;
  });

  // Cửa nước: khung gỗ lim, tấm chắn kéo lên, bánh xe, đèn sáng khi cần quay
  const sluices = posts.sluices.map(({ at, turn }, i) => {
    const veil = 1 + posts.pillars.length + i;
    const frame = joint(group, at.x, at.y, at.z, turn), gate = joint(frame, 0, 0, -0.25), wheel = joint(frame, 0, 1.2, 0.26), lamp = joint(frame, 0, 2.5, 0);
    attach(frame, [
      [box(2, 0.34, 1, 0, 0.06, -0.2), COLORS.rock[1]], ...[-1, 1].map(side => [box(0.26, 2.5, 0.3, side * 0.86, 1.2, -0.2), "#7a4630"] as Part), [box(2.2, 0.24, 0.36, 0, 2.3, -0.2), "#8d5338"],
      [box(1.9, 0.16, 0.2, 0, 1.2, 0.02), COLORS.woodDark],
    ], { owner: 1, veil });
    attach(gate, [[box(1.46, 1.95, 0.12, 0, 1.2, 0), COLORS.wood], ...[-0.42, 0, 0.42].map(x => [box(0.08, 1.95, 0.05, x, 1.2, 0.08), COLORS.woodDark] as Part)], { owner: 1, veil });
    attach(wheel, [
      [new THREE.TorusGeometry(0.44, 0.05, 5, 14), COLORS.woodLight], ...[0, 1, 2].map(k => [box(1.08, 0.06, 0.06, 0, 0, 0).rotateZ((k * Math.PI) / 3), COLORS.wood] as Part), [new THREE.CylinderGeometry(0.08, 0.08, 0.34, 7).rotateX(Math.PI / 2).translate(0, 0, -0.08), COLORS.woodDark],
      ...[0, 1, 2, 3, 4, 5].map(k => [new THREE.CylinderGeometry(0.035, 0.035, 0.18, 5).rotateX(Math.PI / 2).translate(Math.cos((k * Math.PI) / 3) * 0.52, Math.sin((k * Math.PI) / 3) * 0.52, 0.04), COLORS.cloth[1]] as Part),
    ], { owner: 1, veil });
    attach(lamp, [[box(0.34, 0.06, 0.34, 0, 0.42, 0), COLORS.woodDark], [new THREE.CylinderGeometry(0.03, 0.03, 0.2, 5).translate(0, 0.52, 0), COLORS.woodDark]], { owner: 1, veil });
    attach(lamp, [[egg(0.17, 0.2, 0.17, 0, 0.2, 0, 9, 6), "#7ff0dc"]], { ember: 1, owner: 1, veil, outline: false });
    return { wheel, gate, lamp };
  });

  // Đồ quanh sân đứng đầu danh sách, để vẽ riêng được bằng drawRange.
  const yard = (bone: THREE.Bone) => (pillars.includes(bone) || sluices.some(({ wheel, gate, lamp }) => [wheel, gate, lamp, wheel.parent].includes(bone)) ? 0 : 1);
  pieces.sort((a, b) => yard(a.bone) - yard(b.bone));
  const { material, looks } = foeMaterial();
  material.side = THREE.DoubleSide;
  const seen = Array.from({ length: 1 + posts.pillars.length + posts.sluices.length }, () => 1);
  // Trâu to, chạy vượt qua là đứng chắn giữa camera và người chơi: cũng khoét lỗ nhìn xuyên như nhà, cây.
  const [skin] = skinPieces(group, bones, pieces, fadeable(veiled(material, seen)), fadeable(veiled(skinLine({ color: "#1c1216" }), seen, true), { line: true }));
  const near = pieces.filter(({ bone }) => !yard(bone)).reduce((sum, { geometry }) => sum + (geometry.index?.count ?? geometry.getAttribute("position").count), 0);
  group.name = "Trâu Bùn Ngàn Năm";
  // Đồ quanh sân không nháy theo trâu; đèn luôn sáng, ẩn hiện bằng cỡ xương.
  looks[1].set(0, 0.55, 0, 0);
  return { group, joints: { root, body, neck, head, jaw, earL, earR, tail, tuft, ...Object.fromEntries(legs) } as Record<BullJoint, THREE.Bone>, shell, mud, lotus, cracks, pillars, sluices, look: looks[0], seen, brief: on => skin.geometry.setDrawRange(0, on ? near : Infinity) };
}
