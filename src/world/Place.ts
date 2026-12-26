import * as THREE from "three";

/** Chỗ đặt một bản instanced. stretch kéo cao thêm so với scale. */
export interface Place { x: number; y: number; z: number; turn: number; scale: number; stretch?: number }

const up = new THREE.Vector3(0, 1, 0);

export function placeAll(mesh: THREE.InstancedMesh, places: readonly Place[]) {
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3();
  places.forEach(({ x, y, z, turn: angle, scale, stretch = 1 }, index) => {
    mesh.setMatrixAt(index, matrix.compose(at.set(x, y, z), turn.setFromAxisAngle(up, angle), size.set(scale, scale * stretch, scale)));
  });
  mesh.computeBoundingSphere();
}

/**
 * Vật nhỏ rải khắp bản đồ: chỉ vẽ những bản gần camera, mà vẫn một lệnh vẽ.
 * Camera đi được một quãng mới xếp lại danh sách, nên gần như không tốn gì.
 */
export function drawNear(mesh: THREE.InstancedMesh, reach: number) {
  const matrices = mesh.instanceMatrix.array.slice(), colors = mesh.instanceColor?.array.slice(), last = new THREE.Vector3(Infinity, 0, 0), full = mesh.count, slack = 4;
  let lastReach = 0;
  // Quả cầu bao phải là của mọi bản, không phải của những bản đang vẽ.
  mesh.computeBoundingSphere();
  return (eye: THREE.Vector3, view = 1) => {
    if (eye.distanceTo(last) < slack && view === lastReach) return;
    last.copy(eye);
    lastReach = view;
    let count = 0;
    const far = (reach * view + slack) ** 2;
    for (let i = 0; i < full; i += 1) {
      const x = matrices[i * 16 + 12] - eye.x, z = matrices[i * 16 + 14] - eye.z;
      if (x * x + z * z > far) continue;
      mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16);
      if (colors) mesh.instanceColor!.array.set(colors.subarray(i * 3, i * 3 + 3), count * 3);
      count += 1;
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
}

/**
 * Mesh đứng yên có userData.reach: cả khối cách camera xa hơn chừng ấy mét thì ẩn hẳn.
 * Phải ẩn, vì vẽ 0 đỉnh vẫn tốn một lệnh vẽ.
 */
export function hideFar(root: THREE.Object3D) {
  const list: { mesh: THREE.Mesh; at: THREE.Vector3; reach: number }[] = [];
  root.updateMatrixWorld(true);
  root.traverse(each => {
    if (!(each instanceof THREE.Mesh) || each.userData.reach === undefined) return;
    each.geometry.computeBoundingSphere();
    const { center, radius } = each.geometry.boundingSphere!;
    list.push({ mesh: each, at: center.clone().applyMatrix4(each.matrixWorld), reach: each.userData.reach + radius });
  });
  return (eye: THREE.Vector3) => { for (const { mesh, at, reach } of list) mesh.visible = at.distanceTo(eye) < reach; };
}

/** Một món trong mesh gộp: chỗ đứng, số đỉnh, và xa hơn reach mét thì khỏi vẽ. */
export interface MergedPiece { at: THREE.Vector3; count: number; reach: number; /** Món dán trên vách: hướng vách quay ra. Đứng phía sau vách thì khỏi vẽ. */ facing?: THREE.Vector3 }

/**
 * Như drawNear, cho mesh gộp nhiều món rải khắp bản đồ (pieces đúng thứ tự gộp, chưa có index).
 * Món ở gần được xếp lên đầu index, phần còn lại không gửi lên GPU. Bóng chỉ vẽ cho món cách dưới shade mét.
 */
export function drawNearPieces(mesh: THREE.Mesh, pieces: readonly MergedPiece[], shade = 32) {
  const total = pieces.reduce((sum, piece) => sum + piece.count, 0), index = new THREE.BufferAttribute(new Uint32Array(total), 1), last = new THREE.Vector3(Infinity, 0, 0), slack = 3;
  let used = 0, shaded = 0, start = 0, lastView = 1;
  const placed = pieces.map(piece => ({ ...piece, start: (start += piece.count) - piece.count, far: 0 }));
  mesh.geometry.setIndex(index);
  mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, shaded);
  mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, used);
  /** view: nhân với tầm vẽ của mọi món. */
  return (eye: THREE.Vector3, view = 1) => {
    if (eye.distanceTo(last) < slack && view === lastView) return;
    last.copy(eye);
    lastView = view;
    used = shaded = 0;
    for (const piece of placed) piece.far = piece.at.distanceTo(eye) - slack;
    placed.sort((a, b) => a.far - b.far);
    for (const { at, count, reach, far, facing, start } of placed) {
      if (far >= reach * view || (facing && (eye.x - at.x) * facing.x + (eye.z - at.z) * facing.z < -slack)) continue;
      for (let i = 0; i < count; i += 1) index.array[used++] = start + i;
      if (far < shade) shaded = used;
    }
    mesh.geometry.setDrawRange(0, used);
    mesh.visible = used > 0;
    index.needsUpdate = true;
  };
}
