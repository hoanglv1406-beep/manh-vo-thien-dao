import type { HeroId } from "../data/characters";
import type { ActionName } from "../combat/Fighter";
import type { JointName } from "./HeroRig";

export type Pose = Partial<Record<JointName, [x: number, y: number, z: number]>>;

/**
 * Tư thế ra đòn: from lúc vung, to lúc chạm. Tay giơ ngang phía trước là x = -1.5; khi đó z âm đưa tay sang phải, z dương sang trái.
 * Thân xoay y dương là quay sang trái. Khớp nào không ghi thì giữ tư thế đi đứng.
 */
export interface Strike {
  from: Pose; to: Pose;
  /** Xoay cả người, radian: spin trong lúc chạm, spinFrom là góc đã lấy đà. */
  spin?: number;
  /** Hạ hông, và nhấc người lên lúc vung. */
  drop?: number; hop?: number;
}

type Leg = "left" | "right" | "wide" | "low";
/** Thế đứng. left: chân trái bước lên trước. */
const stance = (kind: Leg): Pose => ({
  left: { legL: [-0.75, 0, 0.08], shinL: [0.65, 0, 0], legR: [0.55, 0, -0.1], shinR: [0.35, 0, 0] } as Pose,
  right: { legR: [-0.75, 0, -0.08], shinR: [0.65, 0, 0], legL: [0.55, 0, 0.1], shinL: [0.35, 0, 0] } as Pose,
  wide: { legL: [-0.35, 0, 0.38], shinL: [0.5, 0, 0], legR: [-0.2, 0, -0.38], shinR: [0.5, 0, 0] } as Pose,
  low: { legL: [-1.15, 0, 0.2], shinL: [1.35, 0, 0], legR: [0.15, 0, -0.25], shinR: [1.15, 0, 0] } as Pose,
})[kind];

