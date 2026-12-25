import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { FoeKind } from "../data/enemies";
import { limb, lock, skinLine, skinPieces, stick, type Part, type RigPiece } from "../player/HeroRig";
import { paint } from "../world/Batch";
import { DOLL, strawDoll } from "../world/terraces/strawDoll";
import { patch, toon } from "../world/toon";

const STRAW = "#e3bf6b", STRAW_BURNT = "#9a7440", CHAR = "#2d2527", CHAR_LIGHT = "#4a3d3f", RAG = "#6b4a66", RAG_DARK = "#54394f", ROPE = "#8f7a55", IRON = "#8b8f98", EMBER = "#ff8a3a", EMBER_HOT = "#ffd27a";
/** Mỗi trại nhiều nhất chừng này con, vì trạng thái được gửi qua một mảng uniform. */
const MOST = 6;

export interface FoeBones { root: THREE.Bone; body: THREE.Bone; head: THREE.Bone; armL: THREE.Bone; armR: THREE.Bone; tail: THREE.Bone }

/**
 * Vật liệu của địch và trùm. Mỗi con một ô trong looks, đỉnh thuộc con nào thì mang số owner của con đó.
 * x: chớp trắng khi trúng đòn, y: độ rực của than, quá 0,5 thì lan ra cả thân để báo hiệu, z: phủ sương, w: đang cháy.
 */
export function foeMaterial() {
  const looks = Array.from({ length: MOST }, () => new THREE.Vector4());
  const material = patch(toon({ vertexColors: true }), "địch", shader => {
    shader.uniforms.foeLook = { value: looks };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute float owner;\nattribute float ember;\nuniform vec4 foeLook[${MOST}];\nvarying vec4 vLook;\nvarying float vEmber;`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLook = foeLook[int(owner + 0.5)];\nvEmber = ember;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vLook;\nvarying float vEmber;")
      .replace("#include <opaque_fragment>", /* glsl */ `
        // ember = 2: mắt bù nhìn giả, tắt thì sẫm như cúc áo
        vec3 lit = vEmber > 1.5 ? mix(vec3(0.03, 0.02, 0.024), diffuseColor.rgb * 1.2, clamp(vLook.y * 1.6, 0.0, 1.0)) : diffuseColor.rgb * (0.45 + 1.1 * vLook.y);
        outgoingLight = mix(outgoingLight, lit, min(vEmber, 1.0));
        outgoingLight = mix(outgoingLight, vec3(1.0, 0.32, 0.08), max(0.0, vLook.y - 0.5) * 0.62 * (1.0 - min(vEmber, 1.0)));
        outgoingLight = mix(outgoingLight, vec3(0.66, 0.86, 1.0), vLook.z * 0.4);
        outgoingLight = mix(outgoingLight, vec3(1.0, 0.5, 0.15), vLook.w * 0.35);
        outgoingLight = mix(outgoingLight, vec3(1.0, 0.97, 0.9), vLook.x * 0.85);
        #include <opaque_fragment>`);
  });
  return { material, looks };
}

/** Mọi địch của một trại là một mesh có xương: thêm con nào cũng vẫn 3 lệnh vẽ (thân, viền, bóng). */
export function createFoes(kinds: readonly FoeKind[]) {
  if (kinds.length > MOST) throw new Error(`Một trại nhiều nhất ${MOST} con`);
  const group = new THREE.Group(), bones: THREE.Bone[] = [], pieces: RigPiece[] = [];
  const { material: body, looks } = foeMaterial();

  const foes = kinds.map((kind, owner): FoeBones => {
    const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const bone = new THREE.Bone();
      bone.position.set(x, y, z);
      parent.add(bone);
      bones.push(bone);
      return bone;
    };
    const attach = (bone: THREE.Bone, parts: Part[], { ember = 0, outline = true } = {}) => {
      const geometry = mergeGeometries(parts.map(([shape, color]) => paint(shape, color))), { count } = geometry.getAttribute("position");
      geometry.setAttribute("owner", new THREE.BufferAttribute(new Float32Array(count).fill(owner), 1));
      geometry.setAttribute("ember", new THREE.BufferAttribute(new Float32Array(count).fill(ember), 1));
      pieces.push({ bone, geometry, outline });
    };
    return BUILDS[kind](group, joint, attach);
  });
  const meshes = skinPieces(group, bones, pieces, body, skinLine({ color: "#1c1216" }));
  return { group, foes, looks, meshes };
}

