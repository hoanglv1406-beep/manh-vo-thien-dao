import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { placeAll, type Place } from "../world/Vegetation";
import { toon } from "../world/toon";

const loader = new GLTFLoader();

export interface ModelOptions {
  /** Chiều cao thật, mét. File gốc có đủ mọi cỡ nên luôn phải cho số này. */
  height: number;
  /** Màu mới theo tên vật liệu trong file. Nhiều màu thì chia đều cho các bản sao. */
  colors?: Record<string, string | readonly string[]>;
}

/** Nhiều bản của một model CC0, mỗi mesh một lệnh vẽ, chuyển sang tô bóng hoạt hình cho hợp với làng. */
export async function loadInstances(file: string, places: readonly Place[], { height, colors = {} }: ModelOptions) {
  const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${file}`);
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), scale = height / (box.max.y - box.min.y), middle = box.getCenter(new THREE.Vector3());
  // Gốc về giữa chân model, đúng cỡ thật.
  const fit = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(-middle.x, -box.min.y, -middle.z));

  const group = new THREE.Group(), tint = new THREE.Color();
  group.name = file;
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = object.material as THREE.MeshStandardMaterial, color = colors[source.name];
    const list = typeof color === "string" ? [color] : color;
    const geometry = (object.geometry as THREE.BufferGeometry).clone().applyMatrix4(object.matrixWorld).applyMatrix4(fit);
    const material = toon({ map: source.map, color: list ? "#ffffff" : source.color, side: source.side });
    const mesh = new THREE.InstancedMesh(geometry, material, places.length);
    placeAll(mesh, places);
    if (list) places.forEach((_, index) => mesh.setColorAt(index, tint.set(list[index % list.length])));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}
