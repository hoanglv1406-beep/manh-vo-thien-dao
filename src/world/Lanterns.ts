import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COLORS, LANTERN, LANTERN_POLES, LANTERN_STRINGS } from "../data/world";
import { paint, type Batch } from "./Batch";
import type { Fader } from "./Fade";
import { addHull, outlineMaterial } from "./Outline";
import { fadeable, patch, windTime } from "./toon";

/** Chỗ buộc dây treo, và dây dài bao nhiêu. */
export interface Hook { at: THREE.Vector3; cord: number }

/** Dựng cột và dây chăng. Trả về mọi chỗ treo đèn, gồm cả những chỗ cho sẵn. */
export function addLanternPoles(batch: Batch, ground: (x: number, z: number) => number, extra: Hook[], poles: readonly { x: number; z: number }[] = LANTERN_POLES, strings: readonly [number, number][] = LANTERN_STRINGS) {
  const hooks = [...extra];
  const tops = poles.map(({ x, z }) => {
    const y = ground(x, z), top = y + LANTERN.poleHeight, arm = top - 0.25;
    batch.post(0.11, LANTERN.poleHeight + 0.6, x, y - 0.6, z, COLORS.woodDark, { top: 0.075, solid: { camera: false } });
    batch.box(0.4, 0.2, 0.4, x, y + 0.04, z, COLORS.rock[2]);
    batch.beam(new THREE.Vector3(x - 0.78, arm, z), new THREE.Vector3(x + 0.78, arm, z), 0.05, COLORS.wood);
    for (const side of [-1, 1]) {
      // Thanh chống chéo và vòng dây buộc quanh xà
      batch.beam(new THREE.Vector3(x + side * 0.07, arm - 0.42, z), new THREE.Vector3(x + side * 0.42, arm - 0.02, z), 0.03, COLORS.wood);
      batch.beam(new THREE.Vector3(x + side * 0.655, arm, z), new THREE.Vector3(x + side * 0.725, arm, z), 0.064, COLORS.rope, 6);
      hooks.push({ at: new THREE.Vector3(x + side * 0.69, arm - 0.05, z), cord: LANTERN.armCord });
    }
    return new THREE.Vector3(x, top - 0.05, z);
  });
  for (const [a, b] of strings) {
    const from = tops[a], to = tops[b], parts = (LANTERN.perString + 1) * 3;
    const at = (share: number) => from.clone().lerp(to, share).setY(THREE.MathUtils.lerp(from.y, to.y, share) - LANTERN.sag * 4 * share * (1 - share));
    for (let i = 0; i < parts; i += 1) batch.beam(at(i / parts), at((i + 1) / parts), LANTERN.rope, COLORS.woodDark, 4);
    for (let i = 1; i <= LANTERN.perString; i += 1) hooks.push({ at: at(i / (LANTERN.perString + 1)), cord: LANTERN.cord });
  }
  return hooks;
}

/**
 * Dây treo là phần y từ 0 tới 1 của khối, kéo dài theo thuộc tính cord; thân đèn nằm dưới y = 0.
 * Cả hai đung đưa quanh chỗ buộc, nên dây luôn dính vào đèn.
 */
function hang<T extends THREE.Material>(material: T): T {
  return patch(material, "hang", shader => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float windTime;\nattribute float cord;")
      .replace("#include <begin_vertex>", /* glsl */ `
        #include <begin_vertex>
        {
          transformed.y = transformed.y > 0.0 ? (transformed.y - 1.0) * cord : transformed.y - cord;
          vec2 at = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float gust = sin(windTime * 1.7 + at.x * 0.22 + at.y * 0.17) + 0.45 * sin(windTime * 4.1 + at.x * 0.9 - at.y * 0.6);
          transformed.xz -= gust * transformed.y * vec2(0.075, 0.04);
        }`);
  });
}

/** Tất cả đèn lồng: một lệnh vẽ, thêm một cho viền. Vật liệu tự sáng, không cần đèn điểm. */
export function lanternMeshes(hooks: Hook[], fader: Fader) {
  const r = LANTERN.size, middle = -r * 1.12;
  const lit = paint(new THREE.SphereGeometry(r, 12, 6).scale(1, 0.88, 1).translate(0, middle, 0), "#ffffff");
  // Giữa đèn sáng hơn hai đầu, thêm khía dọc như nan tre.
  const points = lit.getAttribute("position"), colors = lit.getAttribute("color");
  for (let i = 0; i < points.count; i += 1) {
    const mid = 1 - Math.abs(points.getY(i) - middle) / r;
    const rib = Math.round((Math.atan2(points.getZ(i), points.getX(i)) / Math.PI) * 6) % 2 ? 0.92 : 1.05;
    colors.setXYZ(i, (0.85 + mid * 0.5) * rib, (0.7 + mid * 0.6) * rib, (0.6 + mid * 0.6) * rib);
  }
  const solid = mergeGeometries([
    lit,
    paint(new THREE.CylinderGeometry(r * 0.42, r * 0.5, r * 0.24, 8).translate(0, -r * 0.22, 0), "#5a3a1c"),
    paint(new THREE.CylinderGeometry(r * 0.5, r * 0.42, r * 0.24, 8).translate(0, -r * 2.02, 0), "#5a3a1c"),
    paint(new THREE.ConeGeometry(r * 0.17, r * 0.9, 6).translate(0, -r * 2.62, 0), "#ffcf8a"),
  ]);
  // Quai cong trên nắp đèn, dây treo và nút buộc ở đầu dây
  const geometry = mergeGeometries([
    solid,
    paint(new THREE.TorusGeometry(r * 0.32, 0.013, 3, 6, Math.PI).translate(0, -r * 0.24, 0), "#3d2614"),
    paint(new THREE.CylinderGeometry(0.017, 0.017, 1, 4, 1, true).translate(0, 0.5, 0), "#3d2614"),
    paint(new THREE.OctahedronGeometry(0.038, 0).translate(0, -0.001 - 0.036, 0), "#3d2614"),
  ]);
  const cords = new THREE.InstancedBufferAttribute(new Float32Array(hooks.map(hook => hook.cord)), 1);
  const mesh = new THREE.InstancedMesh(geometry, fadeable(hang(new THREE.MeshBasicMaterial({ vertexColors: true })), { each: true }), hooks.length);
  const line = new THREE.InstancedMesh(addHull(solid.clone()), hang(outlineMaterial({ each: true })), hooks.length);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  for (const copy of [mesh, line]) {
    copy.geometry.setAttribute("cord", cords);
    hooks.forEach(({ at }, index) => {
      copy.setMatrixAt(index, matrix.makeTranslation(at.x, at.y, at.z));
      copy.setColorAt(index, color.set(COLORS.lanterns[(index * 5) % COLORS.lanterns.length]));
    });
    copy.computeBoundingSphere();
    // Khối gốc cao tới y = 1 nên quả cầu bao đã thừa chỗ phía trên, chỉ thiếu phần dây kéo xuống.
    copy.boundingSphere!.radius += 1;
  }
  mesh.name = "đèn lồng";
  fader.add(hooks.map(({ at, cord }) => new THREE.Sphere(at.clone().setY(at.y - cord + middle), r * 1.3)), 1.5, mesh, line);
  return [mesh, line];
}
