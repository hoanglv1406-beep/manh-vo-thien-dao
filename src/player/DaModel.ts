import * as THREE from "three";
import { brows, eyePair } from "./face";
import { ball, createRig, limb, lock, stick, type Part } from "./HeroRig";

const SKIN = "#f0d2bd", HAIR = "#1d1a2b", HAIR_LIGHT = "#312c47", STREAK = "#e8e4f4", CLOAK = "#34305a", CLOAK_DARK = "#231f3f", LINING = "#8a73d8", STAIN = "#14111f", SCARF = "#efecf8", SCARF_DARK = "#c3bbdd";
const SUIT = "#4a4568", SUIT_DARK = "#2e2a44", STEEL = "#dfe2ee", STEEL_DARK = "#8d8fa8", BRASS = "#d9a441", BOOT = "#211d30";

/** Dao ngòi bút: lưỡi hình ngòi viết dọc theo +z của bàn tay, có rãnh mực. */
const nib = (): Part[] => [
  [new THREE.CylinderGeometry(0.004, 0.052, 0.3, 4).scale(1, 1, 0.3).rotateX(Math.PI / 2).translate(0, 0, 0.3), STEEL],
  [new THREE.BoxGeometry(0.007, 0.036, 0.17).translate(0, 0, 0.27), STAIN], [ball(0.013, 0, 0, 0.19, 1, 1.5, 1), STAIN],
  [new THREE.CylinderGeometry(0.047, 0.03, 0.06, 8).scale(1, 1, 0.55).rotateX(Math.PI / 2).translate(0, 0, 0.125), BRASS],
  [stick(0.017, 0.2).rotateX(Math.PI / 2).translate(0, 0, 0.01), CLOAK_DARK], [ball(0.02, 0, 0, -0.1), LINING],
];

