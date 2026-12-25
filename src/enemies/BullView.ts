import * as THREE from "three";
import { smooth } from "../core/random";
import { BULL, BULL_DUEL, PILLAR, SLUICE } from "../data/bull";
import { FADE } from "../data/look";
import { plainWhenFar } from "../player/HeroRig";
import { CRACK_PARTS } from "./BossModel";
import type { Bull } from "./Bull";
import type { BullDuel } from "./BullDuel";
import { createBull, LEG } from "./BullModel";
import { createMire } from "./mire";

const { clamp, smoothstep, lerp } = THREE.MathUtils, HIDDEN = 1e-4;
/** Xa đầm hơn chừng này mét thì không vẽ. */
const DRAW_REACH = 50;

/** Dáng đích. lift: cao thêm so với đứng thường; fold: gập chân nằm xuống 0..1; neck, head: âm là ngẩng lên. */
interface Pose { lift: number; pitch: number; roll: number; neck: number; head: number; turn: number; fore: number; hind: number; fold: number; jaw: number; glow: number; rate: number }

/** Vẽ trận trâu: trâu, bốn cột, hai cửa nước, và mặt bùn trong đầm. */
export class BullView {
  readonly group = new THREE.Group();
  private readonly model: ReturnType<typeof createBull>;
  private readonly mire = createMire();
  private readonly now: Pose;
  private readonly at = new THREE.Vector3();
  private time = 0;
  /** Bùn đen còn bám bao nhiêu, 1 là đầy mình, 0 là đã sạch. */
  private filth = 1;
  private readonly turned = SLUICE.angles.map(() => 0);

  constructor(private readonly duel: BullDuel) {
    this.model = createBull(duel);
    this.now = pose(duel.boss, 0);
    this.group.name = "trận Trâu Bùn";
    this.group.add(this.model.group, this.mire.mesh);
    this.filth = duel.boss.alive ? 1 : 0;
  }

