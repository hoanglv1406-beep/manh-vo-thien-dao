import * as THREE from "three";
import { FLOCK, FLOCKS } from "../data/fieldQuest";
import { TIERS } from "../data/terraces";
import type { Part } from "../player/HeroRig";
import { groundInfo, spot, tierY } from "../world/terraces/shape";
import type { Fields } from "./Fields";
import type { Progress } from "./Progress";
import type { PropRig } from "./propRig";
import { HIDDEN } from "../player/skeleton";

interface Duck { bone: THREE.Bone; at: THREE.Vector3; flock: number; /** Chỗ quanh tâm đàn. */ x: number; z: number; beat: number }
/** Vịt cỏ: thân nâu nhạt, đầu xanh hoặc nâu. */
const duckParts = (drake: boolean): Part[] => [
  [new THREE.SphereGeometry(0.17, 8, 6).scale(0.85, 0.74, 1.3).translate(0, 0.15, 0), drake ? "#efe6d2" : "#c79a63"],
  [new THREE.ConeGeometry(0.09, 0.2, 5).rotateX(-Math.PI / 2 - 0.5).translate(0, 0.22, -0.23), drake ? "#4a3a34" : "#9c7244"],
  ...[-1, 1].map(side => [new THREE.SphereGeometry(0.11, 6, 4).scale(0.35, 0.62, 1.25).translate(side * 0.13, 0.18, -0.03), drake ? "#b9a88a" : "#a87d4c"] as Part),
  [new THREE.CylinderGeometry(0.05, 0.065, 0.2, 6).rotateX(0.25).translate(0, 0.3, 0.17), drake ? "#2f7d5c" : "#c79a63"],
  [new THREE.SphereGeometry(0.085, 7, 5).translate(0, 0.41, 0.21), drake ? "#2f7d5c" : "#b0824d"],
  [new THREE.BoxGeometry(0.075, 0.03, 0.12).translate(0, 0.39, 0.32), "#f2a33a"],
];

/** Ba đàn vịt của Bé Nếp. Xương nằm chung mesh với FieldsView. */
export class Ducks {
  private readonly ducks: Duck[] = [];
  /** Mỗi đàn đang chạy về được bao lâu rồi; vô cùng là đã về. */
  private readonly running = FLOCKS.map(() => Infinity);
  private time = 0;

  /** roving: nhận thêm chỗ hiện tại của từng con. */
  constructor({ joint, attach }: PropRig, group: THREE.Group, private readonly fields: Fields, private readonly progress: Progress, roving: Map<THREE.Bone, THREE.Vector3>) {
    FLOCKS.forEach((_, flock) => {
      for (let i = 0; i < FLOCK.ducks; i += 1) {
        const a = i * 2.4 + flock, far = i === 0 ? 0 : 0.62 + (i % 2) * 0.3, bone = joint(group, 0, 0, 0, a), at = new THREE.Vector3();
        attach(bone, duckParts(i % 3 === 0));
        this.ducks.push({ bone, at, flock, x: Math.sin(a) * far, z: Math.cos(a) * far, beat: i * 1.3 + flock });
        roving.set(bone, at);
      }
    });
  }

  /** Vừa gọi một đàn: chạy về nhà. */
  call(flock: number) { this.running[flock] = 0; }

  /** Chỗ một con vịt đứng hoặc nổi. */
  private float(x: number, z: number) {
    const { y, wet, tier } = groundInfo(x, z), pool = this.fields.water.surface(x, z);
    return Math.max(y, (wet > 0.3 ? tierY(tier) + TIERS.water : pool ?? -1000) - 0.07);
  }

  /** Đàn còn lạc thì quanh quẩn tại chỗ; gọi rồi thì chạy một đoạn, sau đó bơi trong thửa ruộng cạnh Bé Nếp. */
  update(dt: number, feet: THREE.Vector3) {
    this.time += dt;
    const { fields } = this, home = spot(FLOCK.home.angle, FLOCK.home.out);
    FLOCKS.forEach(({ id }, i) => { if (!this.progress.flocks.has(id)) this.running[i] = Infinity; else if (this.running[i] < FLOCK.time) this.running[i] += dt; });
    for (const duck of this.ducks) {
      const { bone, at, flock, x, z, beat } = duck, lost = fields.flocks[flock], back = this.progress.flocks.has(FLOCKS[flock].id), run = this.running[flock], running = back && run < FLOCK.time;
      let px: number, pz: number, y = 0, turn = bone.rotation.y, size = 1;
      if (running) {
        const dx = home.x - lost.x, dz = home.z - lost.z, far = Math.hypot(dx, dz), gone = Math.max(0, run - (beat % 0.5)) * 3.6;
        px = lost.x + x + (dx / far) * gone; pz = lost.z + z + (dz / far) * gone;
        turn = Math.atan2(dx, dz) + Math.sin(this.time * 9 + beat) * 0.2;
        y = Math.abs(Math.sin(this.time * 13 + beat)) * 0.1;
        size = 1 - THREE.MathUtils.smoothstep(run, FLOCK.time - 0.4, FLOCK.time);
      } else {
        // Bơi vòng quanh chậm rãi, mỗi đàn ở nhà một góc
        const drift = this.time * 0.22 + beat, cx = back ? home.x + (flock - 1) * 1.5 : lost.x, cz = back ? home.z + (flock === 1 ? 0.9 : -0.3) : lost.z;
        px = cx + x + Math.sin(drift) * 0.4; pz = cz + z + Math.cos(drift * 0.8) * 0.4;
        turn = Math.atan2(Math.cos(drift), -Math.sin(drift * 0.8));
        // Có người tới gần thì nhìn theo, đầu gật gù
        if (!back && Math.hypot(feet.x - px, feet.z - pz) < 7) turn = Math.atan2(feet.x - px, feet.z - pz);
        y = Math.sin(this.time * 2.2 + beat) * 0.012;
      }
      at.set(px, this.float(px, pz) + y, pz);
      bone.position.copy(at);
      bone.rotation.set(running ? 0.12 : Math.max(0, Math.sin(this.time * 0.9 + beat * 2) - 0.86) * 2.4, turn, running ? Math.sin(this.time * 13 + beat) * 0.18 : 0, "YXZ");
      bone.scale.setScalar(Math.max(HIDDEN, size));
    }
  }
}