const lam: Partial<Record<ActionName, Strike>> = {
  hit1: {
    from: { ...stance("right"), torso: [0.12, -0.75, 0], head: [0, 0.5, 0], armR: [-1.5, 0, -1.5], foreR: [-0.7, 0, 0], handR: [0.9, 0, 0], armL: [-0.7, 0, 0.5], foreL: [-1, 0, 0] },
    to: { ...stance("right"), torso: [0.2, 0.65, 0], head: [0, -0.4, 0], armR: [-1.45, 0, 0.75], foreR: [-0.1, 0, 0], handR: [1.4, 0, 0], armL: [0.5, 0, 0.7], foreL: [-0.7, 0, 0] },
  },
  hit2: {
    from: { ...stance("left"), torso: [0.12, 0.75, 0], head: [0, -0.5, 0], armL: [-1.5, 0, 1.5], foreL: [-0.7, 0, 0], handL: [0.9, 0, 0], armR: [-0.7, 0, -0.5], foreR: [-1, 0, 0] },
    to: { ...stance("left"), torso: [0.2, -0.65, 0], head: [0, 0.4, 0], armL: [-1.45, 0, -0.75], foreL: [-0.1, 0, 0], handL: [1.4, 0, 0], armR: [0.5, 0, -0.7], foreR: [-0.7, 0, 0] },
  },
  hit3: {
    from: { ...stance("wide"), torso: [0.1, 0, 0], armL: [-1.4, 0, 1.5], armR: [-1.4, 0, -1.5], foreL: [-0.6, 0, 0], foreR: [-0.6, 0, 0], handL: [1, 0, 0], handR: [1, 0, 0] },
    to: { ...stance("right"), torso: [0.35, 0, 0], armL: [-1.3, 0, -0.7], armR: [-1.6, 0, 0.7], foreL: [-0.1, 0, 0], foreR: [-0.1, 0, 0], handL: [1.4, 0, 0], handR: [1.4, 0, 0] }, drop: 0.04,
  },
  hit4: {
    from: { torso: [-0.3, 0, 0], head: [0.2, 0, 0], armL: [-2.9, 0, 0.25], armR: [-2.9, 0, -0.25], foreL: [-0.7, 0, 0], foreR: [-0.7, 0, 0], legL: [-0.9, 0, 0.1], shinL: [1.2, 0, 0], legR: [0.2, 0, -0.1], shinR: [0.9, 0, 0] },
    to: { ...stance("low"), torso: [0.65, 0, 0], head: [-0.35, 0, 0], armL: [-0.8, 0, 0.3], armR: [-0.8, 0, -0.3], foreL: [-0.1, 0, 0], foreR: [-0.1, 0, 0], handL: [1.2, 0, 0], handR: [1.2, 0, 0] }, hop: 0.3, drop: 0.2,
  },
  heavy: {
    from: { ...stance("low"), torso: [0.45, -0.5, 0], head: [-0.35, 0.4, 0], armR: [0.9, 0, -0.5], armL: [0.7, 0, 0.5], foreR: [-0.5, 0, 0], foreL: [-0.5, 0, 0], handL: [1.1, 0, 0], handR: [1.1, 0, 0] },
    to: { ...stance("right"), torso: [0.4, 0.3, 0], head: [-0.3, -0.2, 0], armR: [-1.6, 0, 0.55], armL: [-1.4, 0, -0.55], foreR: [0, 0, 0], foreL: [0, 0, 0], handL: [1.5, 0, 0], handR: [1.5, 0, 0] }, drop: 0.14,
  },
  skill: {
    from: { ...stance("left"), torso: [-0.05, -0.8, 0], head: [0, 0.65, 0], armR: [-1.5, 0, -1.2], foreR: [-1.6, 0, 0], armL: [-1.5, 0, 0.15], foreL: [0, 0, 0], handL: [1.5, 0, 0] },
    to: { ...stance("right"), torso: [0.28, 0.55, 0], head: [-0.15, -0.45, 0], armR: [-1.55, 0, 0.35], foreR: [0, 0, 0], handR: [1.5, 0, 0], armL: [0.6, 0, 0.8], foreL: [-0.4, 0, 0], handL: [1, 0, 0] }, drop: 0.05,
  },
  ultimate: {
    from: { ...stance("low"), torso: [0.3, -0.9, 0], head: [-0.3, 0.6, 0], armL: [-1.2, 0, -0.9], armR: [-1.2, 0, -1.2], foreL: [-0.8, 0, 0], foreR: [-0.4, 0, 0] },
    to: { torso: [0.08, 0, 0], armL: [-0.15, 0, 1.6], armR: [-0.15, 0, -1.6], foreL: [0, 0, 0], foreR: [0, 0, 0], handL: [1.55, 0, 0], handR: [1.55, 0, 0], legL: [-0.25, 0, 0.14], shinL: [0.5, 0, 0], legR: [0.2, 0, -0.14], shinR: [0.9, 0, 0] }, spin: -Math.PI * 10, hop: 0.16,
  },
};

