import * as THREE from "three";
import type { NpcId } from "../data/quest";
import { LASH, limb, lock, stick, WOOD, WOOD_DARK, type Part } from "../player/HeroRig";

type Joint = (parent: THREE.Object3D, x: number, y: number, z: number, turn?: number) => THREE.Bone;
type Attach = (bone: THREE.Bone, parts: Part[], options?: { glow?: number; outline?: boolean }) => void;
export interface FolkBones { root: THREE.Bone; torso: THREE.Bone; head: THREE.Bone; armL: THREE.Bone; armR: THREE.Bone }

/** Khối cầu ít cạnh: dân làng chỉ đứng yên, không cần mịn như nhân vật chính. */
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry => new THREE.SphereGeometry(r, r < 0.05 ? 6 : 11, r < 0.05 ? 4 : 7).scale(sx, sy, sz).translate(x, y, z);

const LOOKS = {
  elder: { height: 0.72, skin: "#dca984", robe: "#3d5270", robeDark: "#2c3c55", inner: "#efe6cf", hair: "#eceae4", trousers: "#e6dcc4" },
  lampwright: { height: 0.76, skin: "#e2ae86", robe: "#c06a35", robeDark: "#8f4a26", inner: "#f0d9a6", hair: "#4a2f2a", trousers: "#4b3b44" },
} satisfies Record<NpcId, unknown>;

/** Cụ Đạc: trưởng làng già, khăn đóng, râu bạc, chống gậy. Dì Thoa: thợ đèn, tóc búi, tạp dề, tay cầm khung đèn. */
export function buildFolk(id: NpcId, joint: Joint, attach: Attach, group: THREE.Object3D, at: THREE.Vector3, turn: number): FolkBones {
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
