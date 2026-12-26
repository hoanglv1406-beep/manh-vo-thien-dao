import { spot, tierY } from "../world/terraces/shape";
import type { BossMove, GiantSpec, Yard } from "./boss";
import { ARENA, TIERS } from "./terraces";

/** Trùm Trâu Bùn Ngàn Năm: trâu thần giữ nước, bị bùn đen bám kín. Mét, giây, radian, m/s. */

export type BullMoveName = "charge" | "stomp";

/** Húc thẳng: chạy theo hướng đã chốt tới khi đụng cột đá hoặc mép đầm. Chỗ trúng là vòng tròn quanh đầu trâu. */
export const CHARGE = { speed: 13, /** Đầu nhô trước tâm thân chừng này. */ ahead: 1.1, reach: 1.3, /** Cao hơn mặt sân chừng này thì trâu chạy qua bên dưới. */ high: 2.1, /** Tâm thân không chạy quá chừng này mét tính từ giữa đầm. */ roam: 15 };

/** Sóng bùn lan trên mặt sân. Bàn chân cao hơn clear thì sóng chạy qua bên dưới. */
export const MUD_WAVE = { speed: 7, from: 1.6, to: 17, thick: 0.6, clear: 0.42, every: [6.5, 5.5], /** Giai đoạn 2: vòng sau chạy sau vòng đầu chừng này giây. */ second: 1.1, sure: false, follows: false };

export const BULL = {
  name: "Trâu Bùn Ngàn Năm",
  level: 10,
  hp: 27000, radius: 1.45, height: 2.9,
  speed: 2.2, turnRate: 2.3, aimTurn: 6, stopAt: 4.5,
  sight: 11, rise: 2,
  armor: [0.6, 0.75], cracks: 3, stun: 5, worn: 2.5, markRest: 3,
  rest: [[1, 1.6], [0.6, 1.1]] as [number, number][],
  moves: {
    charge: { windup: 1.25, lockAim: 0.45, recover: 1.1, damage: 210, from: 0, to: 40, weight: 5 },
    stomp: { windup: 1.3, lockAim: 1.3, recover: 0.9, damage: 140, from: 0, to: 16, weight: 4 },
  } as Record<BullMoveName, BossMove>,
  wave: { move: "stomp", first: 4, every: MUD_WAVE.every },
  second: { at: 0.5, breaking: 2, speed: 1.3, turn: 1.2 },
  /** Bùn trôi đi trong dying giây, rồi trâu đi bộ về chỗ nằm. */
  dying: 3, stroll: 1.8,
} satisfies GiantSpec<BullMoveName> & { stroll: number };

/** Cột đá quanh sân. Trâu húc trúng thì cột đổ, back giây sau trồi lại. */
export const PILLAR = { radius: 0.75, height: 3.2, back: 20, rise: 1.2, out: 9.2, angles: [45, 135, -135, -45] };

/** Sân ngập bùn ở giai đoạn 2. slow: phần tốc độ chạy bị mất khi đang mở 0, 1, 2 cửa nước. */
export const FLOOD = { slow: [0.35, 0.15, 0], /** Mỗi giây bùn dâng, rút chừng này phần. */ pace: 0.5, depth: 0.42 };
/** Hai cửa nước ở mép đầm. Mở được open giây rồi bùn lại làm nghẽn. */
export const SLUICE = { open: 15, reach: 2.3, out: 15.9, angles: [-90, 90] };

export const BULL_DUEL = {
  floor: tierY(6) + TIERS.lip,
  center: { x: ARENA.x, z: ARENA.z },
  /** Lúc đầu trâu ngâm mình giữa đầm, quay ra lối vào. */
  home: { x: ARENA.x, z: ARENA.z + 2, facing: Math.PI },
  /** Tỉnh rồi thì nằm ở đây, và mảnh lõi hiện ra trước mặt. */
  bed: { ...spot(180, 10.4), facing: Math.PI },
  shard: spot(180, 6.4),
  roam: 12,
  /** Chiêu dịch chuyển dừng trong vòng này, sát chân vòng đá: trâu hay đứng ở mép, ra sau lưng nó là ra ngoài đầm. */
  fence: 16,
  /** Vòng đá quanh đầm bắt đầu ở 16,7 m: trèo lên đó hay ra lối vào đều là bỏ chạy. */
  leave: 16.8, clear: CHARGE.ahead + CHARGE.reach + 0.8, wait: 1.5, pushed: 2.5,
} satisfies Yard & Record<string, unknown>;
