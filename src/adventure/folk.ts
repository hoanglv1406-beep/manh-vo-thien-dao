import * as THREE from "three";
import { angleDelta, smooth } from "../core/random";
import type { NpcId } from "../data/quest";
import { LASH, limb, lock, stick, WOOD, WOOD_DARK, type Part } from "../player/HeroRig";

type Joint = (parent: THREE.Object3D, x: number, y: number, z: number, turn?: number) => THREE.Bone;
type Attach = (bone: THREE.Bone, parts: Part[], options?: { glow?: number; outline?: boolean }) => void;
export interface FolkBones { root: THREE.Bone; torso: THREE.Bone; head: THREE.Bone; armL: THREE.Bone; armR: THREE.Bone }

/** Khối cầu ít cạnh: dân làng chỉ đứng yên, không cần mịn như nhân vật chính. */
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry => new THREE.SphereGeometry(r, r < 0.05 ? 6 : 11, r < 0.05 ? 4 : 7).scale(sx, sy, sz).translate(x, y, z);

type VillageFolk = "elder" | "lampwright";
const LOOKS = {
  elder: { height: 0.72, skin: "#dca984", robe: "#3d5270", robeDark: "#2c3c55", inner: "#efe6cf", hair: "#eceae4", trousers: "#e6dcc4" },
  lampwright: { height: 0.76, skin: "#e2ae86", robe: "#c06a35", robeDark: "#8f4a26", inner: "#f0d9a6", hair: "#4a2f2a", trousers: "#4b3b44" },
} satisfies Record<VillageFolk, unknown>;