const nhien: Partial<Record<ActionName, Strike>> = {
  hit1: {
    from: { ...stance("left"), torso: [0.05, -0.85, 0], head: [0, 0.6, 0], armR: [-1.5, 0, -1.6], foreR: [-0.5, 0, 0], handR: [1.4, 0, 0], armL: [-0.5, 0, 0.6], foreL: [-1.1, 0, 0] },
    to: { ...stance("right"), torso: [0.15, 0.8, 0], head: [0, -0.5, 0], armR: [-1.5, 0, 0.85], foreR: [0, 0, 0], handR: [1.5, 0, 0], armL: [0.4, 0, 0.9], foreL: [-0.6, 0, 0] },
  },
  hit2: {
    from: { ...stance("right"), torso: [0.05, 0.9, 0], head: [0, -0.6, 0], armR: [-1.6, 0, 1], foreR: [-0.7, 0, 0], handR: [1.4, 0, 0], armL: [0.3, 0, 0.7], foreL: [-0.8, 0, 0] },
    to: { ...stance("left"), torso: [0.12, -0.75, 0], head: [0, 0.5, 0], armR: [-1.5, 0, -1.5], foreR: [0, 0, 0], handR: [1.5, 0, 0], armL: [-0.8, 0, 0.6], foreL: [-0.8, 0, 0] },
  },
  hit3: {
    from: { ...stance("low"), torso: [0.4, -0.6, 0], head: [-0.2, 0.4, 0], armR: [0.5, 0, -0.6], foreR: [-0.2, 0, 0], handR: [1.2, 0, 0], armL: [-0.9, 0, 0.4], foreL: [-0.9, 0, 0] },
    to: { ...stance("right"), torso: [-0.22, 0.5, 0], head: [0.1, -0.3, 0], armR: [-2.8, 0, 0.3], foreR: [0, 0, 0], handR: [1.4, 0, 0], armL: [0.3, 0, 0.9], foreL: [-0.4, 0, 0] }, drop: 0.06, hop: 0.08,
  },
  hit4: {
    from: { torso: [-0.3, -0.3, 0], head: [0.2, 0.2, 0], armR: [-3, 0, -0.2], foreR: [-0.7, 0, 0], handR: [1.2, 0, 0], armL: [-2.7, 0, 0.3], foreL: [-0.8, 0, 0], legL: [-1, 0, 0.1], shinL: [1.3, 0, 0], legR: [0.2, 0, -0.1], shinR: [0.8, 0, 0] },
    to: { ...stance("low"), torso: [0.7, 0.1, 0], head: [-0.4, 0, 0], armR: [-0.9, 0, 0.05], foreR: [0, 0, 0], handR: [1.4, 0, 0], armL: [0.5, 0, 0.9], foreL: [-0.4, 0, 0] }, hop: 0.34, drop: 0.2,
  },
  heavy: {
    from: { ...stance("low"), torso: [0.25, -1, 0], head: [-0.2, 0.7, 0], armR: [-1.3, 0, -1.7], foreR: [-0.5, 0, 0], handR: [1.4, 0, 0], armL: [-1.1, 0, -0.4], foreL: [-0.9, 0, 0] },
    to: { ...stance("wide"), torso: [0.1, 0.1, 0], armR: [-0.25, 0, -1.6], foreR: [0, 0, 0], handR: [1.55, 0, 0], armL: [-0.2, 0, 1.4], foreL: [-0.2, 0, 0] }, spin: Math.PI * 4, drop: 0.06,
  },
  skill: {
    from: { ...stance("left"), torso: [-0.12, -1, 0], head: [0, 0.8, 0], armR: [-1.7, 0, -1.7], foreR: [-0.7, 0, 0], handR: [1.3, 0, 0], armL: [-1.5, 0, 0.1], foreL: [0, 0, 0] },
    to: { ...stance("right"), torso: [0.35, 0.75, 0], head: [-0.2, -0.55, 0], armR: [-1.5, 0, 0.9], foreR: [0, 0, 0], handR: [1.5, 0, 0], armL: [0.7, 0, 0.8], foreL: [-0.3, 0, 0] }, drop: 0.1,
  },
  ultimate: {
    from: { torso: [-0.25, 0, 0], head: [-0.2, 0, 0], armR: [-3.05, 0, -0.15], foreR: [0, 0, 0], handR: [1.5, 0, 0], armL: [-3.05, 0, 0.15], foreL: [0, 0, 0], legL: [-0.7, 0, 0.1], shinL: [1.1, 0, 0], legR: [0.1, 0, -0.1], shinR: [0.6, 0, 0] },
    to: { ...stance("low"), torso: [0.75, 0, 0], head: [-0.45, 0, 0], armR: [-0.7, 0, -0.3], foreR: [0, 0, 0], handR: [1.2, 0, 0], armL: [-0.7, 0, 0.3], foreL: [0, 0, 0] }, hop: 0.6, drop: 0.24,
  },
};

