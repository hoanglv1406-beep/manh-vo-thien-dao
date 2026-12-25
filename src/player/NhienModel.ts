import * as THREE from "three";
import { ball, createRig, LASH, limb, lock, stick, WOOD_DARK, type Part } from "./HeroRig";

const SKIN = "#eebb91", SKIN_WARM = "#dc9d74", HAIR = "#7a1f1c", HAIR_LIGHT = "#9c2f22", COAT = "#b5342a", COAT_DARK = "#8a231f", COAL = "#3b2f35", TRIM = "#f0a63c";
const LEATHER = "#6f4630", LEATHER_DARK = "#4f3122", TROUSERS = "#40343c", BOOT = "#33262b", IRON = "#5b5f69", IRON_LIGHT = "#9aa1ab", GLOW = "#ffb648";

/** Quạt sắt xòe: chín nan xếp lệch nhau quanh chốt ở bàn tay, hướng về +z. */
const openFan = (): Part[] => [
  ...Array.from({ length: 9 }, (_, i) => {
    const turn = (i - 4) * 0.27, lift = (i % 2) * 0.009;
    return [
      [new THREE.CylinderGeometry(0.075, 0.018, 0.44, 4).scale(1, 1, 0.13).rotateX(Math.PI / 2).translate(0, lift, 0.27).rotateY(turn), i % 2 ? COAT : IRON],
      [new THREE.CylinderGeometry(0.012, 0.055, 0.09, 4).scale(1, 1, 0.16).rotateX(Math.PI / 2).translate(0, lift, 0.53).rotateY(turn), i % 2 ? TRIM : IRON_LIGHT],
    ] as Part[];
  }).flat(),
  [ball(0.028, 0, 0.004, 0), TRIM],
];

