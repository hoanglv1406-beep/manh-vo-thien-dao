import * as THREE from "three";

/** Trả lại mọi thứ một nhóm hình đang giữ trên GPU. Vật liệu và ảnh dùng chung (userData.shared) thì để yên. */
export function release(group: THREE.Object3D) {
  const materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
  group.traverse(object => {
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
    if (object instanceof THREE.InstancedMesh) object.dispose();
    const { geometry, material } = object as Partial<THREE.Mesh>;
    geometry?.dispose();
    for (const each of material ? [material].flat() : []) if (!each.userData.shared) materials.add(each);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture && !value.userData.shared) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  group.removeFromParent();
}
