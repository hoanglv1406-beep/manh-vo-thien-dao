import * as THREE from "three";
import { angleDelta, smooth } from "../core/random";
import { FOE_RULES, type FoeKind } from "../data/enemies";
import { plainWhenFar } from "../player/HeroRig";
import { DOLL } from "../world/terraces/strawDoll";
import { release } from "../world/regions/release";
import type { Camp } from "./Camp";
import type { Enemy } from "./Enemy";
import { createFoes, type FoeBones } from "./FoeModel";
import { HIDDEN } from "../player/skeleton";

const { clamp, smoothstep } = THREE.MathUtils;

/** Dáng đích của một con địch trong khung hình này. Góc là radian. */
interface Pose { y: number; lean: number; tilt: number; twist: number; head: number; armL: number; armR: number; armRSide: number; look: number; plate: number; size: number; glow: number; rate: number }

/** Vẽ một trại: đọc trạng thái luật, đặt xương. */
export class CampView {
  readonly group: THREE.Group;
  private readonly model;
  private readonly now: Pose[];
  private time = 0;
  private readonly at = new THREE.Vector3();

  constructor(private readonly camp: Camp) {
    this.model = createFoes(camp.foes.map(foe => foe.kind));
    this.group = this.model.group;
    this.group.name = `trại ${camp.spec.name}`;
    this.now = camp.foes.map(() => ({ y: 0, lean: 0, tilt: 0, twist: 0, head: 0, armL: 0, armR: 0, armRSide: 0, look: 0, plate: 1, size: 1, glow: 0, rate: 14 }));
  }

  update(dt: number, alpha: number, feet: THREE.Vector3) {
    const { camp, model } = this;
    this.group.visible = camp.near && camp.foes.some(foe => foe.state !== "dead");
    if (!this.group.visible) return;
    plainWhenFar(this.group, Math.min(...camp.foes.map(({ position }) => position.distanceTo(feet))));
    this.time += dt;
    camp.foes.forEach((foe, index) => {
      const bones = model.foes[index], look = model.looks[index];
      if (foe.state === "dead") { bones.root.scale.setScalar(HIDDEN); return; }
      foe.renderPosition(alpha, this.at);
      const t = this.time + index * 1.7, goal = POSES[foe.kind](foe, t, feet), now = this.now[index], share = smooth(goal.rate, dt);
      for (const key of Object.keys(now) as (keyof Pose)[]) now[key] += (goal[key] - now[key]) * share;

      const gone = foe.state === "dying" ? 1 - smoothstep(foe.time, FOE_RULES.dying * 0.45, FOE_RULES.dying) : 1;
      bones.root.position.copy(this.at).y += now.y;
      bones.root.rotation.set(0, foe.renderFacing(alpha), 0);
      bones.root.scale.setScalar(Math.max(HIDDEN, gone));
      this.pose(foe, bones, now, t);
      look.set(foe.flash, Math.max(0, now.glow), foe.marks.has("mist") || foe.slow > 0 ? 1 : 0, foe.marks.has("ember") || foe.burn.left > 0 ? 0.55 + Math.sin(t * 14) * 0.3 : 0);
    });
  }

  dispose() { release(this.group); }

  private pose(foe: Enemy, { body, head, armL, armR, tail }: FoeBones, now: Pose, t: number) {
    body.rotation.set(now.lean, now.twist, now.tilt, "YXZ");
    body.scale.setScalar(now.size);
    head.rotation.set(now.head, now.look, foe.hidden ? 0 : Math.sin(t * 1.3) * 0.06);
    if (foe.kind === "scarecrow") {
      armL.rotation.set(now.armL, 0, 1.1);
      armR.rotation.set(now.armR, 0, now.armRSide);
      // Cọc chân giữ gần thẳng đứng dù thân nghiêng.
      tail.rotation.set(-now.lean * 0.75, 0, -now.tilt * 0.75);
    } else if (foe.kind === "strawman") {
      armL.rotation.set(now.armL, 0, -now.armRSide);
      armR.rotation.set(now.armR, 0, now.armRSide);
      tail.rotation.set(-now.lean * 0.75, 0, -now.tilt * 0.75);
    } else if (foe.kind === "crab") {
      armL.rotation.set(now.armL, -now.armRSide, 0);
      armR.rotation.set(now.armR, now.armRSide, 0);
      // Tấm bùn vỡ thì biến mất, sắp mọc lại thì hiện dần
      tail.scale.setScalar(Math.max(HIDDEN, now.plate));
    } else {
      armL.rotation.set(now.armL, 0, Math.sin(t * 2.1) * 0.15);
      armR.rotation.set(now.armR, 0, -Math.sin(t * 2.1 + 1) * 0.15);
      tail.rotation.set(-now.lean + Math.sin(t * 1.9) * 0.16, 0, Math.sin(t * 1.5) * 0.12);
    }
  }
}

const PLAIN = { look: 0, plate: 1 };