const moc: Partial<Record<ActionName, Strike>> = {
  hit1: {
    from: { ...stance("left"), torso: [0.05, -0.8, 0], head: [0, 0.6, 0], armR: [-1.4, 0, -1.4], foreR: [-0.3, 0, 0], handR: [Math.PI, 0, 0], armL: [-1.1, 0, -0.5], foreL: [-0.8, 0, 0] },
    to: { ...stance("right"), torso: [0.15, 0.7, 0], head: [0, -0.5, 0], armR: [-1.45, 0, 0.7], foreR: [0, 0, 0], handR: [Math.PI, 0, 0], armL: [-0.6, 0, 0.9], foreL: [-0.5, 0, 0] },
  },
  hit2: {
    from: { ...stance("right"), torso: [0.05, 0.8, 0], head: [0, -0.6, 0], armR: [-1.5, 0, 0.9], foreR: [-0.4, 0, 0], handR: [Math.PI, 0, 0], armL: [-0.7, 0, 0.8], foreL: [-0.6, 0, 0] },
    to: { ...stance("left"), torso: [0.15, -0.7, 0], head: [0, 0.5, 0], armR: [-1.45, 0, -1.3], foreR: [0, 0, 0], handR: [Math.PI, 0, 0], armL: [-1, 0, -0.2], foreL: [-0.8, 0, 0] },
  },
  hit3: {
    from: { ...stance("left"), torso: [0.05, -1, 0], head: [0, 0.8, 0], armR: [0.5, 0, -0.35], foreR: [-1.9, 0, 0], handR: [Math.PI, 0, 0], armL: [-1.4, 0, -0.1], foreL: [-0.2, 0, 0] },
    to: { ...stance("right"), torso: [0.25, 0.5, 0], head: [-0.1, -0.4, 0], armR: [-1.62, 0, 0.3], foreR: [0.05, 0, 0], handR: [Math.PI, 0, 0], armL: [0.3, 0, 0.7], foreL: [-0.6, 0, 0] }, drop: 0.07,
  },
  hit4: {
    from: { torso: [-0.32, 0, 0], head: [0.2, 0, 0], armR: [-2.7, 0, 0.12], foreR: [-0.7, 0, 0], handR: [Math.PI, 0, 0], armL: [-2.7, 0, -0.12], foreL: [-0.7, 0, 0], legL: [-0.8, 0, 0.1], shinL: [1.1, 0, 0], legR: [0.2, 0, -0.1], shinR: [0.6, 0, 0] },
    to: { ...stance("low"), torso: [0.6, 0, 0], head: [-0.35, 0, 0], armR: [-0.85, 0, 0.12], foreR: [0, 0, 0], handR: [Math.PI, 0, 0], armL: [-0.85, 0, -0.12], foreL: [0, 0, 0] }, hop: 0.22, drop: 0.2,
  },
  heavy: {
    from: { torso: [-0.42, -0.35, 0], head: [0.2, 0.3, 0], armR: [-2.9, 0, 0.1], foreR: [-1, 0, 0], handR: [Math.PI, 0, 0], armL: [-2.9, 0, -0.1], foreL: [-1, 0, 0], legL: [-1.1, 0, 0.1], shinL: [1.4, 0, 0], legR: [0.25, 0, -0.1], shinR: [0.7, 0, 0] },
    to: { ...stance("low"), torso: [0.72, 0, 0], head: [-0.4, 0, 0], armR: [-0.8, 0, 0.12], foreR: [0, 0, 0], handR: [Math.PI, 0, 0], armL: [-0.8, 0, -0.12], foreL: [0, 0, 0] }, hop: 0.42, drop: 0.24,
  },
  skill: {
    from: { torso: [-0.1, -0.3, 0], head: [-0.1, 0.2, 0], armR: [-1.3, 0, -0.5], foreR: [-1.1, 0, 0], handR: [1.1, 0, 0], armL: [-1.4, 0, 0.5], foreL: [-0.8, 0, 0] },
    to: { ...stance("right"), torso: [0.16, 0.2, 0], head: [-0.15, -0.1, 0], armR: [-1.55, 0, -0.1], foreR: [-0.15, 0, 0], handR: [1.5, 0, 0], armL: [-1.4, 0, 0.6], foreL: [0, 0, 0] },
  },
  ultimate: {
    from: { ...stance("low"), torso: [0.3, 0, 0], head: [0.1, 0, 0], armR: [-1, 0, 0.1], foreR: [-1.2, 0, 0], handR: [0.7, 0, 0], armL: [-1, 0, -0.1], foreL: [-1.2, 0, 0] },
    to: { torso: [-0.22, 0, 0], head: [-0.32, 0, 0], armR: [-2.95, 0, -0.15], foreR: [0, 0, 0], handR: [2.9, 0, 0], armL: [-2.5, 0, 0.6], foreL: [0, 0, 0], legL: [-0.2, 0, 0.1], shinL: [0.3, 0, 0], legR: [0.1, 0, -0.1], shinR: [0.25, 0, 0] }, hop: 0.12,
  },
};

