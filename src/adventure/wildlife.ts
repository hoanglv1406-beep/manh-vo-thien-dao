import * as THREE from "three";
import { DRAGONFLIES, EGRETS } from "../data/scenery";
import { TIERS } from "../data/terraces";
import type { Part } from "../player/HeroRig";
import { groundInfo, spot, tierY } from "../world/terraces/shape";
import type { PropRig } from "./propRig";
import { HIDDEN } from "../player/skeleton";

const WHITE = "#fbfaf2", GREY = "#e3e6e2", LEG = "#3f3a3c", BEAK = "#efb13c";
const WINGS = ["#cfeef2", "#f2e3b8"], BODIES = ["#d8472f", "#2f86a8"];

const egretBody = (): Part[] => [
  [new THREE.SphereGeometry(0.15, 6, 5).scale(0.72, 0.78, 1.45).rotateX(-0.28).translate(0, 0.52, 0), WHITE],
  [new THREE.ConeGeometry(0.075, 0.24, 5).rotateX(-Math.PI / 2 - 0.3).translate(0, 0.47, -0.25), GREY],
];
/** Cổ cong chữ S, đầu và mỏ, gốc ở chỗ cổ nối vào thân. */
const egretNeck = (): Part[] => {
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.11, 0.09], [0, 0.22, 0.03], [0, 0.35, 0.05]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return [
    [new THREE.TubeGeometry(curve, 5, 0.034, 4), WHITE], [new THREE.SphereGeometry(0.055, 5, 4).scale(0.85, 0.9, 1.2).translate(0, 0.37, 0.07), WHITE],
    [new THREE.ConeGeometry(0.02, 0.19, 4).rotateX(Math.PI / 2 + 0.12).translate(0, 0.36, 0.21), BEAK],
  ];
};
const egretLegs = (): Part[] => [-1, 1].map(side => [new THREE.CylinderGeometry(0.011, 0.011, 0.44, 4).translate(side * 0.045, -0.22, 0), LEG]);
/** Một cánh dang ngang, gốc ở vai. */
const egretWing = (side: number): Part[] => {
  const wing = new THREE.BufferGeometry(), x = side, p = [[0, 0, 0.13], [0, 0, -0.16], [0.34 * x, 0.02, -0.2], [0.36 * x, 0.02, 0.13], [0.74 * x, 0, -0.13]].flat();
  wing.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  wing.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(10), 2));
  wing.setIndex(side > 0 ? [0, 3, 1, 1, 3, 2, 3, 4, 2] : [0, 1, 3, 1, 2, 3, 3, 2, 4]);
  wing.computeVertexNormals();
  return [[wing, WHITE]];
};
const flyBody = (hue: string): Part[] => [
  [new THREE.CylinderGeometry(0.009, 0.014, 0.22, 5).rotateX(Math.PI / 2).translate(0, 0, -0.1), hue], [new THREE.SphereGeometry(0.03, 5, 4).translate(0, 0.005, 0.045), hue], [new THREE.SphereGeometry(0.024, 5, 4).translate(0, 0.01, 0.085), "#3a2b28"],
];
const flyWings = (hue: string): Part[] => [[1, 0.05], [1, -0.015], [-1, 0.05], [-1, -0.015]].map(([side, z]) => [new THREE.CircleGeometry(0.1, 6).scale(1, 0.24, 1).rotateX(-Math.PI / 2).rotateY(side * (z > 0 ? 0.22 : -0.16)).translate(side * 0.1, 0.02, z), hue]);

/** Bàn chân cò chạm bùn hoặc bờ; chuồn chuồn thì lượn trên mặt nước. */
const footing = (x: number, z: number) => groundInfo(x, z).y;

interface Egret { root: THREE.Bone; neck: THREE.Bone; legs: THREE.Bone; wings: THREE.Bone[]; at: THREE.Vector3; from: THREE.Vector3; perch: number; /** Đã bay bao lâu, và cả chặng mất bao lâu; 0 là đang đậu. */ time: number; trip: number; turn: number; beat: number }
interface Fly { root: THREE.Bone; wings: THREE.Bone; at: THREE.Vector3; home: THREE.Vector3; goal: THREE.Vector3; wait: number; beat: number }

/** Cò trắng và chuồn chuồn, là vài xương trong SkinnedMesh chung của ruộng nên không thêm lệnh vẽ. */
export class Wildlife {
  readonly egrets: Egret[];
  readonly flies: Fly[];
  readonly perches = EGRETS.perches.map(({ angle, out }) => { const { x, z } = spot(angle, out); return new THREE.Vector3(x, footing(x, z), z); });
  private time = 0;