/** Lúc giả làm cảnh vật: dang tay đứng im, chỉ có đầu khẽ xoay theo người chơi. */
function strawman(foe: Enemy, t: number, feet: THREE.Vector3): Pose {
  const { state, time, spec, position } = foe;
  if (foe.hidden) {
    const away = position.distanceTo(feet), toward = angleDelta(foe.facing, Math.atan2(feet.x - position.x, feet.z - position.z));
    return { y: 0, lean: 0, tilt: 0, twist: 0, head: 0, armL: 0, armR: 0, armRSide: -DOLL.spread, look: away < 16 ? clamp(toward, -1.25, 1.25) : 0, plate: 1, size: 1, glow: 0, rate: 1.6 };
  }
  const hopping = Math.min(1, Math.hypot(foe.velocity.x, foe.velocity.z) / 1.5), beat = foe.travelled * 2.3;
  const pose: Pose = { y: Math.abs(Math.sin(beat)) * 0.24 * hopping, lean: 0.1 + 0.16 * hopping, tilt: Math.sin(beat) * 0.12 * hopping + Math.sin(t * 1.6) * 0.03, twist: 0, head: 0, armL: -0.5 + Math.sin(t * 2) * 0.1, armR: -0.5 - Math.sin(t * 2) * 0.1, armRSide: -0.85, ...PLAIN, size: 1, glow: 0.55, rate: 16 };
  if (state === "alert") return { ...pose, y: Math.sin(clamp(time / 0.35, 0, 1) * Math.PI) * 0.5, lean: -0.2, head: -0.25, armL: -2.2, armR: -2.2, armRSide: -0.6, glow: 1, rate: 22 };
  // Giơ cả hai tay lên cao rồi đập xuống
  if (state === "windup") {
    const share = clamp(time / (spec.windup * 0.55), 0, 1);
    return { ...pose, y: 0.05 * share, lean: -0.4 * share, tilt: Math.sin(time * 60) * 0.025 * share, head: 0.25 * share, armL: -0.5 - 2.4 * share, armR: -0.5 - 2.4 * share, armRSide: -0.85 + 0.6 * share, size: 1 + 0.06 * share, glow: 0.4 + 0.75 * (time / spec.windup), rate: 18 };
  }
  if (state === "recover") {
    const back = smoothstep(time, 0.3, spec.recover);
    return { ...pose, y: 0, lean: 0.85 * (1 - back) + 0.1, armL: -0.75 + 0.25 * back, armR: -0.75 + 0.25 * back, armRSide: -0.2 - 0.65 * back, glow: 0.7 - 0.3 * back, rate: time < 0.15 ? 42 : 14 };
  }
  return { ...pose, ...helpless(foe, t) };
}

function crab(foe: Enemy, t: number): Pose {
  const { state, time, spec, bare } = foe, pace = Math.min(1, Math.hypot(foe.velocity.x, foe.velocity.z) / 1.5), beat = foe.travelled * 5;
  const pose: Pose = { y: Math.abs(Math.sin(beat)) * 0.05 * pace, lean: 0, tilt: Math.sin(beat) * 0.07 * pace, twist: Math.sin(beat * 0.5) * 0.08 * pace, head: 0, armL: Math.sin(t * 1.6) * 0.08, armR: -Math.sin(t * 1.6) * 0.08, armRSide: 0.1, look: 0, plate: bare > 0 ? 0 : 1, size: 1, glow: 0.8, rate: 14 };
  if (state === "idle") return { ...pose, y: -0.13, lean: 0.06, head: 0.5, armL: 0.25, armR: 0.25, armRSide: 0.35, glow: 0.3 };
  if (state === "alert") return { ...pose, y: Math.sin(clamp(time / 0.3, 0, 1) * Math.PI) * 0.2, lean: -0.2, armL: -0.9, armR: -0.9, armRSide: -0.3, glow: 1, rate: 22 };
  // Ngóc người, giương hai càng rồi kẹp vào giữa
  if (state === "windup") {
    const share = clamp(time / (spec.windup * 0.6), 0, 1);
    return { ...pose, y: 0.08 * share, lean: -0.34 * share, tilt: Math.sin(time * 55) * 0.03 * share, armL: -1.15 * share, armR: -1.15 * share, armRSide: -0.55 * share, size: 1 + 0.07 * share, glow: 0.45 + 0.7 * (time / spec.windup), rate: 16 };
  }
  if (state === "recover") {
    const back = smoothstep(time, 0.35, spec.recover);
    return { ...pose, y: -0.08 * (1 - back), lean: 0.26 * (1 - back), armL: 0.12 * (1 - back), armR: 0.12 * (1 - back), armRSide: 0.75 * (1 - back) + 0.1, glow: 0.7, rate: time < 0.15 ? 40 : 12 };
  }
  return { ...pose, ...helpless(foe, t), ...(state === "dying" ? { lean: -0.2, tilt: 2.7, y: 0.25 } : state === "stunned" ? { lean: 0.12, y: -0.12 } : {}) };
}