/** Cụ Đạc: trưởng làng già, khăn đóng, râu bạc, chống gậy. Dì Thoa: thợ đèn, tóc búi, tạp dề, tay cầm khung đèn. */
export function buildFolk(id: NpcId, joint: Joint, attach: Attach, group: THREE.Object3D, at: THREE.Vector3, turn: number): FolkBones {
  if (id !== "elder" && id !== "lampwright") return buildFieldFolk(id, joint, attach, group, at, turn);
  const look = LOOKS[id], old = id === "elder", { skin, robe, robeDark, inner, hair, trousers } = look;
  const root = joint(group, at.x, at.y, at.z, turn), torso = joint(root, 0, look.height, 0), head = joint(torso, 0, 0.5, old ? 0.05 : 0);
  const armL = joint(torso, 0.2, 0.41, 0), armR = joint(torso, -0.2, 0.41, 0);

  attach(root, [
    ...[-0.09, 0.09].flatMap(x => [[limb(0.075, 0.06, look.height - 0.06, look.height).translate(x, 0, 0), trousers], [ball(0.075, x, 0.04, 0.04, 0.85, 0.6, 1.5), WOOD_DARK]] as Part[]),
    [new THREE.CylinderGeometry(0.17, 0.26, old ? 0.56 : 0.42, 11, 1, true).scale(1, 1, 0.84).translate(0, look.height - (old ? 0.2 : 0.13), 0), robe],
    [new THREE.CylinderGeometry(0.262, 0.266, 0.04, 11, 1, true).scale(1, 1, 0.84).translate(0, look.height - (old ? 0.47 : 0.33), 0), robeDark],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.175, 0.165, 0.46, 11).scale(1, 1, 0.8).translate(0, 0.24, 0), robe], [ball(0.178, 0, 0.44, 0, 1.06, 0.42, 0.8), robe],
    [new THREE.CylinderGeometry(0.182, 0.182, 0.06, 11).scale(1, 1, 0.84).translate(0, 0.05, 0), old ? "#8c2f28" : inner],
    [new THREE.BoxGeometry(0.045, 0.28, 0.02).rotateZ(0.4).translate(0.035, 0.36, 0.13), inner], [new THREE.BoxGeometry(0.045, 0.22, 0.02).rotateZ(-0.4).translate(-0.045, 0.39, 0.127), inner],
    [limb(0.055, 0.06, 0.11, 0.59), skin],
  ]);
  if (!old) attach(torso, [
    // Tạp dề có túi, giắt kéo và cuộn chỉ
    [new THREE.CylinderGeometry(0.19, 0.25, 0.44, 7, 1, true, -0.85, 1.7).scale(1, 1, 0.9).translate(0, -0.1, 0.012), inner],
    [new THREE.BoxGeometry(0.17, 0.1, 0.03).translate(0, -0.14, 0.225), "#d8b877"], [new THREE.CylinderGeometry(0.035, 0.035, 0.07, 7).translate(-0.05, -0.07, 0.235), "#c8402b"],
  ]);
  attach(head, [[ball(0.188, 0, 0.18, 0, 0.97, 1.04, 0.96), skin], [ball(0.03, 0.182, 0.165, 0), skin], [ball(0.03, -0.182, 0.165, 0), skin]], { glow: 0.3 });
  attach(head, old ? [
    [new THREE.SphereGeometry(0.2, 11, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.45).translate(0, 0.19, -0.014), hair],
    // Khăn đóng: ba vòng vải chồng lên nhau
    ...[0, 1, 2].map(i => [new THREE.TorusGeometry(0.178 - i * 0.012, 0.04, 5, 13).rotateX(Math.PI / 2 - 0.16).translate(0, 0.29 + i * 0.045, -0.012), i % 2 ? robeDark : robe] as Part),
    // Râu dài và ria
    [lock([[0, 0.085, 0.16], [0, 0, 0.21], [0, -0.17, 0.17]], 0.075, [0, 0.1, -0.4]), hair],
    ...[-1, 1].map(side => [lock([[side * 0.008, 0.118, 0.185], [side * 0.06, 0.1, 0.18], [side * 0.105, 0.03, 0.16]], 0.022, [0, 0.1, 0]), hair] as Part),
  ] : [
    [new THREE.SphereGeometry(0.203, 11, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.195, -0.012), hair], [ball(0.196, 0, 0.155, -0.05, 1, 1, 0.82), hair],
    [lock([[0.02, 0.385, 0.08], [-0.08, 0.35, 0.175], [-0.155, 0.22, 0.14]], 0.05), hair], [lock([[0.03, 0.385, 0.08], [0.1, 0.34, 0.165], [0.158, 0.21, 0.13]], 0.045), hair],
    // Búi tóc cài trâm tre, khăn buộc
    [ball(0.095, 0, 0.36, -0.12), hair], [stick(0.012, 0.34).rotateZ(1.2).translate(0, 0.36, -0.12), WOOD], [new THREE.TorusGeometry(0.2, 0.018, 4, 13).rotateX(Math.PI / 2 - 0.5).translate(0, 0.25, -0.01), "#2f9c95"],
  ]);
  const brow = old ? hair : LASH;
  attach(head, [
    ...[-1, 1].flatMap(side => [
      old ? [new THREE.TorusGeometry(0.024, 0.006, 4, 7, Math.PI).translate(side * 0.068, 0.165, 0.176), LASH] : [ball(0.026, side * 0.07, 0.168, 0.168, 0.9, 1.1, 0.35), LASH],
      [lock([[side * 0.036, 0.226, 0.182], [side * 0.072, 0.236, 0.174], [side * 0.11, 0.216, 0.156]], old ? 0.017 : 0.009), brow],
    ] as Part[]),
    ...(old ? [] : [[ball(0.009, 0.077, 0.18, 0.178), "#ffffff"], [ball(0.009, -0.063, 0.18, 0.178), "#ffffff"]] as Part[]),
    [ball(0.014, 0, 0.13, 0.184), "#c98f6a"], [new THREE.TorusGeometry(0.028, 0.005, 4, 7, Math.PI * 0.7).rotateZ(Math.PI * 1.15).translate(0, 0.106, 0.174), "#8a3f35"],
  ], { glow: 0.3, outline: false });
  for (const arm of [armL, armR]) attach(arm, [[ball(0.068, 0, 0, 0), robe], [limb(0.064, 0.078, 0.4), robe], [limb(0.08, 0.082, 0.03, -0.38), robeDark], [ball(0.046, 0, -0.45, 0, 0.85, 1.1, 0.95), skin]]);
  if (old) attach(armR, [[stick(0.021, 1.15).translate(0, -0.42, 0.02), WOOD], [ball(0.045, 0, 0.17, 0.02), WOOD_DARK]]);
  else {
    // Khung đèn đang đan dở
    attach(armR, [...[0, 1, 2, 3].map(i => [new THREE.TorusGeometry(0.13, 0.009, 4, 11).scale(1, 0.9, 1).rotateY((i / 4) * Math.PI).translate(0, -0.6, 0), WOOD] as Part), [new THREE.CylinderGeometry(0.05, 0.05, 0.03, 7).translate(0, -0.49, 0), WOOD_DARK]]);
    attach(armR, [[ball(0.07, 0, -0.6, 0), "#ffcf6a"]], { glow: 1, outline: false });
  }
  return { root, torso, head, armL, armR };
}