  constructor({ joint, attach }: PropRig, group: THREE.Object3D, roving: Map<THREE.Bone, THREE.Vector3>) {
    this.egrets = Array.from({ length: EGRETS.count }, (_, i): Egret => {
      const perch = i * 2, at = this.perches[perch].clone(), root = joint(group, at.x, at.y, at.z, i * 1.9), neck = joint(root, 0, 0.6, 0.16), legs = joint(root, 0, 0.44, 0), wings = [-1, 1].map(side => joint(root, side * 0.07, 0.6, 0.02));
      attach(root, egretBody());
      attach(neck, egretNeck());
      attach(legs, egretLegs(), { outline: false });
      wings.forEach((wing, j) => attach(wing, egretWing(j ? 1 : -1)));
      for (const bone of [root, neck, legs, ...wings]) roving.set(bone, at);
      return { root, neck, legs, wings, at, from: at.clone(), perch, time: 0, trip: 0, turn: i * 1.9, beat: i * 1.7 };
    });
    this.flies = DRAGONFLIES.homes.flatMap(({ angle, out }, i) => Array.from({ length: DRAGONFLIES.pair }, (_, j): Fly => {
      const { x, z } = spot(angle, out), home = new THREE.Vector3(x, tierY(groundInfo(x, z).tier) + TIERS.water + 0.75, z), at = home.clone(), root = joint(group, x, home.y, z), wings = joint(root, 0, 0, 0);
      attach(root, flyBody(BODIES[(i + j) % 2]), { outline: false });
      attach(wings, flyWings(WINGS[(i + j) % 2]), { outline: false, glow: 0.35 });
      for (const bone of [root, wings]) roving.set(bone, at);
      return { root, wings, at, home, goal: home.clone(), wait: i * 0.4 + j, beat: i * 2.3 + j };
    }));
  }

  /** dt = 0 khi tạm dừng. lively: mức Thấp thì cất chuồn chuồn. */
  update(dt: number, feet: THREE.Vector3, lively: boolean) {
    const time = this.time += dt;
    for (const egret of this.egrets) this.moveEgret(egret, dt, feet);
    for (const fly of this.flies) {
      const { root, wings, at, home, goal, beat } = fly;
      root.scale.setScalar(lively ? 0.95 : HIDDEN);
      if (!lively) continue;
      if ((fly.wait -= dt) < 0) {
        // Lượn kiểu chuồn chuồn: đứng yên một chỗ rồi phóng vụt sang chỗ khác
        const a = Math.random() * Math.PI * 2, far = Math.random() * DRAGONFLIES.reach;
        goal.set(home.x + Math.sin(a) * far, home.y + (Math.random() - 0.4) * 0.7, home.z + Math.cos(a) * far);
        fly.wait = 0.9 + Math.random() * 2.2;
      }
      const dx = goal.x - at.x, dz = goal.z - at.z;
      if (dx * dx + dz * dz > 0.02) root.rotation.y = Math.atan2(dx, dz);
      at.lerp(goal, 1 - Math.exp(-dt * 4.5));
      root.position.set(at.x, at.y + Math.sin(time * 5 + beat) * 0.03, at.z);
      wings.rotation.z = Math.sin(time * 70 + beat) * 0.35;
    }
  }

  /** Chỗ đáp trống, đủ xa người chơi, gần con cò nhất. */
  private refuge(egret: Egret, feet: THREE.Vector3) {
    let best = -1, near = Infinity;
    this.perches.forEach((perch, i) => {
      if (this.egrets.some(other => other.perch === i) || perch.distanceTo(feet) < EGRETS.clear) return;
      const away = perch.distanceTo(egret.at);
      if (away < near) { near = away; best = i; }
    });
    return best;
  }

  private moveEgret(egret: Egret, dt: number, feet: THREE.Vector3) {
    const { root, neck, legs, wings, at, from, beat } = egret, { time } = this;
    if (!egret.trip && at.distanceTo(feet) < EGRETS.shy) {
      const next = this.refuge(egret, feet);
      if (next >= 0) { egret.perch = next; from.copy(at); egret.time = 0; egret.trip = Math.max(1.6, at.distanceTo(this.perches[next]) / EGRETS.speed); }
    }
    let air = 0;
    if (egret.trip) {
      const goal = this.perches[egret.perch], t = Math.min(1, (egret.time += dt) / egret.trip), ease = t * t * (3 - 2 * t);
      air = Math.min(1, Math.min(t * egret.trip * 2.5, (1 - t) * egret.trip * 2));
      at.lerpVectors(from, goal, ease).y += Math.sin(Math.PI * t) * EGRETS.lift;
      egret.turn = Math.atan2(goal.x - from.x, goal.z - from.z);
      if (t >= 1) egret.trip = 0;
    }
    const flap = Math.sin(time * 9 + beat), peck = air ? 0 : THREE.MathUtils.smoothstep(Math.sin(time * 0.55 + beat * 2.1), 0.86, 0.97);
    root.position.copy(at);
    root.rotation.set(air * 0.12 + peck * 0.5, egret.turn + (air ? 0 : Math.sin(time * 0.23 + beat) * 0.5), 0, "YXZ");
    if (air) root.position.y += flap * -0.05 * air;
    // Bay thì cổ rụt, chân duỗi ra sau; đứng thì thỉnh thoảng cúi mổ
    neck.rotation.x = air * 0.95 + peck * 1.25;
    neck.scale.setScalar(1 - air * 0.18);
    legs.rotation.x = air * 1.45 - peck * 0.5;
    wings.forEach((wing, i) => {
      const side = i ? 1 : -1;
      // Khép: cánh áp dọc thân, thu ngắn lại
      wing.rotation.set(0, side * 1.42 * (1 - air), side * (air * flap * 0.75 - (1 - air) * 0.35), "YXZ");
      wing.scale.set(0.5 + air * 0.5, 1, 1);
    });
  }
}
