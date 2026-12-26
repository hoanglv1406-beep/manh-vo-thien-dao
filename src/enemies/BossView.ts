import * as THREE from "three";
import { smooth } from "../core/random";
import { plainWhenFar } from "../player/HeroRig";
import { BOSS, DUEL, SLAM } from "../data/boss";
import type { Boss } from "./Boss";
import { CRACK_PARTS, createBoss } from "./BossModel";
import { HIDDEN } from "../player/skeleton";

const { clamp, smoothstep } = THREE.MathUtils;
/** Xa sân đền hơn chừng này mét thì không vẽ. */
const DRAW_REACH = 62;

/** Dáng đích trong khung hình này. Góc là radian, tay số âm là giơ ra trước rồi lên cao. */
interface Pose {
  drop: number; push: number; lean: number; tilt: number; twist: number; head: number;
  armL: number; sideL: number; foreL: number; armR: number; sideR: number; foreR: number;
  bell: number; glow: number; rate: number;
}

/** Vẽ pho tượng: đọc trạng thái luật, đặt xương. */
export class BossView {
  private readonly model = createBoss();
  readonly group = this.model.group;
  private readonly now: Pose = { ...asleep(0), rate: 1 };
  private readonly at = new THREE.Vector3();
  private time = 0;
  private swing = 0;
  private swingSpeed = 0;
  private shellLeft = 1;

  constructor(private readonly boss: Boss) {}

  /** Gõ chuông: chuông lắc mạnh rồi tắt dần. */
  ring(power: number) { this.swingSpeed += power; }

  update(dt: number, alpha: number, feet: THREE.Vector3) {
    const { boss, group, now, at, model: { joints, shell, cracks, look } } = this;
    group.visible = boss.state !== "gone" && Math.hypot(feet.x - DUEL.center.x, feet.z - DUEL.center.z) < DRAW_REACH;
    if (!group.visible) return;
    plainWhenFar(group, boss.position.distanceTo(feet));
    const t = this.time += dt, goal = pose(boss, t), share = smooth(goal.rate, dt);
    for (const key of Object.keys(now) as (keyof Pose)[]) now[key] += (goal[key] - now[key]) * share;

    boss.renderPosition(alpha, at);
    const facing = boss.renderFacing(alpha), step = Math.sin(boss.travelled * 1.7), walking = boss.state === "walk" ? 1 : 0, shiver = boss.state === "breaking" || (boss.state === "dying" && boss.time < 1.2) ? Math.sin(t * 70) * 0.045 : 0;
    joints.root.position.set(at.x + Math.sin(facing) * now.push + shiver, at.y + Math.abs(step) * 0.07 * walking, at.z + Math.cos(facing) * now.push);
    joints.root.rotation.set(0, facing, 0);
    // Khuỵu xuống: thân hạ thấp, chân lún vào nền nên trông như quỳ
    joints.hips.position.y = 1.2 + now.drop;
    joints.legL.position.y = joints.legR.position.y = 1.2 + now.drop;
    joints.legL.rotation.x = step * 0.42 * walking - now.lean * 0.25;
    joints.legR.rotation.x = -step * 0.42 * walking - now.lean * 0.25;
    joints.hips.rotation.set(0, now.twist * 0.25, 0);
    joints.torso.rotation.set(now.lean, now.twist * 0.75, now.tilt + step * 0.05 * walking, "YXZ");
    joints.head.rotation.set(now.head, -now.twist * 0.55, 0);
    joints.armL.rotation.set(now.armL + step * 0.3 * walking, 0, now.sideL);
    joints.foreL.rotation.set(now.foreL, 0, 0);
    joints.armR.rotation.set(now.armR - step * 0.3 * walking, 0, now.sideR);
    joints.foreR.rotation.set(now.foreR, 0, 0);

    // Chuông là một con lắc: mọi cú khựng của thân làm nó đung đưa
    this.swingSpeed += (-this.swing * 42 - this.swingSpeed * 1.5) * dt;
    this.swing = clamp(this.swing + this.swingSpeed * dt, -0.8, 0.8);
    // Không cho chuông đung đưa lọt vào trong ngực
    joints.bell.rotation.set(Math.min(0.06, this.swing - now.lean * 0.6), 0, this.swing * 0.35);
    joints.bell.scale.setScalar(now.bell);

    const whole = !boss.second || (boss.state === "breaking" && boss.time < BOSS.second.breaking * 0.55);
    this.shellLeft = whole ? 1 : 0;
    for (const bone of shell) bone.scale.setScalar(this.shellLeft || HIDDEN);
    const broken = boss.state === "breaking" && whole ? BOSS.cracks : boss.cracks;
    cracks.forEach((bone, i) => bone.scale.setScalar(i < Math.round(broken * CRACK_PARTS) ? 1 : HIDDEN));
    if (boss.state === "dying") joints.root.scale.setScalar(Math.max(HIDDEN, 1 - smoothstep(boss.time, BOSS.dying * 0.72, BOSS.dying)));
    else joints.root.scale.setScalar(1);
    look.set(boss.flash * 0.6, now.glow, boss.marks.has("mist") || boss.slow > 0 ? 0.8 : 0, boss.marks.has("ember") || boss.burn.left > 0 ? 0.45 + Math.sin(t * 14) * 0.25 : 0);
  }
}