/** Dạ: người chép chữ thuê mặc áo choàng lệch vạt loang mực, khăn che cổ, đôi dao ngòi bút. */
export function createDa() {
  const rig = createRig({
    name: "Dạ", thigh: 0.34, shin: 0.4, back: 0.49, shoulder: 0.185, hairSide: [0.18, 0.24, 0.08], nape: [0, 0.1, -0.18], ribbon: [0.02, 0.34, -0.17], scarf: [0.1, 0.4, -0.15], scarfLength: 0.34,
    glider: [CLOAK, LINING, SCARF],
  }), { attach, eyes, stow } = rig;
  const { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, hairL, hairR, nape, ribbon, scarfA, scarfB, handL, handR } = rig.joints;

  attach(hips, [
    [ball(0.155, 0, 0, 0, 1.03, 0.74, 0.86), SUIT_DARK],
    [new THREE.CylinderGeometry(0.155, 0.185, 0.13, 12, 1, true).scale(1, 1, 0.84).translate(0, -0.03, 0), SUIT],
    // Hai túi mực và bút lông giắt hông
    [new THREE.CylinderGeometry(0.036, 0.042, 0.085, 7).translate(-0.17, -0.04, 0.05), STAIN], [new THREE.CylinderGeometry(0.02, 0.02, 0.03, 7).translate(-0.17, 0.015, 0.05), BRASS],
    [stick(0.01, 0.2).rotateZ(-0.3).translate(-0.165, -0.02, -0.03), BRASS], [new THREE.ConeGeometry(0.018, 0.06, 6).rotateZ(Math.PI - 0.3).translate(-0.205, -0.14, -0.03), STAIN],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.16, 0.14, 0.38, 12).scale(1, 1, 0.76).translate(0, 0.24, 0), SUIT],
    [ball(0.162, 0, 0.41, 0, 1.08, 0.44, 0.78), SUIT],
    [new THREE.CylinderGeometry(0.154, 0.158, 0.06, 12).scale(1, 1, 0.84).translate(0, 0.045, 0), CLOAK_DARK], [new THREE.BoxGeometry(0.05, 0.046, 0.02).translate(0.03, 0.045, 0.134), BRASS],
    [new THREE.BoxGeometry(0.022, 0.32, 0.016).rotateZ(0.5).translate(-0.01, 0.25, 0.123), SUIT_DARK],
    // Áo choàng ngắn trùm vai, lệch hẳn sang trái
    [new THREE.CylinderGeometry(0.125, 0.3, 0.32, 12, 2, true).scale(1, 1, 0.8).rotateZ(0.34).translate(0.05, 0.345, -0.005), CLOAK],
    [new THREE.CylinderGeometry(0.3, 0.306, 0.028, 12, 1, true).scale(1, 1, 0.8).translate(0, -0.17, 0).rotateZ(0.34).translate(0.05, 0.345, -0.005), LINING],
    [ball(0.05, 0.19, 0.27, 0.15, 1.2, 1.4, 0.24).rotateY(0.1), STAIN], [ball(0.03, 0.12, 0.2, 0.198, 1, 1.5, 0.2), STAIN], [ball(0.018, 0.2, 0.18, 0.165, 1, 1, 0.3), STAIN],
    [ball(0.026, 0.02, 0.475, 0.125), BRASS],
    [limb(0.055, 0.06, 0.1, 0.54), SKIN],
    // Khăn quấn kín cổ tới cằm
    [new THREE.TorusGeometry(0.1, 0.048, 7, 14).rotateX(Math.PI / 2).translate(0, 0.47, 0.004), SCARF], [new THREE.TorusGeometry(0.092, 0.043, 7, 14).rotateX(Math.PI / 2 - 0.16).translate(0, 0.525, 0.008), SCARF_DARK],
  ]);
  attach(head, [[ball(0.186, 0, 0.18, 0, 0.98, 1.02, 0.96), SKIN], [ball(0.028, 0.183, 0.17, 0), SKIN], [ball(0.028, -0.183, 0.17, 0), SKIN]], { soft: 1 });
  attach(head, [
    [new THREE.SphereGeometry(0.207, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.2, -0.012), HAIR],
    [ball(0.203, 0, 0.16, -0.055, 1, 1.02, 0.84), HAIR],
    // Mái dài lệch che gần hết mắt trái, một lọn bạc
    [lock([[-0.09, 0.386, 0.04], [0.02, 0.385, 0.185], [0.115, 0.17, 0.192]], 0.058), HAIR],
    [lock([[-0.05, 0.394, 0.03], [0.09, 0.37, 0.15], [0.168, 0.14, 0.142]], 0.058), HAIR_LIGHT],
    [lock([[-0.08, 0.39, 0.055], [-0.01, 0.38, 0.195], [0.058, 0.215, 0.212]], 0.03), STREAK],
    [lock([[-0.1, 0.38, 0.05], [-0.075, 0.355, 0.17], [-0.05, 0.27, 0.205]], 0.036), HAIR_LIGHT],
    [lock([[-0.1, 0.38, 0.03], [-0.155, 0.32, 0.12], [-0.176, 0.19, 0.115]], 0.044), HAIR],
    // Tóc sau xù thành chóp như vệt mực hất
    ...[-0.13, -0.045, 0.045, 0.13].map((x, i) => [lock([[x * 0.8, 0.35, -0.13], [x * 1.25, 0.3, -0.235], [x * 1.7, 0.22 - (i % 2) * 0.05, -0.285 + Math.abs(x) * 0.5]], 0.055), i % 2 ? HAIR_LIGHT : HAIR] as Part),
    ...[-0.1, 0, 0.1].map((x, i) => [lock([[x, 0.2, -0.19], [x * 1.3, 0.13, -0.245], [x * 1.6, 0.04, -0.27 + Math.abs(x) * 0.5]], 0.05), i % 2 ? HAIR : HAIR_LIGHT] as Part),
  ]);
  attach(hairL, [[lock([[-0.004, 0.03, 0], [0.024, -0.07, 0.01], [0.014, -0.2, 0.03]], 0.032), HAIR_LIGHT]]);
  attach(hairR, [[lock([[0.004, 0.03, 0], [-0.024, -0.06, 0.01], [-0.02, -0.15, 0.02]], 0.03), HAIR]]);
  attach(nape, [-0.07, 0.07].map(x => [lock([[x, 0.04, 0.01], [x * 1.1, -0.04, -0.015], [x * 1.3, -0.12, -0.03]], 0.036), HAIR] as Part));
  attach(ribbon, [[lock([[0, 0, 0.02], [-0.02, 0.05, -0.03], [-0.05, 0.03, -0.1]], 0.036, [0, -0.1, 0.1]), HAIR]]);
  attach(eyes, eyePair({ iris: "#5b45b0", glow: "#a48bff", shine: "#f0eaff", tall: 0.86, wide: 1.02, slant: 0.2 }), { outline: false, soft: 1 });
  // Khăn che nửa dưới mặt nên không vẽ miệng
  attach(head, [...brows(HAIR, 0.222, 0.24, 0.0075)], { outline: false, soft: 1 });
  attach(head, [[ball(0.193, 0, 0.115, 0.004, 1, 0.42, 0.98), SCARF]]);
  attach(head, [[ball(0.02, -0.115, 0.055, 0.145, 0.8, 1.5, 0.5), STAIN], [ball(0.01, -0.09, 0.03, 0.165, 1, 1.2, 0.4), STAIN]], { outline: false });
  // Vạt áo choàng dài bay sau vai trái
  attach(scarfA, [
    [new THREE.CylinderGeometry(0.13, 0.17, 0.36, 7).scale(1, 1, 0.14).translate(0.02, -0.16, 0), CLOAK], [ball(0.05, 0.05, -0.2, -0.024, 1, 1.5, 0.2), LINING], [ball(0.028, -0.04, -0.12, -0.022, 1, 1.6, 0.24), STAIN],
  ]);
  attach(scarfB, [
    [new THREE.CylinderGeometry(0.17, 0.08, 0.3, 7).scale(1, 1, 0.13).translate(0.03, -0.13, 0), CLOAK_DARK],
    ...[-0.08, 0.03, 0.12].map((x, i) => [new THREE.ConeGeometry(0.042, 0.13 + i * 0.03, 5).rotateX(Math.PI).scale(1, 1, 0.4).translate(x + 0.02, -0.3 - i * 0.012, 0), i === 1 ? LINING : STAIN] as Part),
  ]);
  for (const [upper, fore, left] of [[armL, foreL, true], [armR, foreR, false]] as const) {
    attach(upper, [[ball(0.063, 0, 0, 0), left ? CLOAK_DARK : SUIT], [limb(0.055, 0.047, 0.24), left ? CLOAK_DARK : SUIT]]);
    attach(fore, [[ball(0.046, 0, 0, 0), SUIT_DARK], [limb(0.047, 0.04, 0.2), SUIT_DARK], ...[-0.06, -0.1, -0.14].map(y => [limb(0.049, 0.048, 0.018, y), SCARF_DARK] as Part), [ball(0.045, 0, -0.225, 0, 0.88, 1.1, 0.95), left ? STAIN : SKIN]]);
  }
  for (const [thigh, shin] of [[legL, shinL], [legR, shinR]]) {
    attach(thigh, [[limb(0.082, 0.064, 0.34), SUIT_DARK], [ball(0.063, 0, -0.34, 0), SUIT_DARK]]);
    attach(shin, [
      [limb(0.063, 0.055, 0.18), SUIT_DARK], [limb(0.064, 0.052, 0.21, -0.14), BOOT], [limb(0.067, 0.066, 0.02, -0.16), LINING],
      [ball(0.06, 0, -0.355, 0.034, 0.85, 0.6, 1.55), BOOT], [new THREE.BoxGeometry(0.1, 0.026, 0.215).translate(0, -0.386, 0.034), STEEL_DARK],
    ]);
  }
  attach(handL, nib());
  attach(handR, nib());
  // Cất: hai dao chéo sau thắt lưng
  attach(stow, [-1, 1].flatMap(side => nib().map(([shape, color]) => [shape.translate(0, 0, -0.12).rotateY(side * 1.35).rotateZ(side * 0.3).translate(0, -0.17, 0.02 - (side > 0 ? 0.03 : 0)), color] as Part)));
  return rig.finish();
}
