import * as THREE from "three";
import { smooth } from "../core/random";
import { FADE } from "../data/look";

const { smoothstep } = THREE.MathUtils;
const segment = new THREE.Line3(), nearest = new THREE.Vector3();

/**
 * Vật instanced to (tán cây, đèn lồng) mờ cả vật, vì chỉ khoét một lỗ thì phần còn lại vẫn choán màn hình.
 * Mỗi vật được ước lượng bằng một quả cầu.
 */
export class Fader {
  private readonly groups: { seen: THREE.InstancedBufferAttribute; balls: THREE.Sphere[]; margin: number }[] = [];

  /** margin: bắt đầu mờ khi camera còn cách mặt cầu chừng này mét. */
  add(balls: THREE.Sphere[], margin: number, ...meshes: THREE.InstancedMesh[]) {
    const seen = new THREE.InstancedBufferAttribute(new Float32Array(balls.length).fill(1), 1);
    seen.setUsage(THREE.DynamicDrawUsage);
    for (const mesh of meshes) mesh.geometry.setAttribute("seen", seen);
    this.groups.push({ seen, balls, margin });
  }

  update(dt: number, eye: THREE.Vector3, lam: THREE.Vector3) {
    segment.set(eye, lam);
    const share = smooth(FADE.rate, dt);
    for (const { seen, balls, margin } of this.groups) {
      let changed = false;
      for (let i = 0; i < balls.length; i += 1) {
        const { center, radius } = balls[i], along = segment.closestPointToPointParameter(center, true);
        const beside = segment.at(along, nearest).distanceTo(center);
        let goal = smoothstep(eye.distanceTo(center), radius * 0.8, radius + margin);
        if (along < FADE.holeStop) goal = Math.min(goal, smoothstep(beside, radius * 0.6, radius + 0.2));
        goal = Math.max(FADE.least, goal);
        const now = seen.getX(i);
        if (Math.abs(goal - now) < 0.004) { if (now !== goal) { seen.setX(i, goal); changed = true; } continue; }
        seen.setX(i, now + (goal - now) * share);
        changed = true;
      }
      if (changed) seen.needsUpdate = true;
    }
  }
}