/** Búa giơ cao bằng hai tay, và lúc đã nện xuống đất. */
const RAISED: Pose = { torso: [-0.34, -0.12, 0], head: [0.2, 0.1, 0], armR: [-2.85, 0, 0.16], foreR: [-0.75, 0, 0], handR: [0.9, 0, 0], armL: [-2.75, 0, -0.2], foreL: [-0.8, 0, 0] };
const SLAMMED: Pose = { ...stance("low"), torso: [0.66, 0, 0], head: [-0.38, 0, 0], armR: [-0.95, 0, 0.18], foreR: [0, 0, 0], handR: [1.35, 0, 0], armL: [-0.9, 0, -0.26], foreL: [-0.15, 0, 0] };
const LEAP: Pose = { legL: [-1, 0, 0.12], shinL: [1.3, 0, 0], legR: [0.25, 0, -0.14], shinR: [0.75, 0, 0] };

const thach: Partial<Record<ActionName, Strike>> = {
  hit1: {
    from: { ...stance("left"), torso: [0.02, -1, 0], head: [0, 0.75, 0], armR: [-1.25, 0, -1.55], foreR: [-0.7, 0, 0], handR: [1, 0, 0], armL: [-1.15, 0, -0.7], foreL: [-1, 0, 0] },
    to: { ...stance("right"), torso: [0.22, 0.85, 0], head: [0, -0.6, 0], armR: [-1.4, 0, 0.75], foreR: [-0.05, 0, 0], handR: [1.5, 0, 0], armL: [-0.6, 0, 0.8], foreL: [-0.9, 0, 0] }, drop: 0.06,
  },
  hit2: {
    from: { ...stance("right"), torso: [0.02, 1, 0], head: [0, -0.75, 0], armR: [-1.5, 0, 1.1], foreR: [-0.8, 0, 0], handR: [1.1, 0, 0], armL: [-0.9, 0, 0.7], foreL: [-1.1, 0, 0] },
    to: { ...stance("left"), torso: [0.2, -0.85, 0], head: [0, 0.6, 0], armR: [-1.4, 0, -1.35], foreR: [-0.05, 0, 0], handR: [1.5, 0, 0], armL: [-1, 0, 0.1], foreL: [-1, 0, 0] }, drop: 0.06,
  },
  hit3: {
    from: { ...stance("low"), torso: [0.5, -0.55, 0], head: [-0.35, 0.4, 0], armR: [0.35, 0, -0.45], foreR: [-0.15, 0, 0], handR: [1.45, 0, 0], armL: [-0.6, 0, -0.2], foreL: [-0.8, 0, 0] },
    to: { ...stance("right"), torso: [-0.3, 0.45, 0], head: [0.1, -0.3, 0], armR: [-2.75, 0, 0.2], foreR: [0, 0, 0], handR: [1.4, 0, 0], armL: [-0.3, 0, 1], foreL: [-0.6, 0, 0] }, hop: 0.08,
  },
  hit4: { from: { ...RAISED, ...LEAP }, to: SLAMMED, hop: 0.26, drop: 0.2 },
  heavy: { from: { ...RAISED, ...stance("left") }, to: SLAMMED, hop: 0.12, drop: 0.22 },
  guard: {
    from: { ...stance("wide"), torso: [0.14, -0.3, 0], head: [-0.05, 0.25, 0], armR: [-1.15, 0, 0.3], foreR: [-0.55, 0, 0.35], handR: [0.1, 0, 0.35], armL: [-1.25, 0, -0.35], foreL: [-0.75, 0, -0.35] },
    to: { ...stance("wide"), torso: [0.18, -0.35, 0], head: [-0.08, 0.3, 0], armR: [-1.2, 0, 0.32], foreR: [-0.6, 0, 0.4], handR: [0.1, 0, 0.4], armL: [-1.3, 0, -0.38], foreL: [-0.8, 0, -0.4] }, drop: 0.1,
  },
  skill: {
    // Vục hai tay xuống rồi kéo bức tường dậy khỏi đất
    from: { ...stance("low"), torso: [0.85, 0, 0], head: [-0.5, 0, 0], armR: [-0.7, 0, -0.1], foreR: [-0.2, 0, 0], handR: [1.4, 0, 0], armL: [-0.7, 0, 0.1], foreL: [-0.2, 0, 0] },
    to: { ...stance("wide"), torso: [-0.24, 0, 0], head: [0, 0, 0], armR: [-2.5, 0, -0.35], foreR: [-0.15, 0, 0], handR: [1.2, 0, 0], armL: [-2.5, 0, 0.35], foreL: [-0.15, 0, 0] }, drop: 0.02,
  },
  ultimate: { from: { ...RAISED, ...LEAP }, to: SLAMMED, hop: 0.75, drop: 0.24 },
};

