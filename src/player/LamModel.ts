import * as THREE from "three";
import { ball, createRig, LASH, limb, lock, stick, WOOD, WOOD_DARK, type Part } from "./HeroRig";

const SKIN = "#f6cba4", SKIN_WARM = "#eab48c", HAIR = "#3a2430", HAIR_LIGHT = "#4d3040", TUNIC = "#2f9c95", TUNIC_DARK = "#237a76", TRIM = "#f4efe0", SASH = "#e4573d", SCARF = "#f2b134";
const TROUSERS = "#5b4a63", SANDAL = "#7a4a2b", STEEL = "#e3edf0", STEEL_DARK = "#8fa7b0";

/** Song kiếm: lưỡi hướng về +z của bàn tay. Chắn tay hình cánh diều. */
const sword = (): Part[] => [
  [new THREE.CylinderGeometry(0.006, 0.034, 0.56, 4).scale(1, 1, 0.34).rotateX(Math.PI / 2).translate(0, 0, 0.4), STEEL],
  [new THREE.BoxGeometry(0.012, 0.018, 0.34).translate(0, 0, 0.3), STEEL_DARK],
  [new THREE.OctahedronGeometry(0.06, 0).scale(1.25, 0.5, 0.45).translate(0, 0, 0.1), SCARF],
  [stick(0.016, 0.17).rotateX(Math.PI / 2), SASH],
  [ball(0.022, 0, 0, -0.095), SCARF],
];

