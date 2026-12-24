import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COLORS, LANTERN, LANTERN_POLES, LANTERN_STRINGS } from "../data/world";
import { paint, type Batch } from "./Batch";
import { sway } from "./toon";

/** Dựng cột và dây đèn. Trả về mọi điểm treo đèn, gồm cả điểm cho sẵn. */
export function addLanternPoles(batch: Batch, ground: (x: number, z: number) => number, extra: THREE.Vector3[]) {
  const hooks = [...extra];
  const tops = LANTERN_POLES.map(({ x, z }) => {
    const y = ground(x, z);
    batch.post(0.1, LANTERN.poleHeight + 0.6, x, y - 0.6, z, COLORS.woodDark, { top: 0.07, solid: { camera: false } });
    batch.box(0.4, 0.2, 0.4, x, y + 0.04, z, COLORS.rock[2]);
    const arm = y + LANTERN.poleHeight - 0.25;
    batch.beam(new THREE.Vector3(x - 0.62, arm, z), new THREE.Vector3(x + 0.62, arm, z), 0.045, COLORS.wood);
    hooks.push(new THREE.Vector3(x - 0.55, arm - 0.05, z), new THREE.Vector3(x + 0.55, arm - 0.05, z));
    return new THREE.Vector3(x, y + LANTERN.poleHeight - 0.05, z);
  });
  for (const [a, b] of LANTERN_STRINGS) {
    const from = tops[a], to = tops[b], parts = (LANTERN.perString + 1) * 2;
    const at = (share: number) => from.clone().lerp(to, share).setY(THREE.MathUtils.lerp(from.y, to.y, share) - LANTERN.sag * 4 * share * (1 - share));
    for (let i = 0; i < parts; i += 1) batch.beam(at(i / parts), at((i + 1) / parts), 0.015, COLORS.woodDark, 3);
    for (let i = 1; i <= LANTERN.perString; i += 1) hooks.push(at(i / (LANTERN.perString + 1)));
  }
  return hooks;
}

/** Tất cả đèn lồng trong một lệnh vẽ. Vật liệu tự sáng, không cần đèn điểm. */
export function lanternMesh(hooks: THREE.Vector3[]) {
  const r = LANTERN.size;
  const body = new THREE.SphereGeometry(r, 12, 8).scale(1, 0.86, 1).translate(0, -r * 1.35, 0);
  const lit = paint(body, "#ffffff");
  // Giữa đèn sáng hơn hai đầu, thêm khía dọc như nan tre.
  const points = lit.getAttribute("position"), colors = lit.getAttribute("color");
  for (let i = 0; i < points.count; i += 1) {
    const mid = 1 - Math.abs(points.getY(i) + r * 1.35) / r;
    const rib = Math.round((Math.atan2(points.getZ(i), points.getX(i)) / Math.PI) * 6) % 2 ? 0.9 : 1.05;
    colors.setXYZ(i, (0.85 + mid * 0.5) * rib, (0.7 + mid * 0.6) * rib, (0.6 + mid * 0.6) * rib);
  }
  const geometry = mergeGeometries([
    lit,
    paint(new THREE.CylinderGeometry(r * 0.42, r * 0.5, r * 0.24, 8).translate(0, -r * 0.5, 0), "#5a3a1c"),
    paint(new THREE.CylinderGeometry(r * 0.5, r * 0.42, r * 0.24, 8).translate(0, -r * 2.2, 0), "#5a3a1c"),
    paint(new THREE.CylinderGeometry(0.012, 0.012, r * 0.5, 3).translate(0, -r * 0.25, 0), "#5a3a1c"),
    paint(new THREE.ConeGeometry(r * 0.2, r * 0.95, 5).translate(0, -r * 2.75, 0), "#ffcf8a"),
  ]);
  const mesh = new THREE.InstancedMesh(geometry, sway(new THREE.MeshBasicMaterial({ vertexColors: true }), 0.09, { hanging: true }), hooks.length);
  const matrix = new THREE.Matrix4(), color = new THREE.Color();
  hooks.forEach((hook, index) => {
    mesh.setMatrixAt(index, matrix.makeTranslation(hook.x, hook.y, hook.z));
    mesh.setColorAt(index, color.set(COLORS.lanterns[(index * 5) % COLORS.lanterns.length]));
  });
  mesh.computeBoundingSphere();
  mesh.name = "đèn lồng";
  return mesh;
}
