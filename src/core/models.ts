import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "../world/Batch";
import type { Fader } from "../world/Fade";
import { addHull, outlineMaterial } from "../world/Outline";
import { placeAll, type Place } from "../world/Place";
import { fadeable, toon } from "../world/toon";

const loader = new GLTFLoader();

export interface ModelOptions {
  /** Chiều cao thật, mét. File gốc có đủ mọi cỡ nên luôn phải cho số này. */
  height: number;
  /** Màu mới theo tên vật liệu trong file. */
  colors: Record<string, string>;
  /** Màu nhân thêm, chia lần lượt cho các bản sao. */
  tints: readonly string[];
  fader: Fader;
  /** Tâm và bán kính tán lá, tính theo phần của chiều cao, để mờ dần. */
  crown: { y: number; r: number };
}

/** Nạp một model, dùng lại được mỗi lần dựng vùng. */
export async function loadModel(file: string): Promise<THREE.Object3D> {
  const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${file}`);
  scene.name = file;
  return scene;
}

/** Nhiều bản của một model CC0: gộp mọi mảnh thành một lệnh vẽ và một lệnh viền, tô bóng hoạt hình cho hợp với làng. */
export function instances(scene: THREE.Object3D, places: readonly Place[], { height, colors, tints, fader, crown }: ModelOptions) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), scale = height / (box.max.y - box.min.y), middle = box.getCenter(new THREE.Vector3());
  // Gốc về giữa chân model, đúng cỡ thật.
  const fit = new THREE.Matrix4().makeScale(scale, scale, scale).multiply(new THREE.Matrix4().makeTranslation(-middle.x, -box.min.y, -middle.z));

  const parts: THREE.BufferGeometry[] = [];
  scene.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = object.material as THREE.MeshStandardMaterial;
    parts.push(paint((object.geometry as THREE.BufferGeometry).clone().applyMatrix4(object.matrixWorld).applyMatrix4(fit), colors[source.name] ?? source.color));
  });
  const whole = mergeGeometries(parts), tint = new THREE.Color(), group = new THREE.Group();
  const mesh = new THREE.InstancedMesh(whole, fadeable(toon({ vertexColors: true }), { each: true }), places.length);
  const line = new THREE.InstancedMesh(addHull(whole.clone()), outlineMaterial({ each: true }), places.length);
  for (const copy of [mesh, line]) {
    placeAll(copy, places);
    places.forEach((_, index) => copy.setColorAt(index, tint.set(tints[index % tints.length])));
  }
  mesh.castShadow = mesh.receiveShadow = true;
  fader.add(places.map(({ x, y, z, scale: size }) => new THREE.Sphere(new THREE.Vector3(x, y + height * crown.y * size, z), height * crown.r * size)), 0.5, mesh, line);
  group.name = scene.name;
  group.add(mesh, line);
  return group;
}