const FIELD_LOOKS = {
  damkeeper: { size: 0.97, height: 0.72, wide: 1, skin: "#d8a47e", robe: "#7a5238", robeDark: "#5e3d2a", inner: "#e9dfc8", hair: "#cfcac2", trousers: "#2f2a33" },
  potter: { size: 1.08, height: 0.76, wide: 1.2, skin: "#d79a6e", robe: "#c2653a", robeDark: "#934727", inner: "#eadfc6", hair: "#3d2a22", trousers: "#5a4a44" },
  duckgirl: { size: 0.74, height: 0.66, wide: 0.94, skin: "#e8b790", robe: "#f0b93a", robeDark: "#c98f22", inner: "#fff3d6", hair: "#3a2520", trousers: "#7c4a5e" },
} as const;

/** Bà Mẫn: nón lá, khăn rằn, cây cuốc. Thạch: vai rộng, khăn trán, tạp dề, búa gốm. Bé Nếp: hai búi tóc, cành tre lùa vịt. */
function buildFieldFolk(id: keyof typeof FIELD_LOOKS, joint: Joint, attach: Attach, group: THREE.Object3D, at: THREE.Vector3, turn: number): FolkBones {
  const { size, height, wide, skin, robe, robeDark, inner, hair, trousers } = FIELD_LOOKS[id], old = id === "damkeeper", potter = id === "potter";
  const root = joint(group, at.x, at.y, at.z, turn), torso = joint(root, 0, height, 0), head = joint(torso, 0, 0.5, old ? 0.04 : 0);
  root.scale.setScalar(size);
  const armL = joint(torso, 0.2 * wide, 0.41, 0), armR = joint(torso, -0.2 * wide, 0.41, 0);
  attach(root, [
    ...[-0.09, 0.09].flatMap(x => [[limb(0.078, 0.062, height - 0.06, height).translate(x * wide, 0, 0), trousers], [ball(0.075, x * wide, 0.04, 0.04, 0.85, 0.6, 1.5), potter ? "#4a352a" : WOOD_DARK]] as Part[]),
    [new THREE.CylinderGeometry(0.17, 0.225, 0.3, 11, 1, true).scale(wide, 1, 0.84).translate(0, height - 0.08, 0), robe],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.175, 0.165, 0.46, 11).scale(wide, 1, 0.8).translate(0, 0.24, 0), robe], [ball(0.178, 0, 0.44, 0, 1.06 * wide, 0.42, 0.8), robe],
    [new THREE.CylinderGeometry(0.182, 0.182, 0.06, 11).scale(wide, 1, 0.84).translate(0, 0.05, 0), potter ? "#f0c257" : robeDark],
    [new THREE.BoxGeometry(0.03, 0.34, 0.02).translate(0, 0.28, 0.142), robeDark], [limb(0.055, 0.06, 0.11, 0.59), skin],
  ]);
  if (old) attach(torso, [
    // Khăn rằn vắt vai
    ...[0, 1, 2, 3, 4].map(i => [new THREE.BoxGeometry(0.09, 0.085, 0.03).translate(0.1 - i * 0.004, 0.44 - i * 0.082, 0.15 + (i === 0 ? -0.02 : 0)), i % 2 ? "#f3efe6" : "#a8483c"] as Part),
    [new THREE.TorusGeometry(0.12, 0.035, 5, 11).scale(1.1, 0.9, 0.9).rotateX(Math.PI / 2 - 0.2).translate(0, 0.52, 0), "#a8483c"],
  ]);
  if (potter) attach(torso, [
    [new THREE.BoxGeometry(0.25, 0.28, 0.024).translate(0, 0.22, 0.148), inner], [new THREE.BoxGeometry(0.29, 0.4, 0.024).rotateX(-0.07).translate(0, -0.16, 0.19), inner], [new THREE.BoxGeometry(0.294, 0.035, 0.028).rotateX(-0.07).translate(0, -0.35, 0.205), "#cdbd9b"],
    [ball(0.045, 0.07, -0.2, 0.205, 1.2, 0.8, 0.14), "#c08a5c"], [new THREE.CylinderGeometry(0.036, 0.05, 0.1, 8).translate(0.24, -0.03, 0.03), "#3c8f8a"],
  ]);
  if (id === "duckgirl") attach(torso, [
    // Nón con đeo sau lưng
    [new THREE.ConeGeometry(0.26, 0.17, 12).rotateX(-Math.PI / 2 + 0.15).translate(0, 0.3, -0.22), "#ecd9a0"], [new THREE.BoxGeometry(0.1, 0.1, 0.02).rotateZ(Math.PI / 4).translate(0, 0.2, 0.146), "#e8604c"],
  ]);
  attach(head, [[ball(0.188, 0, 0.18, 0, 0.98, 1.02, 0.96), skin], [ball(0.03, 0.182, 0.165, 0), skin], [ball(0.03, -0.182, 0.165, 0), skin]], { glow: 0.3 });
  const cap: Part[] = [[new THREE.SphereGeometry(0.203, 11, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.195, -0.012), hair], [ball(0.196, 0, 0.155, -0.05, 1, 1, 0.82), hair]];
  attach(head, old ? [...cap,
    [ball(0.08, 0, 0.13, -0.2), hair],
    // Nón lá, quai nón
    [new THREE.ConeGeometry(0.4, 0.27, 16).rotateX(-0.1).translate(0, 0.42, -0.02), "#ecdcae"], [new THREE.TorusGeometry(0.395, 0.012, 4, 16).rotateX(Math.PI / 2 - 0.1).translate(0, 0.288, -0.007), "#b99a5c"],
    ...[-1, 1].map(side => [lock([[side * 0.2, 0.3, 0.02], [side * 0.17, 0.12, 0.09], [side * 0.02, 0.0, 0.13]], 0.013), "#a8483c"] as Part),
  ] : potter ? [...cap,
    ...[-0.1, -0.03, 0.04, 0.11].map((x, i) => [lock([[x, 0.37 - Math.abs(x) * 0.3, 0.09], [x * 1.15, 0.45 - Math.abs(x) * 0.35, 0.07], [x * 1.35, 0.47 - Math.abs(x) * 0.6, -0.02]], 0.055), i % 2 ? "#553a2c" : hair] as Part),
    [new THREE.CylinderGeometry(0.214, 0.21, 0.062, 13, 1, true).rotateX(-0.13).translate(0, 0.272, -0.006), "#f0c257"],
    [lock([[0, 0.045, 0.17], [0, 0.015, 0.178], [0.004, -0.022, 0.16]], 0.025), hair],
  ] : [...cap,
    [lock([[0.02, 0.385, 0.08], [-0.08, 0.35, 0.175], [-0.155, 0.22, 0.14]], 0.05), hair], [lock([[0.03, 0.385, 0.08], [0.1, 0.34, 0.165], [0.158, 0.21, 0.13]], 0.045), hair],
    ...[-1, 1].flatMap(side => [[ball(0.082, side * 0.15, 0.36, -0.04), hair], [new THREE.TorusGeometry(0.05, 0.016, 4, 9).rotateZ(side * 0.7).rotateX(Math.PI / 2).translate(side * 0.12, 0.31, -0.03), "#e8604c"]] as Part[]),
  ]);
  attach(head, [
    ...[-1, 1].flatMap(side => [
      old ? [new THREE.TorusGeometry(0.024, 0.006, 4, 7, Math.PI).translate(side * 0.068, 0.165, 0.176), LASH] : [ball(id === "duckgirl" ? 0.031 : 0.025, side * 0.07, 0.165, 0.168, 0.9, 1.1, 0.35), LASH],
      [lock([[side * 0.036, 0.226, 0.182], [side * 0.072, 0.236, 0.174], [side * 0.11, 0.216, 0.156]], potter ? 0.015 : 0.01), hair],
    ] as Part[]),
    ...(old ? [] : [[ball(0.009, 0.077, 0.178, 0.178), "#ffffff"], [ball(0.009, -0.063, 0.178, 0.178), "#ffffff"]] as Part[]),
    [ball(0.014, 0, 0.13, 0.184), "#c98f6a"], [new THREE.TorusGeometry(0.03, 0.005, 4, 7, Math.PI * 0.7).rotateZ(Math.PI * 1.15).translate(0, 0.106, 0.174), "#8a3f35"],
  ], { glow: 0.3, outline: false });
  for (const arm of [armL, armR]) attach(arm, [[ball(0.068, 0, 0, 0), robe], [limb(0.064, 0.074, potter ? 0.2 : 0.38), robe], [limb(0.05, 0.05, 0.42), skin], [ball(0.046, 0, -0.45, 0, 0.85, 1.1, 0.95), skin]]);
  if (old) attach(armR, [[stick(0.02, 1).translate(0, -0.52, 0.02), WOOD], [new THREE.BoxGeometry(0.13, 0.03, 0.2).rotateX(0.25).translate(-0.02, -0.06, 0.11), "#8b8f98"]]);
  else if (potter) attach(armR, [[stick(0.024, 0.95).translate(0, -0.4, 0.05), WOOD], [new THREE.CylinderGeometry(0.12, 0.12, 0.3, 9).rotateZ(Math.PI / 2).translate(0, -0.9, 0.05), "#b9512d"], [new THREE.CylinderGeometry(0.13, 0.13, 0.05, 9).rotateZ(Math.PI / 2).translate(0, -0.9, 0.05), "#3c8f8a"]]);
  else attach(armR, [[stick(0.013, 1.25).rotateX(0.35).translate(0, -0.2, 0.2), "#8fae4e"], ...[0, 1, 2].map(i => [new THREE.ConeGeometry(0.035, 0.24, 4).rotateZ(0.9 - i * 0.9).translate((i - 1) * -0.09, 0.38 + (i % 2) * 0.05, 0.42), "#7cb84e"] as Part)]);
  return { root, torso, head, armL, armR };
}