/** Nhiên: cô thợ rèn, tóc đuôi ngựa đỏ sẫm, tạp dề da, quạt sắt. */
export function createNhien() {
  const rig = createRig({
    name: "Nhiên", shoulder: 0.205, hairSide: [0.182, 0.24, 0.075], nape: [0, 0.08, -0.185], ribbon: [0, 0.35, -0.175], scarf: [0, 0.06, -0.15], scarfLength: 0.2,
    glider: [COAT, TRIM, COAL],
  }), { attach, eyes, stow } = rig;
  const { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, hairL, hairR, nape, ribbon, scarfA, scarfB, handR } = rig.joints;

  attach(hips, [
    [ball(0.165, 0, 0, 0, 1.06, 0.74, 0.86), TROUSERS],
    [new THREE.CylinderGeometry(0.168, 0.2, 0.13, 12, 1, true).scale(1, 1, 0.84).translate(0, -0.01, 0), COAT],
    // Tạp dề da phía trước
    [new THREE.BoxGeometry(0.23, 0.34, 0.022).rotateX(-0.09).translate(0, -0.13, 0.168), LEATHER],
    [new THREE.BoxGeometry(0.234, 0.03, 0.026).rotateX(-0.09).translate(0, -0.285, 0.183), LEATHER_DARK],
    [new THREE.BoxGeometry(0.1, 0.09, 0.03).rotateX(-0.09).translate(0.03, -0.1, 0.182), LEATHER_DARK],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.18, 0.152, 0.4, 12).scale(1, 1, 0.77).translate(0, 0.24, 0), COAT],
    [ball(0.182, 0, 0.42, 0, 1.08, 0.45, 0.78), COAT],
    [new THREE.BoxGeometry(0.2, 0.26, 0.022).translate(0, 0.2, 0.135), LEATHER],
    // Quai tạp dề, thắt lưng, khóa đồng
    [new THREE.BoxGeometry(0.03, 0.2, 0.02).rotateZ(0.22).translate(0.075, 0.4, 0.13), LEATHER_DARK], [new THREE.BoxGeometry(0.03, 0.2, 0.02).rotateZ(-0.22).translate(-0.075, 0.4, 0.13), LEATHER_DARK],
    [new THREE.CylinderGeometry(0.17, 0.174, 0.07, 12).scale(1, 1, 0.84).translate(0, 0.05, 0), LEATHER_DARK],
    [new THREE.BoxGeometry(0.062, 0.055, 0.02).translate(0, 0.05, 0.152), TRIM],
    [limb(0.06, 0.066, 0.1, 0.55), SKIN],
    [new THREE.TorusGeometry(0.083, 0.03, 6, 14).rotateX(Math.PI / 2).translate(0, 0.485, 0), COAT_DARK],
    // Búa nhỏ và kìm giắt hông
    [stick(0.014, 0.2).translate(0.19, -0.05, 0.02), WOOD_DARK], [new THREE.BoxGeometry(0.05, 0.05, 0.1).translate(0.19, 0.055, 0.02), IRON],
  ]);
  attach(head, [
    [ball(0.19, 0, 0.18, 0, 1, 1.02, 0.96), SKIN],
    [ball(0.03, 0.19, 0.17, 0), SKIN], [ball(0.03, -0.19, 0.17, 0), SKIN],
  ], { soft: 1 });
  attach(head, [
    [new THREE.SphereGeometry(0.208, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.2, -0.012), HAIR],
    [ball(0.202, 0, 0.165, -0.05, 1, 1, 0.84), HAIR],
    // Mái lệch hẳn sang một bên
    [lock([[-0.05, 0.394, 0.05], [0.05, 0.385, 0.17], [0.165, 0.262, 0.14]], 0.058), HAIR],
    [lock([[-0.06, 0.392, 0.06], [0.015, 0.372, 0.19], [0.1, 0.268, 0.19]], 0.05), HAIR_LIGHT],
    [lock([[-0.07, 0.39, 0.06], [-0.05, 0.37, 0.182], [0.018, 0.282, 0.206]], 0.04), HAIR],
    [lock([[-0.08, 0.386, 0.05], [-0.14, 0.33, 0.135], [-0.165, 0.24, 0.135]], 0.042), HAIR_LIGHT],
    ...([-1, 1] as const).flatMap(side => [
      [lock([[side * 0.196, 0.24, 0.04], [side * 0.18, 0.34, -0.05], [side * 0.04, 0.38, -0.16]], 0.04), side > 0 ? HAIR_LIGHT : HAIR],
      [lock([[side * 0.2, 0.15, -0.06], [side * 0.15, 0.29, -0.16], [side * 0.03, 0.36, -0.18]], 0.036), HAIR],
    ] as Part[]),
    [new THREE.TorusGeometry(0.052, 0.022, 6, 12).rotateX(0.5).translate(0, 0.36, -0.2), TRIM],
    // Băng trán vải
    [new THREE.CylinderGeometry(0.2085, 0.2085, 0.034, 18, 1, true).rotateX(-0.16).translate(0, 0.262, -0.004), COAL],
  ]);
  attach(hairL, [[lock([[-0.004, 0.02, -0.01], [0.022, -0.08, 0.012], [0.002, -0.2, 0.03]], 0.028), HAIR]]);
  attach(hairR, [[lock([[0.004, 0.02, -0.01], [-0.026, -0.1, 0.012], [-0.006, -0.27, 0.03]], 0.032), HAIR_LIGHT]]);
  attach(nape, [-0.09, 0, 0.09].map((x, i) => [lock([[x, 0.05, 0.03 + Math.abs(x) * 0.5], [x * 1.1, -0.03, 0.01 + Math.abs(x) * 0.45], [x * 1.1, -0.1, 0 + Math.abs(x) * 0.4]], 0.036), i % 2 ? HAIR_LIGHT : HAIR] as Part));
  // Đuôi ngựa dài
  attach(ribbon, [
    [lock([[0, 0.02, -0.03], [0.01, 0.03, -0.16], [0.02, -0.5, -0.2]], 0.085, [0, 0, 0.1]), HAIR],
    [lock([[0.03, 0.02, -0.03], [0.07, 0, -0.15], [0.075, -0.4, -0.16]], 0.055, [0, 0, 0.1]), HAIR_LIGHT],
    [lock([[-0.03, 0.02, -0.03], [-0.065, 0, -0.14], [-0.06, -0.44, -0.17]], 0.055, [0, 0, 0.1]), HAIR_LIGHT],
  ]);
  attach(eyes, [-1, 1].flatMap(side => {
    const x = side * 0.073, disc = (r: number, dx: number, dy: number, z: number, tall: number): THREE.BufferGeometry => ball(r, x + dx, dy, z, 1, tall, 0.28);
    return [
      [disc(0.031, 0, 0, 0.1695, 1.22), LASH],
      [disc(0.0255, 0, -0.002, 0.173, 1.2), "#a3421c"],
      [disc(0.0185, 0, -0.012, 0.1757, 0.95), "#f08a35"],
      [disc(0.0125, 0, -0.001, 0.1775, 1.4), LASH],
      [disc(0.0095, 0.009, 0.0145, 0.1805, 1.05), "#ffffff"], [disc(0.0048, -0.009, -0.0145, 0.1805, 1), "#ffe2b8"],
      [new THREE.TorusGeometry(0.0335, 0.0068, 5, 10, Math.PI * 0.74).rotateZ(Math.PI * 0.13 + side * 0.12).scale(1, 1.08, 0.7).translate(x, 0.0025, 0.1735), LASH],
      [lock([[x + side * 0.024, 0.024, 0.1685], [x + side * 0.04, 0.032, 0.161], [x + side * 0.052, 0.046, 0.15]], 0.0078, [0, 0, 0]), LASH],
    ] as Part[];
  }), { outline: false, soft: 1 });
  attach(head, [
    // Mày xếch, vệt than trên má
    ...[-1, 1].map(side => [lock([[side * 0.04, 0.222, 0.188], [side * 0.075, 0.238, 0.178], [side * 0.112, 0.242, 0.158]], 0.0085), HAIR] as Part),
    [ball(0.026, -0.115, 0.112, 0.1445, 1, 0.55, 0.4), "#e58a68"],
    [new THREE.BoxGeometry(0.044, 0.011, 0.006).rotateY(0.62).rotateZ(0.3).translate(0.115, 0.116, 0.151), "#6a4a45"],
    [ball(0.011, 0, 0.138, 0.186, 1, 0.8, 0.7), SKIN_WARM],
    [new THREE.TorusGeometry(0.024, 0.0052, 4, 10, Math.PI * 0.75).rotateZ(Math.PI * 1.02).translate(0.006, 0.104, 0.179), "#8e2f28"],
  ], { outline: false, soft: 1 });
  // Dải thắt lưng bay sau lưng
  attach(scarfA, [[new THREE.BoxGeometry(0.08, 0.21, 0.02).translate(0.035, -0.1, 0), TRIM], [new THREE.BoxGeometry(0.08, 0.21, 0.02).rotateZ(-0.16).translate(-0.05, -0.1, 0.004), TRIM]]);
  attach(scarfB, [[new THREE.BoxGeometry(0.086, 0.17, 0.02).translate(0.035, -0.08, 0), COAT_DARK]]);
  for (const [upper, fore] of [[armL, foreL], [armR, foreR]]) {
    // Tay áo xắn cao, găng da
    attach(upper, [[ball(0.072, 0, 0, 0), COAT], [limb(0.066, 0.07, 0.13), COAT], [limb(0.076, 0.076, 0.035, -0.11), COAT_DARK], [limb(0.046, 0.042, 0.13, -0.13), SKIN]]);
    attach(fore, [[ball(0.043, 0, 0, 0), SKIN], [limb(0.043, 0.042, 0.08), SKIN], [limb(0.055, 0.046, 0.13, -0.07), LEATHER], [limb(0.058, 0.057, 0.025, -0.065), LEATHER_DARK], [ball(0.052, 0, -0.225, 0, 0.88, 1.1, 0.95), LEATHER]], { soft: 0 });
  }
  for (const [thigh, shin] of [[legL, shinL], [legR, shinR]]) {
    attach(thigh, [[limb(0.088, 0.07, 0.33), TROUSERS], [ball(0.069, 0, -0.33, 0), TROUSERS]]);
    attach(shin, [
      [limb(0.07, 0.06, 0.16), TROUSERS], [limb(0.075, 0.062, 0.21, -0.13), BOOT], [limb(0.08, 0.08, 0.03, -0.12), LEATHER],
      [ball(0.068, 0, -0.34, 0.035, 0.85, 0.6, 1.5), BOOT], [new THREE.BoxGeometry(0.115, 0.03, 0.23).translate(0, -0.375, 0.035), COAL],
    ]);
  }

  attach(handR, openFan());
  // Quạt gấp, giắt sau thắt lưng
  attach(stow, [
    [new THREE.BoxGeometry(0.07, 0.42, 0.045).rotateZ(-1.05).translate(0, -0.18, 0.015), IRON],
    [new THREE.BoxGeometry(0.076, 0.06, 0.05).translate(0, 0.17, 0).rotateZ(-1.05).translate(0, -0.18, 0.015), GLOW],
  ]);
  return rig.finish();
}
