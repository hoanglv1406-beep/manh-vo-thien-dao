import * as THREE from "three";
import { angleDelta, smooth } from "../core/random";
import { PLAYER } from "../data/player";
import type { JointName, Lam } from "./LamModel";
import type { PlayerController } from "./PlayerController";

type Pose = Partial<Record<JointName, [x: number, y: number, z: number]>>;
const HIDDEN = 1e-4;
const ZERO: [number, number, number] = [0, 0, 0];

/** Chuyển động của Lam bằng code: tính tư thế đích theo trạng thái rồi hòa dần tới đó. */
export class LamAnimator {
  private stride = 0;
  private reach = 0;
  private time = 0;
  private open = 0;
  private bank = 0;
  private lastFacing = 0;
  private squash = 0;
  private wasAir = false;
  private lastFall = 0;
  private blinkAt = 2;
  private hairLag = 0;
  private hairLift = 0;

  constructor(private readonly lam: Lam) {}

  update(dt: number, player: PlayerController, facing: number) {
    const { joints, glider, pack, group, eyes } = this.lam;
    this.time += dt;
    const pace = Math.hypot(player.velocity.x, player.velocity.z), t = this.time;
    const { state } = player;

    const airborne = state === "air" || state === "glide";
    if (airborne) this.lastFall = Math.max(this.lastFall * 0.9, -player.velocity.y);
    if (this.wasAir && state === "ground") this.squash = Math.min(1, this.lastFall / 14);
    this.wasAir = airborne;
    this.squash *= Math.exp(-9 * dt);

    let pose: Pose, bob = 0, rate = 16;
    if (player.mantle > 0) {
      const push = Math.sin(player.mantle * Math.PI);
      pose = { torso: [0.35 * push, 0, 0], armL: [-2.4 + player.mantle * 2.2, 0, 0.15], armR: [-2.4 + player.mantle * 2.2, 0, -0.15], foreL: [-0.4, 0, 0], foreR: [-0.4, 0, 0], legL: [-1.5 * push, 0, 0], shinL: [1.6 * push, 0, 0], legR: [0.2, 0, 0], shinR: [0.4, 0, 0] };
    } else if (state === "climb") {
      this.reach += dt * 4.4 * Math.min(1.6, player.climbMove.length());
      const s = Math.sin(this.reach), side = player.climbMove.x * 0.15;
      pose = {
        hips: [0, 0, -side], torso: [0.06, s * 0.1, 0], head: [-0.32, 0, 0],
        armL: [-2.55 - s * 0.42, 0, 0.12], foreL: [-0.45 + s * 0.4, 0, 0], armR: [-2.55 + s * 0.42, 0, -0.12], foreR: [-0.45 - s * 0.4, 0, 0],
        legL: [-0.85 + s * 0.5, 0, 0.18], shinL: [1.25 - s * 0.4, 0, 0], legR: [-0.85 - s * 0.5, 0, -0.18], shinR: [1.25 + s * 0.4, 0, 0],
      };
    } else if (state === "glide") {
      const s = Math.sin(t * 2.3), drag = Math.min(1, pace / PLAYER.glide.speed);
      pose = {
        hips: [0.12 + drag * 0.3, 0, 0], torso: [0.05, 0, 0], head: [-0.25 - drag * 0.2, 0, 0],
        armL: [-3.05 - drag * 0.25, 0, 0.14], armR: [-3.05 - drag * 0.25, 0, -0.14], foreL: [-0.1, 0, 0], foreR: [-0.1, 0, 0],
        legL: [0.25 * drag + s * 0.07, 0, 0.06], shinL: [0.42 + s * 0.08, 0, 0], legR: [0.05 * drag - s * 0.07, 0, -0.06], shinR: [0.62 - s * 0.08, 0, 0],
      };
      rate = 12;
    } else if (state === "air") {
      const up = player.velocity.y > 0;
      pose = up
        ? { torso: [0.1, 0, 0], armL: [-0.9, 0, 0.5], armR: [0.5, 0, -0.5], foreL: [-0.6, 0, 0], foreR: [-0.6, 0, 0], legL: [-0.9, 0, 0], shinL: [1.1, 0, 0], legR: [0.35, 0, 0], shinR: [0.5, 0, 0] }
        : { torso: [0.14, 0, 0], armL: [-0.4, 0, 1.15 + Math.sin(t * 9) * 0.12], armR: [-0.4, 0, -1.15 - Math.sin(t * 9) * 0.12], foreL: [-0.4, 0, 0], foreR: [-0.4, 0, 0], legL: [-0.45, 0, 0.05], shinL: [0.65, 0, 0], legR: [0.1, 0, -0.05], shinR: [0.45, 0, 0] };
      rate = 11;
    } else {
      const run = Math.min(1, pace / PLAYER.move.runSpeed);
      // Nhịp chân theo quãng đường, nên bàn chân không trượt.
      this.stride += pace * dt * 2.15;
      const s = Math.sin(this.stride), c = Math.cos(this.stride), idle = 1 - run, breath = Math.sin(t * 1.9), shift = Math.sin(t * 0.42) * idle;
      bob = Math.abs(c) * 0.055 * run - run * 0.03 + (breath * 0.004 - 0.006) * idle;
      pose = {
        hips: [0, s * 0.12 * run, shift * 0.035], torso: [0.2 * run + (breath * 0.022 - 0.01) * idle, -s * 0.22 * run + shift * 0.05, -shift * 0.05], head: [-0.13 * run - breath * 0.02 * idle, s * 0.1 * run + Math.sin(t * 0.55) * 0.22 * idle, 0],
        // Đứng yên: khuỷu tay hơi cong, vai nhấc nhẹ theo hơi thở.
        armL: [s * 0.95 * run + 0.1 * idle, 0, 0.13 + (0.1 + breath * 0.03) * idle], foreL: [-0.18 - 1.05 * run - (0.34 + breath * 0.05) * idle, 0, -0.16 * idle],
        armR: [-s * 0.95 * run + 0.04 * idle, 0, -0.13 - (0.1 + breath * 0.03) * idle], foreR: [-0.18 - 1.05 * run - (0.42 + breath * 0.05) * idle, 0, 0.16 * idle],
        legL: [-s * 0.92 * run - 0.08 * run, 0, 0.03 + (0.03 - shift * 0.035) * idle], shinL: [(0.32 + Math.max(0, -c) * 1.25) * run, 0, 0], legR: [s * 0.92 * run - 0.08 * run, 0, -0.03 - (0.03 + shift * 0.035) * idle], shinR: [(0.32 + Math.max(0, c) * 1.25) * run, 0, 0],
      };
      rate = 22;
    }

    const wind = Math.min(1, pace / 7 + (state === "air" ? 0.4 : 0)), flap = Math.sin(t * 9) * 0.14 * wind;
    pose.scarfA = [0.14 + wind * 0.95 + flap + Math.sin(t * 1.4) * 0.07 * (1 - wind), 0, Math.sin(t * 2) * 0.09];
    pose.scarfB = [0.05 + wind * 0.22 - flap * 1.6, 0, 0];

    // Tóc trễ hơn người một nhịp: ngả về sau khi chạy, bay lên khi rơi, đung đưa nhẹ khi đứng.
    this.hairLag += (wind - this.hairLag) * smooth(5, dt);
    this.hairLift += (THREE.MathUtils.clamp(-player.velocity.y / 14, -0.25, 0.8) * (airborne ? 1 : 0) - this.hairLift) * smooth(6, dt);
    const breeze = Math.sin(t * 1.5) * 0.06 + Math.sin(t * 3.7 + 1) * 0.025, flutter = Math.sin(t * 11) * 0.09 * this.hairLag;
    const back = this.hairLag * 0.55 + this.hairLift * 0.5 + breeze + flutter;
    pose.hairL = [back, 0, 0.05 + this.hairLift * 0.35 + breeze * 0.7];
    pose.hairR = [back - flutter * 0.6, 0, -0.05 - this.hairLift * 0.35 + breeze * 0.7];
    pose.nape = [this.hairLag * 0.35 + this.hairLift * 0.8 + breeze * 0.8 + flutter * 0.5, 0, breeze * 0.5];
    pose.ribbon = [0.24 + this.hairLag * 0.9 + this.hairLift + breeze * 1.6 + flutter * 1.8, 0, Math.sin(t * 1.1) * 0.12];

    // Chớp mắt: nhắm mở trong 0,17 giây, thỉnh thoảng chớp hai cái liền.
    if (t > this.blinkAt + 0.17) this.blinkAt = t + (Math.random() < 0.2 ? 0.12 : 1.8 + Math.random() * 3.2);
    const blink = t > this.blinkAt ? Math.sin(((t - this.blinkAt) / 0.17) * Math.PI) : 0;
    eyes.scale.y = 1 - 0.9 * THREE.MathUtils.clamp(blink * 1.4, 0, 1);

    const share = smooth(rate, dt);
    for (const name of Object.keys(joints) as JointName[]) {
      const [x, y, z] = pose[name] ?? ZERO, turn = joints[name].rotation;
      turn.x += (x - turn.x) * share;
      turn.y += (y - turn.y) * share;
      turn.z += (z - turn.z) * share;
    }
    joints.hips.position.y += (0.72 + bob - this.squash * 0.16 - joints.hips.position.y) * smooth(30, dt);

    // Nghiêng người khi đổi hướng lúc lượn
    const turning = dt > 0 ? angleDelta(this.lastFacing, facing) / dt : 0;
    this.lastFacing = facing;
    const lean = state === "glide" ? THREE.MathUtils.clamp(-turning * 0.16, -0.42, 0.42) : state === "ground" ? THREE.MathUtils.clamp(-turning * 0.02, -0.14, 0.14) : 0;
    this.bank += (lean - this.bank) * smooth(6, dt);
    group.rotation.set(0, facing, this.bank);

    this.open += ((state === "glide" ? 1 : 0) - this.open) * smooth(state === "glide" ? 13 : 20, dt);
    // Xương không ẩn được bằng visible, nên thu nhỏ về gần 0.
    pack.scale.setScalar(this.open < 0.5 ? 1 : HIDDEN);
    if (this.open > 0.03) glider.scale.set(this.open, Math.max(0.3, this.open), Math.max(0.3, this.open));
    else glider.scale.setScalar(HIDDEN);
    glider.rotation.set(0.08 + Math.sin(t * 2.7) * 0.03, 0, Math.sin(t * 2.1) * 0.035);
  }
}