const clamp = THREE.MathUtils.clamp;
export interface Actor extends FolkBones { turn: number; look: number }
/** Dân làng thở, ngoái nhìn người đi ngang, vung tay khi nói. order: lệch nhịp giữa các người. */
export function moveFolk(person: Actor, id: NpcId, order: number, { at, feet, speaking, beside, time, dt }: { at: THREE.Vector3; feet: THREE.Vector3; speaking: boolean; beside: boolean; time: number; dt: number }) {
  const { root, torso, head, armL, armR, turn } = person, old = id === "elder" || id === "damkeeper", toward = Math.atan2(feet.x - at.x, feet.z - at.z);
  // Đang nói thì quay cả người về phía Lam, đi ngang qua thì chỉ ngoái đầu.
  root.rotation.y += angleDelta(root.rotation.y, speaking ? toward : turn) * smooth(5, dt);
  person.look += ((beside ? clamp(angleDelta(root.rotation.y, toward), -0.9, 0.9) : Math.sin(time * 0.4 + order * 2) * 0.25) - person.look) * smooth(5, dt);
  const breath = Math.sin(time * 1.7 + order), gesture = speaking ? Math.sin(time * 5.2) * 0.5 + 0.5 : 0;
  torso.rotation.x = (old ? 0.2 : 0.04) + breath * 0.012;
  head.rotation.set((old ? -0.16 : 0) + (speaking ? Math.sin(time * 6.5) * 0.045 : 0), person.look, 0);
  armL.rotation.set(-0.15 - gesture * 0.75, 0, 0.16 + gesture * 0.2);
  armR.rotation.set(old ? -0.34 : id === "potter" ? -0.12 : -0.75 + breath * 0.05, 0, old ? -0.12 : id === "potter" ? -0.16 : 0.1);
}