function scarecrow(foe: Enemy, t: number): Pose {
  const { state, time, spec } = foe, hopping = Math.min(1, Math.hypot(foe.velocity.x, foe.velocity.z) / 1.5), beat = foe.travelled * 2.5;
  const pose: Pose = { y: Math.abs(Math.sin(beat)) * 0.2 * hopping, lean: 0.1 + 0.12 * hopping, tilt: Math.sin(beat) * 0.1 * hopping + Math.sin(t * 1.4) * 0.03, twist: 0, head: 0, armL: Math.sin(t * 2) * 0.1 - 0.2, armR: -0.7 + Math.sin(t * 1.7) * 0.08, armRSide: -0.7, ...PLAIN, size: 1, glow: 0.5, rate: 16 };
  if (state === "idle") return { ...pose, lean: 0.22, head: 0.42, armL: 0.1, armR: 0, armRSide: -0.9, glow: 0.12 + Math.sin(t * 1.1) * 0.06 };
  if (state === "alert") return { ...pose, y: Math.sin(clamp(time / 0.35, 0, 1) * Math.PI) * 0.4, lean: -0.15, head: -0.25, armL: -1.2, armR: -1.4, glow: 1, rate: 22 };
  if (state === "windup") {
    const share = clamp(time / (spec.windup * 0.55), 0, 1), shiver = Math.sin(time * 60) * 0.025 * share;
    return { ...pose, y: 0, lean: -0.28 * share, tilt: shiver, twist: -0.95 * share, head: 0.2 * share, armL: -0.9, armR: -2.9 * share - 0.4, armRSide: -0.35, size: 1 + 0.06 * share, glow: 0.4 + 0.75 * (time / spec.windup), rate: 18 };
  }
  if (state === "recover") {
    const back = smoothstep(time, 0.3, spec.recover);
    return { ...pose, y: 0, lean: 0.62 * (1 - back) + 0.1, twist: 1.05 * (1 - back), armL: 0.6 * (1 - back) - 0.2, armR: -1.25 + 0.5 * back, armRSide: 0.9 * (1 - back) - 0.5 * back, glow: 0.7 - 0.4 * back, rate: time < 0.15 ? 42 : 14 };
  }
  return { ...pose, ...helpless(foe, t) };
}

function lantern(foe: Enemy, t: number): Pose {
  const { state, time, spec } = foe, pace = Math.min(1, Math.hypot(foe.velocity.x, foe.velocity.z) / 2);
  const pose: Pose = { y: spec.hover - 0.35 + Math.sin(t * 1.8) * 0.1, lean: 0.16 * pace, tilt: Math.sin(t * 1.3) * 0.06, twist: 0, head: Math.sin(t * 2.2) * 0.05, armL: 0, armR: 0, armRSide: 0, ...PLAIN, size: 1, glow: 0.45, rate: 12 };
  if (state === "idle") return { ...pose, y: -0.28 + Math.sin(t) * 0.03, lean: 0.15, glow: 0.1 + Math.sin(t * 1.2) * 0.06 };
  if (state === "alert") return { ...pose, y: spec.hover + 0.3, size: 1.12, glow: 1, rate: 20 };
  if (state === "windup") {
    const share = time / spec.windup;
    return { ...pose, y: spec.hover - 0.35, lean: -0.32 * share, tilt: Math.sin(time * 55) * 0.03 * share, size: 1 + 0.36 * share, glow: 0.4 + 0.9 * share, head: -0.35 * share, armL: -0.8 * share, armR: -0.8 * share, rate: 20 };
  }
  if (state === "recover") {
    const back = smoothstep(time, 0.05, spec.recover);
    return { ...pose, lean: 0.4 * (1 - back), size: 0.82 + 0.18 * back, glow: 0.25 + 0.2 * back, rate: time < 0.12 ? 40 : 12 };
  }
  return { ...pose, ...helpless(foe, t) };
}

/** Bị hất, choáng, chết: giống nhau cho mọi loại. */
function helpless({ state, time, flinch, spec }: Enemy, t: number): Partial<Pose> {
  if (state === "tossed") return { lean: -1.1 - time * 2.4, tilt: 0.5, armL: -2, armR: -2, y: spec.hover * 0.4, glow: 0.2, rate: 16 };
  if (state === "stunned") return { lean: 0.5, tilt: Math.sin(t * 7) * 0.22, head: 0.4, armL: 0.3, armR: 0.2, y: spec.hover > 0 ? -0.35 : 0, glow: 0.12, rate: 10 };
  if (state === "dying") return { lean: -1.35, tilt: 0.35, y: spec.hover > 0 ? -0.4 : -0.1, glow: 1.1 * (1 - time / FOE_RULES.dying), rate: 9 };
  return flinch > 0 ? { lean: -0.35, head: -0.3, rate: 30 } : {};
}

const POSES: Record<FoeKind, (foe: Enemy, t: number, feet: THREE.Vector3) => Pose> = { scarecrow, lantern, crab, strawman };
