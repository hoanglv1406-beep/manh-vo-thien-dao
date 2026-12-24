import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { COLORS, FLYING_KITES } from "../data/world";
import { paint } from "./Batch";
import { toon } from "./toon";

type Shape = "leaf" | "moon";

/** Diều dẹt nhìn theo trục z. "moon" là dáng diều sáo cong như trăng, "leaf" là dáng diều lá. */
export function kiteGeometry(shape: Shape, size: number, [main, trim]: [number, number], tails = true) {
  const parts: THREE.BufferGeometry[] = [], plate = (outline: THREE.Vector2[], z: number, color: string) =>
    parts.push(paint(new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.03, bevelEnabled: false }).translate(0, 0, z), color));
  const crescent = (wide: number, rise: number, dip: number) => {
    const points: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i += 1) { const t = i / 12; points.push(new THREE.Vector2((t * 2 - 1) * wide, rise * Math.sin(Math.PI * t) - 0.2 * wide * (t * 2 - 1) ** 2)); }
    for (let i = 11; i > 0; i -= 1) { const t = i / 12; points.push(new THREE.Vector2((t * 2 - 1) * wide, -dip * Math.sin(Math.PI * t) - 0.2 * wide * (t * 2 - 1) ** 2)); }
    return points;
  };
  const leaf = (wide: number, high: number) => [[0, high], [wide * 0.62, high * 0.45], [wide, -0.05 * high], [wide * 0.55, -0.55 * high], [0, -high], [-wide * 0.55, -0.55 * high], [-wide, -0.05 * high], [-wide * 0.62, high * 0.45]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const cloth = COLORS.cloth;
  if (shape === "moon") {
    plate(crescent(size, size * 0.3, size * 0.16), 0, cloth[main]);
    plate(crescent(size * 0.66, size * 0.19, size * 0.08), 0.02, cloth[trim]);
    plate(crescent(size * 0.42, size * 0.16, size * 0.12).map(p => p.setY(p.y - size * 0.5)), 0, cloth[main]);
    // Bộ sáo gắn trên lưng diều
    for (let i = 0; i < 3; i += 1) parts.push(paint(new THREE.CylinderGeometry(size * 0.035, size * 0.035, size * (0.5 - i * 0.12), 7).rotateZ(Math.PI / 2).translate(0, size * (0.36 + i * 0.09), 0.05), COLORS.bamboo));
  } else {
    plate(leaf(size * 0.72, size), 0, cloth[main]);
    plate(leaf(size * 0.42, size * 0.62), 0.02, cloth[trim]);
  }
  parts.push(paint(new THREE.CylinderGeometry(size * 0.016, size * 0.016, size * 1.7, 4).translate(0, 0, -0.03), COLORS.woodDark));
  if (tails) {
    for (const x of [-0.16, 0.16]) {
      for (let i = 0; i < 6; i += 1) {
        parts.push(paint(new THREE.BoxGeometry(size * 0.07, size * 0.24, 0.015).rotateZ(Math.sin(i * 1.3 + x * 9) * 0.35)
          .translate(size * x + Math.sin(i * 1.1) * size * 0.05, -size * (0.95 + i * 0.23), 0), cloth[i % 2 ? main : trim]));
      }
    }
  }
  return mergeGeometries(parts);
}

/** Diều bay trên làng, mỗi con có dây neo xuống đất. */
export function createFlyingKites(anchorHeight: (x: number, z: number, ground: string) => number) {
  const group = new THREE.Group();
  group.name = "diều";
  const material = toon({ vertexColors: true, side: THREE.DoubleSide });
  const count = FLYING_KITES.length, line = new Float32Array(count * 6);
  const strings = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#f5efdc", transparent: true, opacity: 0.75 }));
  strings.geometry.setAttribute("position", new THREE.BufferAttribute(line, 3));
  strings.frustumCulled = false;
  const kites = FLYING_KITES.map((plan, index) => {
    const mesh = new THREE.Mesh(kiteGeometry(plan.shape, plan.size, plan.colors), material);
    mesh.castShadow = true;
    const anchor = new THREE.Vector3(plan.x, anchorHeight(plan.x, plan.z, plan.ground), plan.z);
    anchor.toArray(line, index * 6);
    group.add(mesh);
    return { mesh, anchor, plan };
  });
  group.add(strings);
  return {
    group,
    update(time: number) {
      kites.forEach(({ mesh, anchor, plan }, i) => {
        const t = time * 0.55 + i * 2.1;
        mesh.position.set(anchor.x + plan.lean * 0.55 + Math.sin(t) * 1.6, anchor.y + plan.height + Math.sin(t * 1.7) * 0.8, anchor.z - plan.lean * 0.8 + Math.cos(t * 0.8) * 1.2);
        mesh.rotation.set(-0.45 + Math.sin(t * 1.9) * 0.08, 0.35 + Math.sin(t * 0.7) * 0.2, Math.sin(t * 1.3) * 0.16);
        mesh.position.toArray(line, i * 6 + 3);
      });
      strings.geometry.getAttribute("position").needsUpdate = true;
    },
  };
}
