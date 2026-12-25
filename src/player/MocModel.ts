import * as THREE from "three";
import { ball, createRig, LASH, limb, lock, stick, WOOD, WOOD_DARK, type Part } from "./HeroRig";

const SKIN = "#e9bd96", SKIN_WARM = "#d6a07a", HAIR = "#2c3431", HAIR_LIGHT = "#3d4844", ROBE = "#6d8a4c", ROBE_DARK = "#4f683a", INNER = "#efe9d2", STRAW = "#e2c27c", STRAW_DARK = "#c29a55";
const TROUSERS = "#5e5a48", SANDAL = "#6b4a30", CORD = "#8c5a3a", MIST = "#d8f3ff", MIST_DEEP = "#8fcdee", LEAF = "#7fb24e";

/** Trượng gỗ dài 1,7 m dọc theo trục y của bàn tay, đầu cong treo đèn sương. */
const staff = (): Part[] => [
  [new THREE.CylinderGeometry(0.02, 0.026, 1.5, 7), WOOD],
  [new THREE.TorusGeometry(0.1, 0.019, 5, 10, Math.PI * 1.25).rotateZ(-0.7).translate(-0.075, 0.79, 0), WOOD_DARK],
  [stick(0.028, 0.12).translate(0, 0.02, 0), CORD], [stick(0.03, 0.03).translate(0, 0.55, 0), CORD],
  // Đèn sương
  [new THREE.SphereGeometry(0.068, 9, 6).scale(1, 1.15, 1).translate(-0.09, 0.755, 0), MIST],
  [new THREE.CylinderGeometry(0.03, 0.045, 0.03, 7).translate(-0.09, 0.838, 0), MIST_DEEP], [new THREE.CylinderGeometry(0.045, 0.03, 0.03, 7).translate(-0.09, 0.672, 0), MIST_DEEP],
  [lock([[0.02, 0.62, 0], [0.075, 0.66, 0.02], [0.13, 0.63, 0.03]], 0.026, [0, 0, 0]), LEAF],
];