function asleep(t: number): Pose {
  return { drop: -0.72, push: 0, lean: 0.4, tilt: 0.04, twist: 0, head: 0.5, armL: -0.62, sideL: 0.12, foreL: -0.35, armR: -0.66, sideR: -0.14, foreR: -0.3, bell: 1, glow: 0.12 + Math.sin(t * 1.1) * 0.05, rate: 5 };
}

function pose(boss: Boss, t: number): Pose {
  const { state, time, second, windup } = boss, breath = Math.sin(t * 1.5);
  const stand: Pose = { drop: 0, push: 0, lean: 0.1 + breath * 0.015, tilt: 0, twist: 0, head: 0.02, armL: -0.18, sideL: 0.24, foreL: -0.5, armR: -0.12, sideR: -0.26, foreR: -0.42, bell: 1, glow: second ? 0.52 : 0.4, rate: 9 };
  if (state === "asleep") return asleep(t);
  if (state === "rising") {
    if (time < 0.9) return { ...asleep(t), drop: -0.55 + time * 0.3, head: 0.1, glow: 0.5, rate: 5 };
    return { ...stand, lean: -0.22, head: -0.35, armL: -0.7, sideL: 1, armR: -0.7, sideR: -1, bell: 1.15, glow: 0.75, rate: 7 };
  }
  if (state === "windup") {
    // Tới tư thế báo hiệu thật sớm rồi giữ nguyên và rực dần, để đọc được ngay từ đầu.
    const share = time / windup, held = smoothstep(share, 0, 0.45), shiver = Math.sin(time * 55) * 0.02 * share, glow = 0.45 + 0.7 * share;
    if (boss.move === "slam") return { ...stand, lean: -0.3 * held, twist: -0.42 * held, tilt: shiver, head: 0.25, armR: -2.85, sideR: -0.18, foreR: -0.35, armL: -0.9, sideL: 0.35, glow, rate: 10 };
    if (boss.move === "sweep") return { ...stand, lean: 0.12, twist: -1.35 * held, tilt: shiver, head: 0.05, armR: -1.1, sideR: -1.25, foreR: -0.2, armL: -1.1, sideL: 0.2, foreL: -1, glow, rate: 10 };
    return { ...stand, drop: -0.12, lean: -0.26 * held, tilt: shiver, head: -0.4, armL: -0.5, sideL: 1.45, foreL: -0.2, armR: -0.5, sideR: -1.45, foreR: -0.2, bell: 1 + 0.42 * share + Math.sin(time * 40) * 0.03 * share, glow, rate: 9 };
  }
  if (state === "recover") {
    const back = smoothstep(time, 0.35, BOSS.moves[boss.move].recover), hit = 1 - back, quick = time < 0.16 ? 34 : 8;
    if (boss.move === "slam") return { ...stand, drop: -0.5 * hit, push: Math.max(0, boss.ahead - SLAM.nearest) * 0.62 * hit, lean: 0.1 + 0.62 * hit, twist: 0.3 * hit, head: -0.25 * hit, armR: -0.95 * hit - 0.12, sideR: 0.05, foreR: -0.15, glow: 0.4 + 0.3 * hit, rate: quick };
    if (boss.move === "sweep") return { ...stand, lean: 0.1 + 0.22 * hit, twist: 1.45 * hit, armR: -1.35 * hit - 0.12, sideR: -0.5, foreR: -0.1, armL: 0.4 * hit, glow: 0.4 + 0.3 * hit, rate: quick };
    return { ...stand, drop: -0.3 * hit, lean: 0.1 + 0.3 * hit, head: 0.2 * hit, armL: -1.1 * hit, sideL: -0.1, foreL: -1.1, armR: -1.1 * hit, sideR: 0.1, foreR: -1.1, bell: 1 - 0.08 * hit, glow: 0.4 + 0.3 * hit, rate: quick };
  }
  if (state === "stunned") return { ...asleep(t), lean: 0.52, tilt: Math.sin(t * 3.4) * 0.1, head: 0.42 + Math.sin(t * 3.4 + 1) * 0.12, armL: 0.05, armR: 0.05, glow: 0.14, rate: 7 };
  if (state === "breaking") {
    if (time < BOSS.second.breaking * 0.55) return { ...stand, drop: -0.35, lean: 0.35, head: 0.4, armL: -1.2, sideL: -0.25, foreL: -1.5, armR: -1.2, sideR: 0.25, foreR: -1.5, glow: 0.6 + time * 0.4, rate: 9 };
    return { ...stand, lean: -0.34, head: -0.5, armL: -0.6, sideL: 1.4, foreL: -0.2, armR: -0.6, sideR: -1.4, foreR: -0.2, bell: 1.25, glow: 0.95, rate: 16 };
  }
  if (state === "dying") return { ...stand, drop: -0.35 - Math.max(0, time - 0.9) * 1.1, lean: 0.35 + time * 0.16, tilt: 0.1 + time * 0.07, head: 0.6, armL: 0.1, armR: 0.1, glow: 0.8 * Math.max(0, 1 - time / 1.6), rate: 5 };
  return stand;
}