  update(dt: number, alpha: number, feet: THREE.Vector3, eye: THREE.Vector3) {
    const { duel, duel: { boss }, group, now, at, model: { joints, shell, mud, lotus, cracks, pillars, sluices, look } } = this;
    group.visible = Math.hypot(feet.x - BULL_DUEL.center.x, feet.z - BULL_DUEL.center.z) < DRAW_REACH;
    if (!group.visible) return;
    // Đứng ở các tầng dưới chỉ thấy chóp cột: bỏ trâu, viền và bóng.
    const below = feet.y < BULL_DUEL.floor - 1;
    this.model.brief(below);
    plainWhenFar(this.model.group, below ? Infinity : boss.position.distanceTo(feet));
    const t = this.time += dt, goal = pose(boss, t), share = smooth(goal.rate, dt);
    for (const key of Object.keys(now) as (keyof Pose)[]) now[key] += (goal[key] - now[key]) * share;

    boss.renderPosition(alpha, at);
    const { state } = boss, running = state === "charge", moving = running || state === "walk" || state === "stroll", stride = boss.travelled * (running ? 1.5 : 2.3), shiver = state === "breaking" ? Math.sin(t * 60) * 0.04 : 0;
    joints.root.position.set(at.x + shiver, at.y + now.lift + (running ? Math.abs(Math.sin(stride)) * 0.16 : 0), at.z);
    joints.root.rotation.set(0, boss.renderFacing(alpha), 0);
    joints.body.rotation.set(now.pitch + (running ? Math.sin(stride * 2) * 0.05 : 0), 0, now.roll);
    joints.neck.rotation.set(now.neck + (moving && !running ? Math.sin(stride) * 0.05 : 0), now.turn, 0);
    joints.head.rotation.set(now.head, now.turn * 0.6, 0);
    joints.jaw.rotation.x = now.jaw;
    // Tai ve vẩy, đuôi quất
    const flick = Math.max(0, Math.sin(t * 1.7) - 0.8) * 3;
    joints.earL.rotation.set(0, 0, -0.25 + flick * Math.sin(t * 26) * 0.4);
    joints.earR.rotation.set(0, 0, 0.25 - Math.max(0, Math.sin(t * 1.3 + 2) - 0.8) * 3 * Math.sin(t * 26) * 0.4);
    joints.tail.rotation.set(running ? 1 : 0.25, 0, Math.sin(t * 2.1) * 0.35);
    joints.tuft.rotation.set(0, 0, Math.sin(t * 2.1 - 0.9) * 0.6);

    for (const [leg, shin, front, phase] of [["legFL", "shinFL", 1, 0], ["legFR", "shinFR", 1, 1], ["legBL", "shinBL", 0, 1], ["legBR", "shinBR", 0, 0]] as const) {
      // Đi thường thì chân chéo cùng nhịp; phi thì hai chân trước rồi hai chân sau.
      const beat = running ? stride * 2 + (front ? 0 : 1.9) + phase * 0.35 : stride + phase * Math.PI, swing = moving ? Math.sin(beat) * (running ? 0.95 : 0.42) : 0, bend = moving ? Math.max(0, Math.cos(beat)) * (running ? 1.1 : 0.5) : 0;
      const raise = front ? now.fore : now.hind;
      joints[leg].rotation.set(swing - raise + now.fold * (front ? -1.25 : -1.35), 0, 0);
      joints[shin].rotation.set(bend + raise * 1.5 + now.fold * (front ? 2.5 : 2.2), 0, 0);
      joints[leg].position.y = LEG + now.fold * 0.1;
    }

    const whole = !boss.second || (state === "breaking" && boss.time < BULL.second.breaking * 0.5), dry = boss.alive && whole;
    for (const bone of shell) bone.scale.setScalar(dry ? 1 : HIDDEN);
    const broken = dry && state === "breaking" ? BULL.cracks : boss.cracks;
    cracks.forEach((bone, i) => bone.scale.setScalar(boss.alive && i < Math.round(broken * CRACK_PARTS) ? 1 : HIDDEN));
    this.filth = boss.alive ? 1 : state === "dying" ? Math.min(this.filth, 1 - smoothstep(boss.time, 0.5, BULL.dying - 0.3)) : 0;
    // Bùn tan từng mảng: mảng sau tan trễ hơn mảng trước
    mud.forEach((bone, i) => bone.scale.setScalar(Math.max(HIDDEN, smoothstep(this.filth, (i % 4) * 0.16, 0.5 + (i % 4) * 0.16))));
    const calm = boss.alive ? 0 : state === "dying" ? smoothstep(boss.time, BULL.dying - 0.7, BULL.dying) : 1;
    lotus.scale.setScalar(Math.max(HIDDEN, calm));
    look.set(boss.flash * 0.6, now.glow, boss.marks.has("mist") || boss.slow > 0 ? 0.8 : 0, boss.marks.has("ember") || boss.burn.left > 0 ? 0.45 + Math.sin(t * 14) * 0.25 : 0);

    duel.pillars.forEach(({ at, up, standing }, i) => {
      // Đổ thì nghiêng rồi chìm xuống; trồi thì rung nhẹ.
      const down = 1 - up, rising = standing && up < 1;
      pillars[i].position.set(at.x + (rising ? Math.sin(t * 50) * 0.03 : 0), at.y - down * (PILLAR.height + 0.5), at.z);
      pillars[i].rotation.set(standing ? 0 : down * 0.5, i * 0.7, standing ? 0 : down * 0.35);
      pillars[i].scale.setScalar(up > 0 ? 1 : HIDDEN);
    });
    duel.sluices.forEach(({ left }, i) => {
      const { wheel, gate, lamp } = sluices[i], open = left > 0 || (!boss.alive) ? 1 : 0;
      this.turned[i] += clamp(open - this.turned[i], -dt * 1.2, dt * 1.6);
      wheel.rotation.z = -this.turned[i] * Math.PI * 3;
      // Mở là tấm chắn tụt xuống, thấy thông ra phía sau
      gate.position.y = -this.turned[i] * 1.75;
      lamp.scale.set(1, 1, 1).multiplyScalar(duel.canOpen(i) ? 1.15 + Math.sin(t * 6) * 0.22 : 0.62);
    });
    this.clear(dt, eye, feet);
    this.mire.update(duel.flood, state === "calm" || state === "stroll" ? 1 : state === "dying" ? smoothstep(boss.time, 0.8, BULL.dying) : 0);
  }

  /** Cột đá, cửa nước nằm giữa camera và người chơi thì mờ đi: dụ trâu là phải đứng ngay trước cột. */
  private clear(dt: number, eye: THREE.Vector3, feet: THREE.Vector3) {
    const { duel: { pillars, sluices }, model: { seen } } = this, wayX = feet.x - eye.x, wayZ = feet.z - eye.z, long = Math.max(0.01, wayX * wayX + wayZ * wayZ);
    [...pillars.map(({ at }) => ({ at, wide: PILLAR.radius, high: PILLAR.height })), ...sluices.map(({ at }) => ({ at, wide: 1, high: 2.5 }))].forEach(({ at, wide, high }, i) => {
      const along = clamp(((at.x - eye.x) * wayX + (at.z - eye.z) * wayZ) / long, 0, 1), beside = Math.hypot(eye.x + wayX * along - at.x, eye.z + wayZ * along - at.z);
      let goal = smoothstep(Math.hypot(eye.x - at.x, eye.z - at.z), wide * 1.1, wide + 1.2);
      if (along < 0.97 && lerp(eye.y, feet.y, along) < at.y + high) goal = Math.min(goal, smoothstep(beside, wide * 0.9, wide + 0.5));
      seen[i + 1] += (Math.max(FADE.least, goal) - seen[i + 1]) * smooth(FADE.rate, dt);
      if (seen[i + 1] > 0.996) seen[i + 1] = 1;
    });
  }
}