/** Giương cung: người nghiêng sang phải, tay trái giữ cung ra trước, tay phải kéo dây về cằm. lift: ngửa lên chừng này. */
const drawn = (lift: number, legs: Pose): Pose => ({ ...legs, torso: [-lift * 0.35, -1.05, 0], head: [-lift * 0.4, 0.95, 0], armL: [-1.52 - lift, 0, 1.05], foreL: [0, 0, 0], handL: [0, 0, 0], armR: [-1.5 - lift * 0.6, 0, -1.05], foreR: [0, 0, 2.4], handR: [0, 0, 0] });
const released = (lift: number, legs: Pose): Pose => ({ ...drawn(lift, legs), torso: [-lift * 0.35, -1.2, 0], head: [-lift * 0.4, 1.05, 0], armR: [-1.45 - lift * 0.4, 0, -1.6], foreR: [0, 0, 1.05] });
const vy: Partial<Record<ActionName, Strike>> = {
  hit1: { from: drawn(0, stance("left")), to: released(0, stance("left")) },
  hit2: { from: drawn(0.06, stance("wide")), to: released(0.06, stance("wide")), drop: 0.04 },
  hit3: { from: drawn(-0.08, stance("low")), to: released(-0.08, stance("low")), drop: 0.14 },
  hit4: { from: drawn(0.12, LEAP), to: released(0.05, stance("left")), hop: 0.2 },
  aim: { from: { ...drawn(0, stance("left")), armR: [-1.5, 0, -0.25], foreR: [0, 0, 1.35] }, to: drawn(0, stance("left")) },
  heavy: { from: drawn(0, stance("left")), to: released(0, stance("left")) },
  skill: { from: drawn(0.28, stance("low")), to: released(0.24, stance("left")), drop: 0.04 },
  ultimate: { from: drawn(0.95, stance("low")), to: released(0.95, stance("left")), hop: 0.1 },
};

