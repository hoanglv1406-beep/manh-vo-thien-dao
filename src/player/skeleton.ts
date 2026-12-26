import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "../world/Batch";
import type { Part, RigPiece } from "./HeroRig";

/** Cỡ của xương đang ẩn. Không để 0, vì ma trận suy biến làm hỏng pháp tuyến. */
export const HIDDEN = 1e-4;

/** Hàm thêm xương vào một danh sách, dùng khi dựng mọi model có xương. */
export const jointsInto = (bones: THREE.Bone[]) => (parent: THREE.Object3D, x: number, y: number, z: number, turn = 0) => {
  const bone = new THREE.Bone();
  bone.position.set(x, y, z);
  bone.rotation.y = turn;
  parent.add(bone);
  bones.push(bone);
  return bone;
};

/** Gộp vài mảnh thành một miếng gắn vào một xương. marks: số ghi cho mọi đỉnh của miếng, shader đọc theo tên. */
export function addPiece(pieces: RigPiece[], bone: THREE.Bone, parts: Part[], marks: Record<string, number>, outline: boolean) {
  const geometry = mergeGeometries(parts.map(([shape, color]) => paint(shape, color))), { count } = geometry.getAttribute("position");
  for (const [name, value] of Object.entries(marks)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count).fill(value), 1));
  pieces.push({ bone, geometry, outline });
}