function pose(boss: Bull, t: number): Pose {
  const { state, time, windup, second } = boss, breath = Math.sin(t * 1.5);
  const stand: Pose = { lift: 0, pitch: 0, roll: 0, neck: 0.16 + breath * 0.02, head: 0.2, turn: 0, fore: 0, hind: 0, fold: 0, jaw: 0.02, glow: second ? 0.52 : 0.38, rate: 9 };
  // Ngâm mình: chỉ lưng, sừng và mắt nhô khỏi bùn
  if (state === "asleep") return { ...stand, lift: -1.72 + breath * 0.03, neck: -0.1, head: 0.05, glow: 0.12 + Math.sin(t * 1.1) * 0.05, rate: 5 };
  if (state === "rising") return time < 0.7 ? { ...stand, lift: -1.1, neck: -0.3, glow: 0.4, rate: 5 } : { ...stand, neck: -0.6, head: -0.35, jaw: 0.45, glow: 0.75, rate: 6 };
  if (state === "windup") {
    const share = time / windup, held = smoothstep(share, 0, 0.4);
    if (boss.move === "stomp") {
      // Chồm hai chân trước lên, đập xuống ở cuối
      const up = held * (1 - smoothstep(share, 0.93, 1));
      return { ...stand, lift: 0.3 * up, pitch: -0.52 * up, neck: -0.2 * up, head: 0.1, fore: 1.1 * up, jaw: 0.35, glow: 0.45 + 0.6 * share, rate: 12 };
    }
    // Cúi đầu chĩa sừng, chân trước cào đất hai nhịp
    const paw = Math.max(0, Math.sin(time * 9)) * 0.8 * (1 - smoothstep(share, 0.6, 0.72));
    return { ...stand, lift: -0.14 * held, pitch: 0.12 * held, neck: 0.62 * held, head: 0.42 * held, fore: paw * 0.5, glow: 0.45 + 0.7 * share, rate: 11 };
  }
  if (state === "charge") return { ...stand, pitch: 0.06, neck: 0.6, head: 0.35, glow: 0.95, rate: 16 };
  if (state === "recover") {
    const back = 1 - smoothstep(time, 0.25, 0.9);
    return boss.move === "stomp" ? { ...stand, lift: -0.22 * back, pitch: 0.16 * back, neck: 0.3 * back + 0.16, head: 0.2, glow: 0.6, rate: time < 0.15 ? 30 : 8 } : { ...stand, pitch: -0.1 * back, neck: 0.16 - 0.5 * back, head: -0.1 * back, jaw: 0.3 * back, glow: 0.5, rate: 8 };
  }
  if (state === "stunned") return { ...stand, lift: -0.42, pitch: 0.12, roll: Math.sin(t * 3) * 0.05, neck: 0.55 + Math.sin(t * 3.2) * 0.06, head: 0.3, turn: Math.sin(t * 3.2) * 0.3, fold: 0.34, jaw: 0.22, glow: 0.12, rate: 8 };
  if (state === "breaking") return time < BULL.second.breaking * 0.5 ? { ...stand, lift: -0.2, neck: 0.5, head: 0.4, glow: 0.7, rate: 8 } : { ...stand, neck: -0.7, head: -0.4, jaw: 0.6, glow: 1, rate: 12 };
  if (state === "dying") return { ...stand, lift: -0.5 * smoothstep(time, 0, 0.6) * (1 - smoothstep(time, 2, 2.8)), neck: lerp(0.6, 0, smoothstep(time, 1.8, 2.8)), fold: 0.4 * (1 - smoothstep(time, 2, 2.8)), roll: 0, glow: 0.35 * Math.max(0, 1 - time / 1.5), rate: 5 };
  if (state === "stroll") return { ...stand, glow: 0, rate: 5 };
  if (state !== "calm") return stand;
  // Nằm nghỉ, thỉnh thoảng ngoảnh đầu nhìn quanh
  return { ...stand, lift: -0.86 + breath * 0.012, fold: 1, neck: -0.05 + breath * 0.02, head: 0.18, turn: Math.sin(t * 0.35) * 0.35, glow: 0, rate: 3 };
}