const da: Partial<Record<ActionName, Strike>> = {
  hit1: {
    from: { ...stance("right"), torso: [0.35, -0.7, 0], head: [-0.2, 0.5, 0], armR: [-1.5, 0, -1.3], foreR: [-1.3, 0, 0], handR: [0.6, 0, 0], armL: [0.7, 0, 0.5], foreL: [-1.2, 0, 0] },
    to: { ...stance("right"), torso: [0.45, 0.6, 0], head: [-0.3, -0.4, 0], armR: [-1.4, 0, 0.9], foreR: [0, 0, 0], handR: [1.45, 0, 0], armL: [0.9, 0, 0.6], foreL: [-1, 0, 0] }, drop: 0.1,
  },
  hit2: {
    from: { ...stance("left"), torso: [0.35, 0.7, 0], head: [-0.2, -0.5, 0], armL: [-1.5, 0, 1.3], foreL: [-1.3, 0, 0], handL: [0.6, 0, 0], armR: [0.7, 0, -0.5], foreR: [-1.2, 0, 0] },
    to: { ...stance("left"), torso: [0.45, -0.6, 0], head: [-0.3, 0.4, 0], armL: [-1.4, 0, -0.9], foreL: [0, 0, 0], handL: [1.45, 0, 0], armR: [0.9, 0, -0.6], foreR: [-1, 0, 0] }, drop: 0.1,
  },
  hit3: {
    from: { ...stance("low"), torso: [0.5, 0, 0], head: [-0.4, 0, 0], armL: [-1.3, 0, -0.9], armR: [-1.3, 0, 0.9], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0], handL: [1.2, 0, 0], handR: [1.2, 0, 0] },
    to: { ...stance("low"), torso: [0.3, 0, 0], head: [-0.25, 0, 0], armL: [-1.2, 0, 1.3], armR: [-1.2, 0, -1.3], foreL: [0, 0, 0], foreR: [0, 0, 0], handL: [1.5, 0, 0], handR: [1.5, 0, 0] }, drop: 0.16,
  },
  hit4: {
    from: { ...stance("low"), torso: [0.4, -0.9, 0], head: [-0.3, 0.6, 0], armR: [-1.1, 0, -1.4], armL: [-1.1, 0, -0.7], foreR: [-0.5, 0, 0], foreL: [-0.7, 0, 0], handR: [1.3, 0, 0], handL: [1.3, 0, 0] },
    to: { ...stance("right"), torso: [0.35, 0.4, 0], head: [-0.2, -0.3, 0], armR: [-1.35, 0, 0.6], armL: [-0.7, 0, 1.3], foreR: [0, 0, 0], foreL: [0, 0, 0], handR: [1.5, 0, 0], handL: [1.5, 0, 0] }, spin: Math.PI * 2, drop: 0.08,
  },
  heavy: {
    from: { ...stance("low"), torso: [0.75, 0, 0], head: [-0.6, 0, 0], armR: [0.95, 0, -0.35], armL: [0.95, 0, 0.35], foreR: [-0.3, 0, 0], foreL: [-0.3, 0, 0], handR: [1.4, 0, 0], handL: [1.4, 0, 0] },
    to: { ...stance("right"), torso: [0.6, 0, 0], head: [-0.45, 0, 0], armR: [-1.55, 0, 0.1], armL: [-1.55, 0, -0.1], foreR: [0, 0, 0], foreL: [0, 0, 0], handR: [1.5, 0, 0], handL: [1.5, 0, 0] }, spin: -Math.PI * 4, drop: 0.16,
  },
  skill: {
    from: { ...stance("low"), torso: [0.7, -0.6, 0], head: [-0.4, 0.4, 0], armR: [-2.3, 0, -0.5], armL: [-1.1, 0, -1], foreR: [-0.7, 0, 0], foreL: [-1.2, 0, 0], handR: [1.2, 0, 0], handL: [1.2, 0, 0] },
    to: { ...stance("low"), torso: [0.5, 0.7, 0], head: [-0.3, -0.5, 0], armR: [-0.9, 0, 0.8], armL: [0.6, 0, 0.9], foreR: [0, 0, 0], foreL: [-0.3, 0, 0], handR: [1.5, 0, 0], handL: [1.4, 0, 0] }, drop: 0.18,
  },
  ultimate: {
    // Cắm cả hai ngòi bút xuống đất: vũng mực làm phần còn lại
    from: { ...LEAP, torso: [-0.2, 0, 0], head: [0.1, 0, 0], armR: [-2.9, 0, 0.2], armL: [-2.9, 0, -0.2], foreR: [-0.6, 0, 0], foreL: [-0.6, 0, 0], handR: [1.4, 0, 0], handL: [1.4, 0, 0] },
    to: { legL: [-1.5, 0, 0.18], shinL: [1.6, 0, 0], legR: [-0.1, 0, -0.2], shinR: [1.75, 0, 0], torso: [0.8, 0, 0], head: [-0.2, 0, 0], armR: [-1, 0, -0.15], armL: [-1, 0, 0.15], foreR: [0, 0, 0], foreL: [0, 0, 0], handR: [1.45, 0, 0], handL: [1.45, 0, 0] }, hop: 0.45, drop: 0.33,
  },
};

