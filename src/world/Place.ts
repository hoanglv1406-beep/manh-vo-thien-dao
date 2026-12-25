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
