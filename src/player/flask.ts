import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "../world/Batch";
import { toon } from "../world/toon";
import { ball, stick, type Hero, type Part } from "./HeroRig";

/** Bình máu: quả bầu khô thắt eo, dây đỏ, nút tre. Chỉ hiện trong tay phải lúc đang uống nên không tốn lệnh vẽ lúc khác. */
export function createFlask() {
  const parts: Part[] = [
    [ball(0.085, 0, 0, 0, 1, 0.95, 1), "#d9a354"], [ball(0.055, 0, 0.115, 0), "#e6b76a"],
    [new THREE.TorusGeometry(0.043, 0.013, 5, 10).rotateX(Math.PI / 2).translate(0, 0.07, 0), "#c0392b"], [stick(0.02, 0.05).translate(0, 0.18, 0), "#6b8f3a"],
  ];
  const mesh = new THREE.Mesh(mergeGeometries(parts.map(([shape, color]) => paint(shape, color))), toon({ vertexColors: true }));
  mesh.name = "bình máu";
  mesh.visible = false;
  let holder: Hero | null = null;
  return {
    mesh,
    /** Đưa bình vào tay người đang ra sân. on: đang uống. */
    show(hero: Hero, on: boolean) {
      mesh.visible = on;
      if (!on || holder === hero) return;
      holder = hero;
      hero.joints.foreR.add(mesh);
      mesh.position.copy(hero.joints.handR.position);
      // Miệng bình quay về phía mặt
      mesh.rotation.set(-1.9, 0, 0);
    },
  };
}
