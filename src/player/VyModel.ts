import * as THREE from "three";
import { brows, eyePair, smile } from "./face";
import { ball, createRig, limb, lock, stick, WOOD_DARK, type Part } from "./HeroRig";

const SKIN = "#f8d3b0", SKIN_WARM = "#eebb95", HAIR = "#a8652f", HAIR_LIGHT = "#c98642", TUNIC = "#fdf3d6", TUNIC_DARK = "#e6d3a2", GOLD = "#f0b93a", GOLD_DARK = "#c78a22", SKY = "#5a86c9", SKY_DARK = "#3f649f";
const BAMBOO = "#c8b45c", BAMBOO_DARK = "#8f7d35", LIGHT = "#ffe48a", LANTERN = "#ff9d5c", CORD = "#fffbe8", LEGGING = "#6f7fa8", SHOE = "#8a5a3c";

/** Nửa dây cung: từ đầu cánh cung tới tay cầm dây. */
const CORD_LONG = 0.56, TIP_BACK = 0.2;

/** Hạt nhỏ: 20 tam giác thay cho 64 của ball. */
const bead = (r: number, x: number, y: number, z: number) => new THREE.IcosahedronGeometry(r * 1.08, 0).translate(x, y, z);

/** Cung tre: cánh cung dọc theo trục z của bàn tay, lưng cung hướng ra trước (-y), dây ở phía người bắn (+y). */
const bow = (): Part[] => {
  const limbs = [-1, 1].flatMap(side => {
    const curve = new THREE.CatmullRomCurve3([[0, 0.05], [0.035, 0.3], [0.13, 0.48], [TIP_BACK, CORD_LONG]].map(([y, z]) => new THREE.Vector3(0, y, side * z)));
    return [
      [new THREE.TubeGeometry(curve, 6, 0.019, 5), BAMBOO],
      ...[0.2, 0.42].map(z => [bead(0.024, 0, z < 0.3 ? 0.02 : 0.095, side * z), BAMBOO_DARK] as Part),
      [bead(0.03, 0, TIP_BACK, side * (CORD_LONG + 0.005)), GOLD],
    ] as Part[];
  });
  return [...limbs, [stick(0.027, 0.17).rotateX(Math.PI / 2), GOLD_DARK], [bead(0.03, 0, -0.03, 0.1), LANTERN], [bead(0.03, 0, -0.03, -0.1), LANTERN]];
};
const cord = (): Part[] => [[stick(0.006, CORD_LONG).translate(0, -CORD_LONG / 2, 0), CORD]];