type Joint = (parent: THREE.Object3D, x: number, y: number, z: number) => THREE.Bone;
type Attach = (bone: THREE.Bone, parts: Part[], options?: { ember?: number; outline?: boolean }) => void;

const tuft = (x: number, y: number, z: number, size: number, rx: number, rz: number): THREE.BufferGeometry => new THREE.ConeGeometry(size * 0.42, size, 4, 1, true).rotateX(rx).rotateZ(rz).translate(x, y, z);

/** Bù Nhìn Tro: bù nhìn rơm cháy xém, nhảy trên một chân cọc tre, tay phải cầm liềm. */
function scarecrow(group: THREE.Group, joint: Joint, attach: Attach): FoeBones {
  const root = joint(group, 0, 0, 0), body = joint(root, 0, 0.72, 0), head = joint(body, 0, 0.66, 0);
  const armL = joint(body, 0.24, 0.5, 0), armR = joint(body, -0.24, 0.5, 0), tail = joint(body, 0, 0, 0);
  attach(tail, [
    [limb(0.045, 0.036, 0.74, 0.02), CHAR_LIGHT], [new THREE.CylinderGeometry(0.052, 0.052, 0.04, 6).translate(0, -0.3, 0), ROPE],
    [new THREE.ConeGeometry(0.11, 0.2, 7).translate(0, -0.61, 0), STRAW_BURNT],
  ]);
  attach(body, [
    [new THREE.CylinderGeometry(0.25, 0.19, 0.5, 9).scale(1, 1, 0.8).translate(0, 0.33, 0), RAG],
    [new THREE.CylinderGeometry(0.2, 0.31, 0.24, 9, 1, true).scale(1, 1, 0.85).translate(0, 0.02, 0), RAG_DARK],
    [new THREE.CylinderGeometry(0.205, 0.205, 0.05, 9).scale(1, 1, 0.84).translate(0, 0.12, 0), ROPE],
    [stick(0.034, 0.72).rotateZ(Math.PI / 2).translate(0, 0.5, 0), CHAR],
    // Rơm thò ra ở vạt áo và cổ
    ...Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2; return [tuft(Math.sin(a) * 0.2, -0.13, Math.cos(a) * 0.17, 0.2, Math.PI + Math.cos(a) * 0.3, -Math.sin(a) * 0.3), i % 2 ? STRAW : STRAW_BURNT] as Part; }),
    ...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return [tuft(Math.sin(a) * 0.13, 0.61, Math.cos(a) * 0.11, 0.15, Math.cos(a) * 1.1, -Math.sin(a) * 1.1), i % 2 ? STRAW_BURNT : STRAW] as Part; }),
  ]);
  // Vết nứt than hồng trên ngực
  attach(body, [
    [new THREE.BoxGeometry(0.03, 0.2, 0.02).rotateZ(0.5).translate(0.05, 0.36, 0.187), EMBER], [new THREE.BoxGeometry(0.026, 0.13, 0.02).rotateZ(-0.6).translate(0.0, 0.27, 0.178), EMBER],
    [new THREE.BoxGeometry(0.022, 0.09, 0.02).rotateZ(-0.9).translate(0.1, 0.42, 0.183), EMBER_HOT],
  ], { ember: 1, outline: false });
  attach(head, [
    [new THREE.SphereGeometry(0.21, 10, 6).scale(1, 0.95, 0.94).translate(0, 0.17, 0), "#d8b878"],
    [new THREE.TorusGeometry(0.115, 0.024, 3, 8).rotateX(Math.PI / 2).translate(0, 0.005, 0), ROPE],
    // Nón rách, cháy vành
    [new THREE.ConeGeometry(0.4, 0.27, 11, 1, false, 0.5, Math.PI * 1.8).rotateX(-0.12).rotateZ(0.1).translate(0.01, 0.4, -0.01), CHAR_LIGHT],
    [new THREE.ConeGeometry(0.22, 0.16, 9).rotateX(-0.12).rotateZ(0.1).translate(0.005, 0.462, -0.018), CHAR],
  ]);
  attach(head, [
    ...[-1, 1].map(side => [new THREE.BoxGeometry(0.085, 0.042, 0.03).rotateZ(side * 0.42).translate(side * 0.082, 0.2, 0.183), EMBER_HOT] as Part),
    ...[-0.075, -0.025, 0.025, 0.075].map((x, i) => [new THREE.BoxGeometry(0.03, 0.02 + (i % 2) * 0.022, 0.02).translate(x, 0.082, 0.186 - Math.abs(x) * 0.25), EMBER] as Part),
  ], { ember: 1, outline: false });
  for (const [arm, side] of [[armL, 1], [armR, -1]] as const) {
    attach(arm, [
      [limb(0.062, 0.088, 0.34), RAG], [limb(0.03, 0.03, 0.44), CHAR],
      ...[0, 1, 2, 3].map(i => [tuft(Math.sin(i * 1.57) * 0.045, -0.41, Math.cos(i * 1.57) * 0.045, 0.17, Math.PI + Math.cos(i * 1.57) * 0.35, -Math.sin(i * 1.57) * 0.35), i % 2 ? STRAW : STRAW_BURNT] as Part),
    ]);
    if (side > 0) continue;
    // Liềm: cán tre và lưỡi cong
    attach(arm, [
      [stick(0.024, 0.62).rotateX(Math.PI / 2).translate(0, -0.44, 0.2), STRAW_BURNT],
      [new THREE.TorusGeometry(0.25, 0.034, 4, 9, Math.PI * 1.05).scale(1, 1, 0.3).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, -0.66, 0.5), IRON],
    ]);
  }
  return { root, body, head, armL, armR, tail };
}