/** Mộc: chàng hái thuốc cao gầy, nón lá, áo xanh rêu, trượng gỗ. */
export function createMoc() {
  const rig = createRig({
    name: "Mộc", thigh: 0.37, shin: 0.43, back: 0.54, shoulder: 0.19, hairSide: [0.176, 0.21, 0.07], nape: [0, 0.09, -0.185], ribbon: [0, 0.08, -0.2], scarf: [-0.05, 0.5, -0.12], scarfLength: 0.24,
    glider: [ROBE, INNER, STRAW],
  }), { attach, eyes, stow } = rig;
  const { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, hairL, hairR, nape, ribbon, scarfA, scarfB, handR } = rig.joints;

  attach(hips, [
    [ball(0.155, 0, 0, 0, 1.02, 0.74, 0.86), TROUSERS],
    // Vạt áo dài quá hông
    [new THREE.CylinderGeometry(0.155, 0.225, 0.36, 12, 1, true).scale(1, 1, 0.8).translate(0, -0.11, 0), ROBE],
    [new THREE.CylinderGeometry(0.226, 0.23, 0.035, 12, 1, true).scale(1, 1, 0.8).translate(0, -0.28, 0), ROBE_DARK],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.163, 0.146, 0.44, 12).scale(1, 1, 0.76).translate(0, 0.26, 0), ROBE],
    [ball(0.166, 0, 0.46, 0, 1.08, 0.42, 0.78), ROBE],
    // Cổ áo vắt chéo
    [new THREE.BoxGeometry(0.045, 0.3, 0.02).rotateZ(0.42).translate(0.035, 0.36, 0.122), INNER], [new THREE.BoxGeometry(0.045, 0.24, 0.02).rotateZ(-0.42).translate(-0.045, 0.39, 0.118), INNER],
    [new THREE.CylinderGeometry(0.16, 0.163, 0.07, 12).scale(1, 1, 0.82).translate(0, 0.055, 0), CORD],
    // Túi thuốc đeo chéo và bó lá
    [new THREE.BoxGeometry(0.03, 0.54, 0.012).rotateZ(-0.62).translate(0.02, 0.27, 0.136), CORD],
    [new THREE.BoxGeometry(0.15, 0.15, 0.085).translate(0.19, -0.03, 0.02), STRAW], [new THREE.BoxGeometry(0.156, 0.05, 0.092).translate(0.19, 0.03, 0.02), STRAW_DARK],
    [lock([[0.17, 0.05, 0.02], [0.16, 0.13, 0.04], [0.13, 0.17, 0.07]], 0.026, [0.2, 0, 0]), LEAF], [lock([[0.21, 0.05, 0.02], [0.23, 0.14, 0.03], [0.27, 0.17, 0.05]], 0.026, [0.2, 0, 0]), LEAF],
    [limb(0.054, 0.06, 0.1, 0.59), SKIN],
  ]);
  attach(head, [
    [ball(0.185, 0, 0.18, 0, 0.97, 1.05, 0.96), SKIN],
    [ball(0.03, 0.18, 0.165, 0), SKIN], [ball(0.03, -0.18, 0.165, 0), SKIN],
  ], { soft: 1 });
  attach(head, [
    [new THREE.SphereGeometry(0.202, 16, 9, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.195, -0.012), HAIR],
    [ball(0.196, 0, 0.155, -0.05, 1, 1, 0.82), HAIR],
    // Mái rẽ giữa
    [lock([[0.005, 0.385, 0.08], [0.09, 0.34, 0.17], [0.155, 0.205, 0.14]], 0.044), HAIR], [lock([[-0.005, 0.385, 0.08], [-0.09, 0.34, 0.17], [-0.155, 0.205, 0.14]], 0.044), HAIR_LIGHT],
    [lock([[0.004, 0.385, 0.09], [0.045, 0.345, 0.195], [0.098, 0.25, 0.185]], 0.032), HAIR_LIGHT], [lock([[-0.004, 0.385, 0.09], [-0.045, 0.345, 0.195], [-0.098, 0.25, 0.185]], 0.032), HAIR],
    // Nón lá, hơi ngửa ra sau để thấy mặt
    ...([
      [new THREE.ConeGeometry(0.4, 0.25, 20, 1, true), STRAW],
      [new THREE.CircleGeometry(0.396, 20).rotateX(Math.PI / 2).translate(0, -0.12, 0), STRAW_DARK],
      [new THREE.TorusGeometry(0.398, 0.011, 4, 20).rotateX(Math.PI / 2).translate(0, -0.124, 0), STRAW_DARK],
      [new THREE.TorusGeometry(0.27, 0.007, 4, 18).rotateX(Math.PI / 2).translate(0, -0.042, 0), STRAW_DARK],
      [new THREE.TorusGeometry(0.14, 0.007, 4, 14).rotateX(Math.PI / 2).translate(0, 0.041, 0), STRAW_DARK],
    ] as Part[]).map(([shape, color]) => [shape.rotateX(-0.2).translate(0, 0.45, -0.035), color] as Part),
  ]);
  attach(hairL, [[lock([[-0.004, 0.02, -0.01], [0.018, -0.08, 0.01], [0, -0.23, 0.018]], 0.03), HAIR]]);
  attach(hairR, [[lock([[0.004, 0.02, -0.01], [-0.018, -0.08, 0.01], [0, -0.23, 0.018]], 0.03), HAIR]]);
  attach(nape, [-0.1, -0.035, 0.035, 0.1].map((x, i) => [lock([[x, 0.06, 0.03 + Math.abs(x) * 0.5], [x * 1.1, -0.04, 0 + Math.abs(x) * 0.45], [x * 1.1, -0.13, -0.01 + Math.abs(x) * 0.4]], 0.04), i % 2 ? HAIR_LIGHT : HAIR] as Part));
  // Tóc buộc thấp sau gáy
  attach(ribbon, [[stick(0.03, 0.04).rotateX(0.4), INNER], [lock([[0, 0, -0.01], [0.01, -0.14, -0.05], [0, -0.36, -0.03]], 0.045, [0, 0, 0.2]), HAIR]]);
  attach(eyes, [-1, 1].flatMap(side => {
    const x = side * 0.071, disc = (r: number, dx: number, dy: number, z: number, tall: number): THREE.BufferGeometry => ball(r, x + dx, dy, z, 1, tall, 0.28);
    return [
      [disc(0.029, 0, 0, 0.1665, 1.05), LASH],
      [disc(0.0238, 0, -0.002, 0.17, 1.03), "#3c6b5c"],
      [disc(0.0172, 0, -0.01, 0.1727, 0.85), "#7fc0a0"],
      [disc(0.0115, 0, -0.001, 0.1745, 1.2), LASH],
      [disc(0.0088, 0.0085, 0.012, 0.1772, 1), "#ffffff"],
      // Mí mắt cụp hiền
      [new THREE.TorusGeometry(0.0315, 0.0062, 5, 10, Math.PI * 0.78).rotateZ(Math.PI * 0.11 - side * 0.14).scale(1, 0.95, 0.7).translate(x, 0.001, 0.1705), LASH],
    ] as Part[];
  }), { outline: false, soft: 1 });
  attach(head, [
    ...[-1, 1].map(side => [lock([[side * 0.042, 0.231, 0.182], [side * 0.075, 0.233, 0.174], [side * 0.108, 0.216, 0.157]], 0.0088), HAIR] as Part),
    [ball(0.012, 0, 0.133, 0.184, 1, 0.9, 0.75), SKIN_WARM],
    [new THREE.TorusGeometry(0.028, 0.0048, 4, 10, Math.PI * 0.7).rotateZ(Math.PI * 1.15).translate(0, 0.106, 0.174), "#94493c"],
  ], { outline: false, soft: 1 });
  attach(scarfA, [[new THREE.BoxGeometry(0.11, 0.25, 0.02).translate(0, -0.12, 0), INNER]]);
  attach(scarfB, [[new THREE.BoxGeometry(0.12, 0.22, 0.02).translate(0, -0.1, 0), INNER], [new THREE.BoxGeometry(0.122, 0.03, 0.022).translate(0, -0.185, 0), ROBE_DARK]]);
  for (const [upper, fore] of [[armL, foreL], [armR, foreR]]) {
    // Tay áo thụng
    attach(upper, [[ball(0.064, 0, 0, 0), ROBE], [limb(0.06, 0.066, 0.25), ROBE]]);
    attach(fore, [[limb(0.066, 0.086, 0.14, 0.02), ROBE], [limb(0.089, 0.091, 0.025, -0.11), ROBE_DARK], [limb(0.038, 0.034, 0.12, -0.08), SKIN], [ball(0.047, 0, -0.225, 0, 0.85, 1.1, 0.95), SKIN]]);
  }
  for (const [thigh, shin] of [[legL, shinL], [legR, shinR]]) {
    attach(thigh, [[limb(0.076, 0.066, 0.37), TROUSERS], [ball(0.065, 0, -0.37, 0), TROUSERS]]);
    attach(shin, [
      [limb(0.066, 0.05, 0.2), TROUSERS], [limb(0.052, 0.044, 0.18, -0.19), INNER],
      [ball(0.06, 0, -0.385, 0.035, 0.8, 0.5, 1.5), SKIN], [new THREE.BoxGeometry(0.105, 0.026, 0.23).translate(0, -0.417, 0.035), SANDAL],
      [new THREE.BoxGeometry(0.108, 0.03, 0.035).translate(0, -0.375, 0.065), SANDAL],
    ]);
  }

  attach(handR, staff());
  attach(stow, staff().map(([shape, color]) => [shape.scale(0.9, 0.9, 0.9).rotateZ(-0.5).translate(0, 0, -0.045), color] as Part));
  return rig.finish();
}
