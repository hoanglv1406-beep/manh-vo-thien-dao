import * as THREE from "three";
import { brows, eyePair, smile } from "./face";
import { ball, createRig, limb, lock, stick, WOOD, WOOD_DARK, type Part } from "./HeroRig";

const SKIN = "#d79a6e", SKIN_WARM = "#bd7d55", HAIR = "#3d2a22", HAIR_LIGHT = "#553a2c", VEST = "#c2653a", VEST_DARK = "#934727", APRON = "#eadfc6", APRON_DARK = "#cdbd9b", SMUDGE = "#c08a5c";
const TROUSERS = "#5a4a44", BOOT = "#4a352a", BAND = "#f0c257", BAND_DARK = "#cf9a35", GLAZE = "#3c8f8a", GLAZE_LIGHT = "#7cc7bb", FIRED = "#b9512d", FIRED_DARK = "#8a3a20";

/** Búa gốm nung: cán dọc theo +z của bàn tay, đầu búa như cái hũ nằm ngang có vành men. */
const hammer = (): Part[] => {
  const head = (geometry: THREE.BufferGeometry): THREE.BufferGeometry => geometry.translate(0, 0, 0.78);
  return [
    [stick(0.022, 1.12).rotateX(Math.PI / 2).translate(0, 0, 0.3), WOOD], [stick(0.028, 0.2).rotateX(Math.PI / 2), WOOD_DARK], [ball(0.034, 0, 0, -0.27), GLAZE],
    [head(new THREE.CylinderGeometry(0.115, 0.115, 0.2, 10)), FIRED],
    [head(new THREE.CylinderGeometry(0.128, 0.128, 0.045, 10)), GLAZE],
    [head(new THREE.CylinderGeometry(0.142, 0.115, 0.075, 10).translate(0, 0.135, 0)), FIRED_DARK], [head(new THREE.CylinderGeometry(0.115, 0.142, 0.075, 10).translate(0, -0.135, 0)), FIRED_DARK],
    [head(new THREE.CylinderGeometry(0.118, 0.142, 0.03, 10).translate(0, 0.187, 0)), GLAZE_LIGHT], [head(new THREE.CylinderGeometry(0.142, 0.118, 0.03, 10).translate(0, -0.187, 0)), GLAZE_LIGHT],
  ];
};