/** Lam: thợ sửa diều, tóc búi cài que tre. */
export function createLam() {
  const rig = createRig({ name: "Lam", glider: [SASH, "#f4efe0", SCARF] }), { attach, eyes, stow } = rig;
  const { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, hairL, hairR, nape, ribbon, scarfA, scarfB, handL, handR } = rig.joints;

  attach(hips, [
    [ball(0.165, 0, 0, 0, 1.05, 0.72, 0.85), TROUSERS],
    // Tà áo xẻ hai bên
    [new THREE.CylinderGeometry(0.165, 0.235, 0.24, 12, 1, true).scale(1, 1, 0.82).translate(0, -0.05, 0), TUNIC],
    [new THREE.CylinderGeometry(0.236, 0.24, 0.03, 12, 1, true).scale(1, 1, 0.82).translate(0, -0.17, 0), TRIM],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.175, 0.155, 0.4, 12).scale(1, 1, 0.76).translate(0, 0.24, 0), TUNIC],
    [ball(0.178, 0, 0.42, 0, 1.08, 0.45, 0.78), TUNIC],
    [new THREE.CylinderGeometry(0.172, 0.176, 0.085, 12).scale(1, 1, 0.82).translate(0, 0.055, 0), SASH],
    [ball(0.045, 0.1, 0.05, 0.13), SASH],
    [new THREE.BoxGeometry(0.035, 0.34, 0.02).translate(0, 0.27, 0.132), TUNIC_DARK],
    [ball(0.016, 0, 0.36, 0.142), TRIM], [ball(0.016, 0, 0.27, 0.142), TRIM], [ball(0.016, 0, 0.18, 0.138), TRIM],
    [limb(0.06, 0.065, 0.1, 0.55), SKIN],
    [new THREE.TorusGeometry(0.095, 0.046, 7, 14).rotateX(Math.PI / 2).translate(0, 0.475, 0), SCARF],
    // Túi đồ nghề và cuộn dây diều
    [new THREE.BoxGeometry(0.13, 0.13, 0.07).translate(-0.17, -0.02, 0.06), WOOD_DARK],
    [stick(0.055, 0.1).rotateX(Math.PI / 2).translate(0.2, -0.02, 0.02), WOOD],
  ]);
  attach(head, [
    [ball(0.19, 0, 0.18, 0, 1, 1.02, 0.96), SKIN],
    [ball(0.03, 0.19, 0.17, 0), SKIN], [ball(0.03, -0.19, 0.17, 0), SKIN],
  ], { soft: 1 });
  // Tóc ngắn, búi cao cài que tre. Mái và gáy là nhiều lọn vuốt nhọn.
  attach(head, [
    [new THREE.SphereGeometry(0.208, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.2, -0.012), HAIR],
    [ball(0.202, 0, 0.158, -0.055, 1, 1, 0.82), HAIR],
    [lock([[0.015, 0.392, 0.05], [0.09, 0.352, 0.16], [0.148, 0.232, 0.162]], 0.046), HAIR],
    [lock([[0.02, 0.394, 0.06], [0.055, 0.35, 0.185], [0.062, 0.238, 0.2]], 0.04), HAIR_LIGHT],
    [lock([[0.01, 0.396, 0.06], [-0.012, 0.36, 0.19], [-0.004, 0.252, 0.21]], 0.034), HAIR],
    [lock([[0, 0.394, 0.06], [-0.075, 0.355, 0.175], [-0.082, 0.236, 0.194]], 0.044), HAIR_LIGHT],
    [lock([[-0.01, 0.392, 0.05], [-0.118, 0.34, 0.135], [-0.168, 0.226, 0.13]], 0.046), HAIR],
    // Lọn chải ngược từ thái dương ra búi
    ...([-1, 1] as const).flatMap(side => [
      [lock([[side * 0.196, 0.24, 0.05], [side * 0.185, 0.34, -0.03], [side * 0.05, 0.41, -0.09]], 0.036), side > 0 ? HAIR : HAIR_LIGHT],
      [lock([[side * 0.2, 0.17, -0.06], [side * 0.16, 0.33, -0.14], [side * 0.03, 0.4, -0.11]], 0.034), HAIR],
    ] as Part[]),
    // Sau đầu: các lọn vuốt từ gáy lên búi
    ...[-0.12, -0.06, 0, 0.06, 0.12].map((x, i) => [
      lock([[x * 1.25, 0.09, -0.2 + Math.abs(x) * 0.55], [x * 1.15, 0.24, -0.222 + Math.abs(x) * 0.5], [x * 0.25, 0.395, -0.135]], 0.036), i % 2 ? HAIR : HAIR_LIGHT] as Part),
    [ball(0.088, 0, 0.43, -0.09, 1, 0.92, 1), HAIR],
    [new THREE.TorusGeometry(0.066, 0.026, 6, 14, Math.PI * 1.5).rotateX(Math.PI / 2).rotateY(0.6).translate(0, 0.452, -0.09), HAIR_LIGHT],
    [lock([[0.03, 0.47, -0.05], [-0.03, 0.525, -0.08], [-0.085, 0.49, -0.13]], 0.026), HAIR],
    [new THREE.TorusGeometry(0.064, 0.02, 6, 14).rotateX(1.1).translate(0, 0.37, -0.075), SASH],
    [stick(0.011, 0.34).rotateZ(1.15).translate(0, 0.44, -0.09), WOOD],
    [ball(0.018, -0.155, 0.509, -0.09), SCARF],
  ]);
  attach(hairL, [[lock([[-0.004, 0.03, -0.012], [0.03, -0.07, 0.008], [0.004, -0.225, 0.022]], 0.034), HAIR], [lock([[0.004, 0, -0.04], [0.026, -0.08, -0.03], [0.02, -0.17, -0.02]], 0.028), HAIR_LIGHT]]);
  attach(hairR, [[lock([[0.004, 0.03, -0.012], [-0.03, -0.07, 0.008], [-0.004, -0.225, 0.022]], 0.034), HAIR], [lock([[-0.004, 0, -0.04], [-0.026, -0.08, -0.03], [-0.02, -0.17, -0.02]], 0.028), HAIR_LIGHT]]);
  attach(nape, [-0.13, -0.066, 0, 0.066, 0.13].map((x, i) => [
    lock([[x, 0.06, 0.035 + Math.abs(x) * 0.5], [x * 1.12, -0.06, -0.006 + Math.abs(x) * 0.45], [x * 1.25, -0.17 - (i % 2) * 0.03, -0.028 + Math.abs(x) * 0.4]], 0.042), i % 2 ? HAIR_LIGHT : HAIR] as Part));
  attach(ribbon, [
    [lock([[0.012, 0.005, -0.02], [0.05, -0.05, -0.1], [0.066, -0.19, -0.15]], 0.026), SASH], [lock([[-0.012, 0.005, -0.02], [-0.04, -0.06, -0.105], [-0.036, -0.25, -0.16]], 0.026), SASH],
  ]);

  // Mắt có xương riêng để chớp: xương dẹt theo chiều cao thì cả mắt khép lại thành một nét.
  attach(eyes, [-1, 1].flatMap(side => {
    const x = side * 0.073, disc = (r: number, dx: number, dy: number, z: number, tall: number): THREE.BufferGeometry => ball(r, x + dx, dy, z, 1, tall, 0.28);
    return [
      [disc(0.031, 0, 0, 0.1695, 1.38), LASH],
      [disc(0.0255, 0, -0.002, 0.173, 1.36), "#7a452c"],
      [disc(0.0185, 0, -0.013, 0.1757, 1.0), "#c27a42"],
      [disc(0.0125, 0, -0.001, 0.1775, 1.5), LASH],
      [disc(0.0095, 0.009, 0.0165, 0.1805, 1.1), "#ffffff"], [disc(0.0048, -0.009, -0.0165, 0.1805, 1), "#ffe9cf"],
      // Mi trên đậm, đuôi hất ra ngoài
      [new THREE.TorusGeometry(0.0335, 0.0062, 5, 10, Math.PI * 0.74).rotateZ(Math.PI * 0.13).scale(1, 1.22, 0.7).translate(x, 0.0035, 0.1735), LASH],
      [lock([[x + side * 0.026, 0.022, 0.1685], [x + side * 0.039, 0.024, 0.161], [x + side * 0.048, 0.034, 0.152]], 0.0072, [0, 0, 0]), LASH],
    ] as Part[];
  }), { outline: false, soft: 1 });
  attach(head, [
    ...[-1, 1].map(side => [lock([[side * 0.045, 0.2285, 0.186], [side * 0.075, 0.2385, 0.178], [side * 0.108, 0.2275, 0.16]], 0.0075), HAIR] as Part),
    [ball(0.026, 0.115, 0.112, 0.1445, 1, 0.55, 0.4), "#f3a488"], [ball(0.026, -0.115, 0.112, 0.1445, 1, 0.55, 0.4), "#f3a488"],
    [ball(0.011, 0, 0.138, 0.186, 1, 0.8, 0.7), SKIN_WARM],
    [new THREE.TorusGeometry(0.026, 0.0052, 4, 10, Math.PI * 0.9).rotateZ(Math.PI * 1.05).translate(0, 0.104, 0.179), "#a3433a"],
  ], { outline: false, soft: 1 });
  attach(scarfA, [[new THREE.BoxGeometry(0.1, 0.23, 0.022).translate(0, -0.11, 0), SCARF]]);
  attach(scarfB, [[new THREE.BoxGeometry(0.115, 0.22, 0.02).translate(0, -0.11, 0), SCARF], [new THREE.BoxGeometry(0.117, 0.03, 0.022).translate(0, -0.2, 0), SASH]]);
  for (const [upper, fore] of [[armL, foreL], [armR, foreR]]) {
    attach(upper, [[ball(0.068, 0, 0, 0), TUNIC], [limb(0.062, 0.066, 0.23), TUNIC], [limb(0.069, 0.071, 0.03, -0.2), TRIM]]);
    attach(fore, [[ball(0.042, 0, 0, 0), SKIN], [limb(0.042, 0.036, 0.19), SKIN], [limb(0.043, 0.041, 0.05, -0.13), SASH], [ball(0.05, 0, -0.225, 0, 0.85, 1.1, 0.95), SKIN]], { soft: 0.7 });
  }
  for (const [thigh, shin] of [[legL, shinL], [legR, shinR]]) {
    attach(thigh, [[limb(0.086, 0.076, 0.33), TROUSERS], [ball(0.074, 0, -0.33, 0), TROUSERS]]);
    attach(shin, [
      [limb(0.077, 0.08, 0.14), TROUSERS], [limb(0.082, 0.082, 0.03, -0.12), TRIM], [limb(0.05, 0.043, 0.24, -0.12), SKIN],
      [ball(0.062, 0, -0.345, 0.035, 0.8, 0.5, 1.45), SKIN], [new THREE.BoxGeometry(0.105, 0.026, 0.22).translate(0, -0.377, 0.035), SANDAL],
      [new THREE.BoxGeometry(0.108, 0.03, 0.035).translate(0, -0.335, 0.06), SANDAL],
    ]);
  }

  attach(handL, sword());
  attach(handR, sword());
  // Cất: hai kiếm chéo ngang hông sau.
  attach(stow, [-1, 1].flatMap(side => sword().map(([shape, color]) => [shape.scale(0.9, 0.9, 0.9).translate(0, 0, -0.25).rotateY(side * 1.25).rotateZ(side * 0.42).translate(0, -0.2, -0.02 - (side > 0 ? 0.03 : 0)), color] as Part)));
  return rig.finish();
}
