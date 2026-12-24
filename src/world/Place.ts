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