/** Thạch: thợ gốm vai rộng, khăn trán, tạp dề dính đất, búa gốm nung. */
export function createThach() {
  const rig = createRig({
    name: "Thạch", thigh: 0.35, shin: 0.42, back: 0.53, shoulder: 0.262, hairSide: [0.17, 0.22, 0.06], nape: [0, 0.09, -0.17], ribbon: [0.03, 0.235, -0.2], scarf: [0, 0.03, -0.175], scarfLength: 0.16,
    glider: [VEST, APRON, GLAZE],
  }), { attach, eyes, stow } = rig;
  const { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, hairL, hairR, nape, ribbon, scarfA, scarfB, handR } = rig.joints;

  attach(hips, [
    [ball(0.185, 0, 0, 0, 1.08, 0.74, 0.86), TROUSERS],
    [new THREE.CylinderGeometry(0.19, 0.215, 0.12, 12, 1, true).scale(1, 1, 0.84).translate(0, -0.01, 0), VEST],
    // Tạp dề dài tới gối, vệt đất khô
    [new THREE.BoxGeometry(0.29, 0.4, 0.024).rotateX(-0.07).translate(0, -0.16, 0.186), APRON], [new THREE.BoxGeometry(0.294, 0.035, 0.028).rotateX(-0.07).translate(0, -0.35, 0.2), APRON_DARK],
    [ball(0.045, 0.07, -0.2, 0.2, 1.2, 0.8, 0.14), SMUDGE], [ball(0.03, -0.08, -0.27, 0.205, 1, 1.2, 0.14), SMUDGE], [ball(0.022, -0.04, -0.12, 0.197, 1.4, 1, 0.14), SMUDGE],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.232, 0.178, 0.42, 12).scale(1, 1, 0.76).translate(0, 0.25, 0), VEST],
    [ball(0.232, 0, 0.44, 0, 1.1, 0.42, 0.77), VEST],
    [new THREE.BoxGeometry(0.25, 0.28, 0.024).translate(0, 0.22, 0.172), APRON], [new THREE.BoxGeometry(0.254, 0.032, 0.028).translate(0, 0.35, 0.173), APRON_DARK],
    [ball(0.034, 0.05, 0.2, 0.183, 1.3, 1, 0.14), SMUDGE],
    [new THREE.BoxGeometry(0.036, 0.2, 0.022).rotateZ(0.2).translate(0.1, 0.43, 0.155), APRON_DARK], [new THREE.BoxGeometry(0.036, 0.2, 0.022).rotateZ(-0.2).translate(-0.1, 0.43, 0.155), APRON_DARK],
    [new THREE.CylinderGeometry(0.192, 0.196, 0.08, 12).scale(1, 1, 0.84).translate(0, 0.05, 0), BAND], [ball(0.05, -0.13, 0.05, 0.14), BAND_DARK],
    [limb(0.078, 0.085, 0.12, 0.6), SKIN],
    // Hũ men nhỏ và que nặn giắt hông
    [new THREE.CylinderGeometry(0.036, 0.05, 0.1, 8).translate(0.215, -0.03, 0.03), GLAZE], [new THREE.CylinderGeometry(0.043, 0.036, 0.025, 8).translate(0.215, 0.03, 0.03), GLAZE_LIGHT],
    [stick(0.009, 0.17).rotateZ(0.25).translate(-0.2, 0.02, 0.08), WOOD], [stick(0.009, 0.15).rotateZ(0.05).translate(-0.215, 0.01, 0.06), WOOD_DARK],
  ]);
  attach(head, [
    [ball(0.19, 0, 0.18, 0, 1.03, 1, 0.96), SKIN], [ball(0.12, 0, 0.075, 0.055, 1.12, 0.62, 0.95), SKIN],
    [ball(0.032, 0.196, 0.17, 0), SKIN], [ball(0.032, -0.196, 0.17, 0), SKIN],
  ], { soft: 1 });
  attach(head, [
    // Tóc ngắn dựng, húi hai bên
    [new THREE.SphereGeometry(0.205, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.36).translate(0, 0.2, -0.012), HAIR],
    [ball(0.2, 0, 0.165, -0.045, 1, 1, 0.84), HAIR],
    ...[-0.12, -0.06, 0, 0.06, 0.12].map((x, i) => [lock([[x, 0.372 - Math.abs(x) * 0.3, 0.09], [x * 1.15, 0.45 - Math.abs(x) * 0.35, 0.08], [x * 1.35 + 0.02, 0.485 - Math.abs(x) * 0.6, 0.0 - (i % 2) * 0.03]], 0.05), i % 2 ? HAIR_LIGHT : HAIR] as Part),
    ...[-0.1, 0, 0.1].map((x, i) => [lock([[x, 0.39, -0.02], [x * 1.1, 0.445, -0.07], [x * 1.2, 0.43, -0.16]], 0.055), i % 2 ? HAIR : HAIR_LIGHT] as Part),
    [lock([[0.17, 0.25, 0.09], [0.192, 0.18, 0.075], [0.178, 0.1, 0.08]], 0.024), HAIR], [lock([[-0.17, 0.25, 0.09], [-0.192, 0.18, 0.075], [-0.178, 0.1, 0.08]], 0.024), HAIR],
    // Khăn trán bản to
    [new THREE.CylinderGeometry(0.214, 0.21, 0.062, 18, 1, true).rotateX(-0.13).translate(0, 0.272, -0.006), BAND], [new THREE.CylinderGeometry(0.216, 0.216, 0.014, 18, 1, true).rotateX(-0.13).translate(0, 0.272, -0.006), BAND_DARK],
    // Chòm râu cằm
    [lock([[-0.03, 0.04, 0.165], [0, 0.025, 0.18], [0.034, 0.042, 0.163]], 0.022), HAIR], [lock([[0, 0.045, 0.17], [0, 0.015, 0.178], [0.004, -0.022, 0.16]], 0.025), HAIR_LIGHT],
  ]);
  attach(hairL, [[ball(0.02, 0, -0.02, 0, 0.6, 1.4, 1), HAIR]]);
  attach(hairR, [[ball(0.02, 0, -0.02, 0, 0.6, 1.4, 1), HAIR]]);
  attach(nape, [-0.1, -0.035, 0.035, 0.1].map((x, i) => [lock([[x, 0.05, 0.02 + Math.abs(x) * 0.5], [x * 1.05, -0.02, -0.005 + Math.abs(x) * 0.4], [x, -0.075, 0.01 + Math.abs(x) * 0.4]], 0.038), i % 2 ? HAIR_LIGHT : HAIR] as Part));
  // Đuôi khăn trán bay sau gáy
  attach(ribbon, [[ball(0.034, 0, 0, 0, 1, 0.8, 0.8), BAND_DARK], [lock([[0.012, 0, -0.01], [0.05, -0.08, -0.05], [0.06, -0.27, -0.07]], 0.034, [0, 0, 0.1]), BAND], [lock([[-0.012, 0, -0.01], [-0.02, -0.09, -0.06], [-0.045, -0.21, -0.07]], 0.032, [0, 0, 0.1]), BAND_DARK]]);
  attach(eyes, eyePair({ iris: "#7a4a22", glow: "#d99142", tall: 0.8, wide: 0.98, slant: -0.06, apart: 0.076 }), { outline: false, soft: 1 });
  attach(head, [
    ...brows(HAIR, 0.224, 0.226, 0.0135),
    [ball(0.018, 0, 0.138, 0.186, 1.15, 0.8, 0.8), SKIN_WARM], smile("#7b3b2a", 0.004, 0.028, 0.104),
    // Vệt đất trên má
    [ball(0.02, 0.118, 0.118, 0.146, 1.5, 0.5, 0.35), "#efe2c8"], [ball(0.012, 0.135, 0.098, 0.138, 1.3, 0.6, 0.4), "#efe2c8"],
  ], { outline: false, soft: 1 });
  attach(scarfA, [[new THREE.BoxGeometry(0.075, 0.17, 0.022).rotateZ(0.12).translate(0.045, -0.08, 0), BAND], [new THREE.BoxGeometry(0.075, 0.17, 0.022).rotateZ(-0.14).translate(-0.045, -0.08, 0.004), BAND_DARK]]);
  attach(scarfB, [[new THREE.BoxGeometry(0.078, 0.12, 0.022).rotateZ(0.1).translate(0.06, -0.05, 0), BAND]]);
  for (const [upper, fore] of [[armL, foreL], [armR, foreR]]) {
    // Tay trần lực lưỡng, vải quấn cổ tay
    attach(upper, [[ball(0.092, 0, 0, 0), VEST], [new THREE.CylinderGeometry(0.094, 0.098, 0.05, 9, 1, true).translate(0, -0.05, 0), VEST_DARK], [limb(0.07, 0.058, 0.25), SKIN], [ball(0.069, 0, -0.1, 0.008, 1, 1.25, 1), SKIN]]);
    attach(fore, [[ball(0.056, 0, 0, 0), SKIN], [limb(0.058, 0.052, 0.12), SKIN], [limb(0.062, 0.054, 0.11, -0.09), APRON], [limb(0.064, 0.063, 0.022, -0.1), APRON_DARK], [limb(0.06, 0.059, 0.022, -0.15), APRON_DARK], [ball(0.06, 0, -0.228, 0, 0.9, 1.05, 0.98), SKIN]]);
  }
  for (const [thigh, shin] of [[legL, shinL], [legR, shinR]]) {
    attach(thigh, [[limb(0.105, 0.082, 0.35), TROUSERS], [ball(0.081, 0, -0.35, 0), TROUSERS]]);
    attach(shin, [
      [limb(0.083, 0.075, 0.2), TROUSERS], [limb(0.084, 0.07, 0.21, -0.16), BOOT], [limb(0.09, 0.09, 0.035, -0.15), VEST_DARK],
      [ball(0.076, 0, -0.37, 0.04, 0.9, 0.62, 1.5), BOOT], [new THREE.BoxGeometry(0.135, 0.032, 0.26).translate(0, -0.404, 0.04), WOOD_DARK],
    ]);
  }
  attach(handR, hammer());
  // Cất: búa đeo chéo sau lưng, đầu búa trên vai phải
  attach(stow, hammer().map(([shape, color]) => [shape.scale(0.88, 0.88, 0.88).rotateX(-Math.PI / 2).rotateZ(-0.62).translate(-0.02, -0.02, -0.085), color] as Part));
  return rig.finish();
}
