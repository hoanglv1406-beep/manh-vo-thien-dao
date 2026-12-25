import * as THREE from "three";
import { LOOK_OF_WORLD as LOOK } from "../data/world";

/** Hướng tới mặt trời và hai trục của tranh bóng. */
export const toSun = new THREE.Vector3(...LOOK.sunFrom).normalize();
export const shadowAcross = new THREE.Vector3(0, 1, 0).cross(toSun).normalize();
export const shadowAlong = toSun.clone().cross(shadowAcross);

/**
 * Bóng của vật instanced: bản sao chỉ có mặt trong lượt vẽ bóng, và chỉ gồm những vật có bóng rơi vào tranh bóng.
 * Vật ngoài đó không để lại điểm ảnh nào, nên hình y như cũ mà khỏi gửi cả rừng cây lên GPU.
 */
export function castNear(mesh: THREE.InstancedMesh) {
  const all = mesh.instanceMatrix.array, full = mesh.count, twin = new THREE.InstancedMesh(mesh.geometry, mesh.material, full), last = new THREE.Vector3(Infinity, 0, 0), slack = 1;
  const at = new THREE.Vector3(), one = new THREE.Matrix4(), balls = Array.from({ length: full }, (_, i) => {
    mesh.geometry.boundingSphere ?? mesh.geometry.computeBoundingSphere();
    return mesh.geometry.boundingSphere!.clone().applyMatrix4(one.fromArray(all, i * 16));
  });
  let near = 0;
  mesh.castShadow = false;
  twin.castShadow = true;
  twin.frustumCulled = false;
  twin.name = `bóng ${mesh.name}`;
  twin.count = 0;
  twin.onBeforeShadow = () => { twin.count = near; };
  twin.onAfterShadow = () => { twin.count = 0; };
  return {
    twin,
    /** point: tâm vùng bóng. */
    update(point: THREE.Vector3) {
      if (point.distanceTo(last) < slack) return;
      last.copy(point);
      near = 0;
      balls.forEach(({ center, radius }, i) => {
        const reach = LOOK.shadowRadius + radius + slack;
        at.subVectors(center, point);
        if (Math.abs(at.dot(shadowAcross)) > reach || Math.abs(at.dot(shadowAlong)) > reach) return;
        twin.instanceMatrix.array.set(all.subarray(i * 16, i * 16 + 16), near * 16);
        near += 1;
      });
      twin.instanceMatrix.needsUpdate = true;
    },
  };
}