export const STRIKES: Record<HeroId, Partial<Record<ActionName, Strike>>> = { lam, nhien, moc, thach, vy, da };

/** Né, trúng đòn, gục: chung cho mọi người. */
export const DODGE_POSE: Pose = { torso: [0.62, 0, 0], head: [-0.45, 0, 0], armL: [0.95, 0, 0.35], armR: [0.95, 0, -0.35], foreL: [-0.5, 0, 0], foreR: [-0.5, 0, 0], legL: [-1.25, 0, 0], shinL: [1, 0, 0], legR: [0.85, 0, 0], shinR: [0.5, 0, 0] };
export const BACKSTEP_POSE: Pose = { torso: [-0.3, 0, 0], head: [0.15, 0, 0], armL: [-1.1, 0, 0.7], armR: [-1.1, 0, -0.7], foreL: [-0.7, 0, 0], foreR: [-0.7, 0, 0], legL: [-0.95, 0, 0.1], shinL: [0.4, 0, 0], legR: [-0.35, 0, -0.1], shinR: [1.1, 0, 0] };
export const HURT_POSE: Pose = { torso: [-0.42, 0.25, 0.1], head: [0.4, -0.15, 0], armL: [-0.6, 0, 1], armR: [-0.4, 0, -1], foreL: [-0.8, 0, 0], foreR: [-0.8, 0, 0], legL: [-0.55, 0, 0.1], shinL: [0.4, 0, 0], legR: [0.25, 0, -0.1], shinR: [0.6, 0, 0] };
/** Ngửa cổ uống bình, tay trái buông. */
export const DRINK_POSE: Pose = { torso: [-0.12, 0, 0], head: [-0.42, 0, 0], armR: [-1.15, 0, 0.42], foreR: [-1.95, 0, 0], armL: [0.1, 0, 0.3], foreL: [-0.5, 0, 0], legL: [-0.12, 0, 0.1], legR: [0.12, 0, -0.1], shinL: [0.12, 0, 0], shinR: [0.12, 0, 0] };
export const DOWN_POSE: Pose = { hips: [1.35, 0, 0.12], torso: [0.18, 0, 0], head: [0.15, 0.7, 0], armL: [-2.4, 0, 0.5], armR: [-0.4, 0, -0.5], foreL: [-0.5, 0, 0], foreR: [-0.3, 0, 0], legL: [0.12, 0, 0.12], shinL: [0.2, 0, 0], legR: [-0.25, 0, -0.1], shinR: [0.6, 0, 0] };