/** Đèn Tro: đèn lồng rách lơ lửng, ruột là than hồng, miệng nhả cầu tro. */
function lantern(group: THREE.Group, joint: Joint, attach: Attach): FoeBones {
  const root = joint(group, 0, 0, 0), body = joint(root, 0, 0.95, 0), head = joint(body, 0, 0.36, 0);
  const armL = joint(body, 0.3, -0.05, 0), armR = joint(body, -0.3, -0.05, 0), tail = joint(body, 0, -0.36, 0);
  attach(body, [
    [new THREE.SphereGeometry(0.4, 12, 7).scale(1, 0.92, 1), RAG_DARK],
    ...[0, 1, 2, 3].map(i => [new THREE.TorusGeometry(0.405, 0.014, 3, 11).scale(1, 0.92, 1).rotateY((i / 4) * Math.PI), CHAR] as Part),
    [new THREE.CylinderGeometry(0.2, 0.22, 0.09, 9).translate(0, -0.35, 0), CHAR],
    // Giấy rách
    [lock([[0.24, 0.16, 0.26], [0.36, 0.08, 0.34], [0.38, -0.1, 0.4]], 0.07, [0, 0, 0]), RAG], [lock([[-0.3, 0.02, -0.24], [-0.42, -0.04, -0.3], [-0.42, -0.22, -0.32]], 0.08, [0, 0, 0]), RAG],
  ]);
  attach(body, [
    // Mắt xếch và miệng răng cưa, than lộ qua chỗ rách
    ...[-1, 1].map(side => [new THREE.SphereGeometry(0.085, 7, 4).scale(1.15, 0.62, 0.4).rotateZ(side * 0.5).rotateY(side * 0.42).translate(side * 0.155, 0.09, 0.355), EMBER_HOT] as Part),
    ...[-2, -1, 0, 1, 2].map(i => [new THREE.ConeGeometry(0.042, 0.1, 4).rotateX(i % 2 ? Math.PI : 0).rotateY(i * 0.2).translate(i * 0.066, -0.1 + (i % 2 ? 0.016 : 0), 0.392 - Math.abs(i) * 0.02), EMBER] as Part),
    [new THREE.SphereGeometry(0.12, 6, 4).scale(1, 1.3, 0.4).rotateY(-1.2).translate(-0.345, 0.05, 0.13), EMBER], [new THREE.SphereGeometry(0.12, 6, 4).scale(0.9, 1.2, 0.4).rotateY(2.7).translate(0.15, 0.02, -0.345), EMBER],
  ], { ember: 1, outline: false });
  attach(head, [
    [new THREE.CylinderGeometry(0.24, 0.21, 0.09, 9), CHAR], [new THREE.CylinderGeometry(0.09, 0.2, 0.1, 9).translate(0, 0.09, 0), CHAR_LIGHT],
    [new THREE.TorusGeometry(0.09, 0.02, 4, 9, Math.PI).translate(0, 0.14, 0), IRON],
  ]);
  for (const [arm, side] of [[armL, 1], [armR, -1]] as const) {
    attach(arm, [[lock([[0, 0, 0], [side * 0.14, -0.12, 0.02], [side * 0.12, -0.42, 0]], 0.05, [0, 0, 0.3]), RAG], [lock([[0, 0.02, 0.05], [side * 0.09, -0.12, 0.08], [side * 0.05, -0.3, 0.08]], 0.036, [0, 0, 0.3]), STRAW_BURNT]]);
  }
  attach(tail, [
    ...[-0.1, 0, 0.1].map((x, i) => [new THREE.ConeGeometry(0.045, 0.34 + (i % 2) * 0.12, 5).translate(x, -0.2 - (i % 2) * 0.06, (i % 2) * 0.05), i % 2 ? RAG : STRAW_BURNT] as Part),
  ]);
  return { root, body, head, armL, armR, tail };
}