/** Vy: cung thủ canh hải đăng, áo tà ngắn trắng vàng, tóc tết lệch, ống tên hình đèn lồng. */
export function createVy() {
  const rig = createRig({
    name: "Vy", thigh: 0.35, shin: 0.41, back: 0.48, shoulder: 0.175, hairSide: [0.182, 0.24, 0.08], nape: [0, 0.09, -0.185], ribbon: [0.13, 0.08, -0.13], scarf: [0, 0.05, -0.14], scarfLength: 0.2,
    glider: [TUNIC, GOLD, SKY],
  }), { attach, eyes, stow, joint } = rig;
  const { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, hairL, hairR, nape, ribbon, scarfA, scarfB, handL, handR } = rig.joints;

  attach(hips, [
    [ball(0.15, 0, 0, 0, 1.04, 0.74, 0.86), SKY_DARK],
    // Tà áo ngắn xòe, xẻ trước
    [new THREE.CylinderGeometry(0.15, 0.24, 0.2, 14, 1, true).scale(1, 1, 0.84).translate(0, -0.06, 0), TUNIC], [new THREE.CylinderGeometry(0.241, 0.247, 0.026, 14, 1, true).scale(1, 1, 0.84).translate(0, -0.16, 0), GOLD],
    [new THREE.BoxGeometry(0.085, 0.26, 0.02).rotateX(-0.2).translate(0, -0.13, 0.17), SKY], [new THREE.BoxGeometry(0.088, 0.024, 0.024).rotateX(-0.2).translate(0, -0.25, 0.195), GOLD],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.152, 0.138, 0.38, 12).scale(1, 1, 0.76).translate(0, 0.23, 0), TUNIC],
    [ball(0.153, 0, 0.4, 0, 1.08, 0.44, 0.78), TUNIC],
    // Yếm giáp vai trái của cung thủ
    [new THREE.BoxGeometry(0.036, 0.36, 0.016).rotateZ(-0.55).translate(0.005, 0.27, 0.122), WOOD_DARK],
    [new THREE.BoxGeometry(0.03, 0.26, 0.018).rotateZ(0.34).translate(0.03, 0.33, 0.112), SKY], [new THREE.BoxGeometry(0.03, 0.2, 0.018).rotateZ(-0.34).translate(-0.035, 0.36, 0.11), SKY],
    [new THREE.CylinderGeometry(0.15, 0.154, 0.075, 12).scale(1, 1, 0.84).translate(0, 0.05, 0), SKY], [ball(0.034, 0, 0.05, 0.128, 1, 1, 0.5), GOLD],
    [limb(0.054, 0.058, 0.1, 0.53), SKIN], [new THREE.TorusGeometry(0.07, 0.022, 6, 14).rotateX(Math.PI / 2).translate(0, 0.465, 0), GOLD],
    // Ống tên hình đèn lồng ở hông phải
    ...([
      [new THREE.SphereGeometry(0.092, 10, 7).scale(1, 1.25, 1), LIGHT],
      ...[0, 1, 2, 3].map(i => [new THREE.TorusGeometry(0.095, 0.008, 3, 10).scale(1, 1.25, 1).rotateY((i / 4) * Math.PI), LANTERN]),
      [new THREE.CylinderGeometry(0.06, 0.066, 0.035, 9).translate(0, 0.112, 0), GOLD_DARK], [new THREE.CylinderGeometry(0.05, 0.035, 0.035, 9).translate(0, -0.115, 0), GOLD_DARK],
      ...[[-0.022, 0.012], [0.022, 0.016], [0, -0.024]].flatMap(([x, z]) => [[stick(0.007, 0.2).translate(x, 0.2, z), BAMBOO], [new THREE.BoxGeometry(0.03, 0.07, 0.006).translate(x, 0.27, z), SKY]]),
    ] as Part[]).map(([shape, color]) => [shape.rotateZ(0.38).rotateX(-0.3).translate(-0.205, 0.0, -0.07), color] as Part),
  ]);
  attach(head, [[ball(0.187, 0, 0.18, 0, 1, 1.02, 0.96), SKIN], [ball(0.028, 0.186, 0.17, 0), SKIN], [ball(0.028, -0.186, 0.17, 0), SKIN]], { soft: 1 });
  attach(head, [
    [new THREE.SphereGeometry(0.206, 16, 7, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.2, -0.012), HAIR],
    [new THREE.SphereGeometry(0.202, 14, 9).scale(1, 1.02, 0.84).translate(0, 0.16, -0.052), HAIR],
    // Mái rẽ ngôi giữa, hai lọn cong ôm mặt
    ...([-1, 1] as const).flatMap(side => [
      [lock([[side * 0.006, 0.396, 0.05], [side * 0.07, 0.372, 0.17], [side * 0.135, 0.258, 0.168]], 0.052), side > 0 ? HAIR : HAIR_LIGHT],
      [lock([[side * 0.02, 0.396, 0.04], [side * 0.12, 0.35, 0.13], [side * 0.178, 0.22, 0.118]], 0.05), side > 0 ? HAIR_LIGHT : HAIR],
      [lock([[side * 0.004, 0.394, 0.06], [side * 0.03, 0.372, 0.182], [side * 0.07, 0.3, 0.198]], 0.034), HAIR],
      [lock([[side * 0.196, 0.23, -0.02], [side * 0.18, 0.12, -0.1], [side * 0.08, 0.05, -0.18]], 0.05), side > 0 ? HAIR : HAIR_LIGHT],
    ] as Part[]),
    // Trâm đèn cài lệch
    [stick(0.008, 0.2).rotateZ(0.9).translate(-0.15, 0.36, -0.03), GOLD_DARK], [ball(0.038, -0.215, 0.405, -0.03, 1, 1.2, 1), LIGHT], [bead(0.016, -0.215, 0.455, -0.03), GOLD], [bead(0.014, -0.215, 0.357, -0.03), LANTERN],
  ]);
  attach(hairL, [[lock([[-0.004, 0.03, 0], [0.022, -0.08, 0.02], [-0.004, -0.23, 0.045]], 0.028), HAIR_LIGHT]]);
  attach(hairR, [[lock([[0.004, 0.03, 0], [-0.022, -0.08, 0.02], [0.004, -0.23, 0.045]], 0.028), HAIR]]);
  attach(nape, [-0.1, 0, 0.1].map((x, i) => [lock([[x, 0.06, 0.03 + Math.abs(x) * 0.5], [x * 1.1, -0.03, 0.005 + Math.abs(x) * 0.45], [x * 0.9 + 0.04, -0.09, 0.0 + Math.abs(x) * 0.4]], 0.042), i % 2 ? HAIR_LIGHT : HAIR] as Part));
  // Bím tóc dài vắt bên trái
  attach(ribbon, [
    ...[0, 1, 2, 3, 4].map(i => [ball(0.056 - i * 0.005, 0.012 * (i % 2 ? 1 : -1), -0.02 - i * 0.075, -0.02 - i * 0.012, 1.1, 0.95, 0.9), i % 2 ? HAIR_LIGHT : HAIR] as Part),
    [new THREE.TorusGeometry(0.03, 0.014, 4, 8).rotateX(Math.PI / 2).translate(0, -0.375, -0.075), GOLD], [lock([[0, -0.37, -0.075], [0.012, -0.43, -0.085], [0.004, -0.5, -0.09]], 0.036, [0, -0.4, 0.2]), HAIR_LIGHT],
  ]);
  attach(eyes, eyePair({ iris: "#3f6fb5", glow: "#8fc2f5", tall: 1.08, wide: 1.04, slant: 0.05 }), { outline: false, soft: 1 });
  attach(head, [
    ...brows(HAIR, 0.236, 0.236, 0.007), [ball(0.026, -0.112, 0.112, 0.146, 1, 0.55, 0.4), "#f2a48c"], [ball(0.026, 0.112, 0.112, 0.146, 1, 0.55, 0.4), "#f2a48c"],
    [ball(0.01, 0, 0.138, 0.185, 1, 0.8, 0.7), SKIN_WARM], smile("#a04a42", 0, 0.018, 0.107),
  ], { outline: false, soft: 1 });
  attach(scarfA, [[new THREE.BoxGeometry(0.06, 0.2, 0.018).rotateZ(0.14).translate(0.045, -0.1, 0), SKY], [new THREE.BoxGeometry(0.06, 0.2, 0.018).rotateZ(-0.14).translate(-0.045, -0.1, 0.004), GOLD]]);
  attach(scarfB, [[new THREE.BoxGeometry(0.062, 0.17, 0.018).rotateZ(0.1).translate(0.062, -0.08, 0), SKY_DARK], [new THREE.BoxGeometry(0.062, 0.13, 0.018).rotateZ(-0.1).translate(-0.062, -0.06, 0.004), GOLD_DARK]]);
  // Tay trái mang giáp cung thủ, tay phải tay áo phồng
  attach(armL, [[ball(0.062, 0, 0, 0), GOLD], [ball(0.078, 0.012, 0.012, 0, 1, 0.7, 1), GOLD_DARK], [limb(0.052, 0.046, 0.24), TUNIC]]);
  attach(foreL, [[ball(0.045, 0, 0, 0), TUNIC], [limb(0.046, 0.042, 0.06), TUNIC], [limb(0.054, 0.045, 0.15, -0.045), WOOD_DARK], [limb(0.056, 0.055, 0.02, -0.06), GOLD], [limb(0.051, 0.05, 0.02, -0.15), GOLD], [ball(0.046, 0, -0.225, 0, 0.88, 1.1, 0.95), SKIN]]);
  attach(armR, [[ball(0.076, 0, -0.01, 0), TUNIC], [ball(0.073, 0, -0.08, 0, 1, 1.2, 1), TUNIC], [limb(0.058, 0.058, 0.022, -0.155), GOLD], [limb(0.042, 0.038, 0.1, -0.15), SKIN]]);
  attach(foreR, [[ball(0.039, 0, 0, 0), SKIN], [limb(0.039, 0.036, 0.2), SKIN], [limb(0.044, 0.042, 0.03, -0.16), GOLD], [ball(0.046, 0, -0.225, 0, 0.88, 1.1, 0.95), WOOD_DARK]]);
  for (const [thigh, shin] of [[legL, shinL], [legR, shinR]]) {
    attach(thigh, [[limb(0.08, 0.062, 0.35), LEGGING], [ball(0.061, 0, -0.35, 0), LEGGING]]);
    attach(shin, [
      [limb(0.061, 0.052, 0.2), LEGGING], [limb(0.066, 0.052, 0.22, -0.14), TUNIC_DARK], [limb(0.07, 0.069, 0.025, -0.13), GOLD],
      [ball(0.058, 0, -0.365, 0.036, 0.85, 0.6, 1.55), SHOE], [new THREE.BoxGeometry(0.098, 0.028, 0.215).translate(0, -0.395, 0.035), WOOD_DARK],
    ]);
  }
  attach(handL, bow());
  // Dây cung là hai nửa xoay quanh hai đầu cánh cung, nên kéo căng được. Hướng nghỉ: chụm về giữa.
  const cords = [-1, 1].map(side => {
    const bone = joint(handL, 0, TIP_BACK, side * CORD_LONG);
    bone.rotation.x = (side * Math.PI) / 2;
    attach(bone, cord(), { outline: false });
    return bone;
  });
  // Mũi tên cầm tay phải: chỉ hiện khi đang kéo
  const nock = joint(handR, 0, 0, 0);
  attach(nock, [[stick(0.009, 0.74).translate(0, -0.37, 0), BAMBOO], [new THREE.ConeGeometry(0.026, 0.09, 6).rotateX(Math.PI).translate(0, -0.78, 0), LIGHT], [new THREE.BoxGeometry(0.045, 0.1, 0.006).translate(0, -0.07, 0), SKY], [new THREE.BoxGeometry(0.006, 0.1, 0.045).translate(0, -0.07, 0), SKY]]);
  // Cất: cung đeo chéo lưng
  attach(stow, [...bow(), [stick(0.006, CORD_LONG * 2).rotateX(Math.PI / 2).translate(0, TIP_BACK, 0), CORD] as Part].map(([shape, color]) => [shape.scale(0.92, 0.92, 0.92).rotateX(Math.PI / 2).rotateY(Math.PI / 2).rotateZ(0.6).translate(0.02, 0, -0.06), color] as Part));
  return rig.finish({ cords, nock, cordLong: CORD_LONG });
}