/** Bù Nhìn Rơm: đúng khối của bù nhìn giữ ruộng. Mắt và miệng là phần rực: tắt thì thành cúc áo, tỉnh dậy thì cháy lên. */
function strawman(group: THREE.Group, joint: Joint, attach: Attach): FoeBones {
  const root = joint(group, 0, 0, 0), body = joint(root, 0, DOLL.hip, 0), head = joint(body, 0, DOLL.neck, 0), { x, y } = DOLL.shoulder;
  const armL = joint(body, x, y, 0), armR = joint(body, -x, y, 0), tail = joint(body, 0, 0, 0), doll = strawDoll();
  attach(tail, doll.pole);
  attach(body, doll.body);
  attach(head, doll.head);
  attach(head, doll.face.map(([shape], i) => [shape, i < 2 ? EMBER_HOT : EMBER]), { ember: 2, outline: false });
  attach(armL, doll.arm());
  attach(armR, doll.arm());
  return { root, body, head, armL, armR, tail };
}

const MUD = "#6e5340", MUD_LIGHT = "#8d6d52", MUD_DARK = "#4e3a2f", SHELL = "#c9643c", SHELL_DARK = "#9c4629", PALE = "#f3cda4";

/** Cua Giáp Bùn: hai càng to, mai đỏ gạch, phía trước đắp tấm bùn khô. tail là tấm bùn: vỡ thì lộ bụng nhạt. */
function crab(group: THREE.Group, joint: Joint, attach: Attach): FoeBones {
  const root = joint(group, 0, 0, 0), body = joint(root, 0, 0.42, 0), head = joint(body, 0, 0.3, 0.34);
  const armL = joint(body, 0.52, 0.02, 0.3), armR = joint(body, -0.52, 0.02, 0.3), tail = joint(body, 0, 0.02, 0.36);
  attach(body, [
    [new THREE.SphereGeometry(0.62, 12, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1.16, 0.8, 0.86), SHELL],
    [new THREE.SphereGeometry(0.6, 12, 4, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5).scale(1.14, 0.42, 0.84), PALE],
    // Gai hai bên mai
    ...[-1, 1].flatMap(side => [0, 1].map(i => [new THREE.ConeGeometry(0.075, 0.19, 4).rotateZ(-side * 1.35).translate(side * (0.72 - i * 0.05), 0.1, 0.12 - i * 0.26), SHELL_DARK] as Part)),
    // Bùn khô bám trên lưng
    ...([[0.2, 0.44, -0.12, 0.2], [-0.26, 0.38, 0.02, 0.17], [-0.05, 0.43, -0.3, 0.14]] as const).map(([x, y, z, r]) => [new THREE.DodecahedronGeometry(r, 0).scale(1, 0.42, 1).translate(x, y, z), MUD_LIGHT] as Part),
    // Sáu chân gập
    ...[-1, 1].flatMap(side => [0, 1, 2].flatMap(i => {
      const z = 0.12 - i * 0.24, turn = side * (0.25 - i * 0.3);
      return [[new THREE.CylinderGeometry(0.055, 0.045, 0.42, 4).rotateZ(-side * 1.15).rotateY(-turn).translate(side * 0.72, 0.02, z), SHELL_DARK], [new THREE.ConeGeometry(0.05, 0.5, 4).rotateX(Math.PI).rotateZ(side * 0.28).translate(side * 0.95, -0.17, z - i * 0.05), SHELL_DARK]] as Part[];
    })),
  ]);
  attach(head, [
    ...[-1, 1].map(side => [new THREE.CylinderGeometry(0.03, 0.04, 0.26, 5).rotateZ(-side * 0.22).translate(side * 0.15, 0.1, 0), SHELL_DARK] as Part),
    ...[-1, 1].map(side => [new THREE.SphereGeometry(0.075, 7, 5).translate(side * 0.18, 0.26, 0), "#fff1d6"] as Part),
  ]);
  attach(head, [-1, 1].map(side => [new THREE.SphereGeometry(0.044, 6, 4).translate(side * 0.18, 0.26, 0.05), EMBER] as Part), { ember: 1, outline: false });
  // Tấm bùn cong ôm mặt trước, có đường nứt
  attach(tail, [
    [new THREE.CylinderGeometry(0.62, 0.7, 0.52, 9, 1, false, -1.05, 2.1).scale(1.05, 1, 0.62).translate(0, 0.04, -0.16), MUD],
    ...([[-0.34, 0.1, 0.16, 0.2], [0.02, 0.2, 0.27, 0.23], [0.36, 0.06, 0.15, 0.2], [0.18, -0.1, 0.26, 0.17], [-0.17, -0.09, 0.26, 0.18]] as const).map(([x, y, z, r], i) => [new THREE.DodecahedronGeometry(r, 0).scale(1, 0.9, 0.5).rotateY(x * 1.1).translate(x, y, z), i % 2 ? MUD_LIGHT : MUD_DARK] as Part),
  ]);
  for (const [arm, side] of [[armL, 1], [armR, -1]] as const) attach(arm, [
    [new THREE.CylinderGeometry(0.075, 0.095, 0.4, 6).rotateX(Math.PI / 2).rotateY(side * 0.5).translate(side * 0.1, 0, 0.16), SHELL_DARK],
    [new THREE.SphereGeometry(0.23, 8, 5).scale(0.72, 0.95, 1.15).translate(side * 0.17, 0.02, 0.46), SHELL],
    // Hai ngón càng
    [new THREE.ConeGeometry(0.115, 0.44, 5).scale(0.8, 1, 1).rotateX(Math.PI / 2 - 0.32).translate(side * 0.17, 0.14, 0.78), SHELL], [new THREE.ConeGeometry(0.085, 0.36, 5).scale(0.8, 1, 1).rotateX(Math.PI / 2 + 0.28).translate(side * 0.17, -0.09, 0.74), PALE],
  ]);
  return { root, body, head, armL, armR, tail };
}

const BUILDS: Record<FoeKind, (group: THREE.Group, joint: Joint, attach: Attach) => FoeBones> = { scarecrow, lantern, crab, strawman };
