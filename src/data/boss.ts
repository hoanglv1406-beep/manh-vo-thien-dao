import type { Shape } from "./characters";
import type { CampSpec, FoeKind } from "./enemies";
import { TEMPLE, TEMPLE_ISLE } from "./quest";

/** Trùm Hộ Vệ Chuông Vỡ: pho tượng gốm canh đền, quả chuông nứt nằm trong ngực. Mét, giây, radian, m/s. */

export type BossMoveName = "slam" | "sweep" | "wave";
export interface BossMove {
  /** Báo hiệu. lockAim: chốt hướng trước khi đánh chừng này giây. */
  windup: number; lockAim: number; recover: number;
  damage: number;
  /** Chỉ chọn đòn khi người chơi ở trong khoảng này. */
  from: number; to: number;
  /** Tỷ lệ được chọn so với đòn khác. */
  weight: number;
}

/** Số của một con trùm. Phần chung của mọi trùm (enemies/Giant.ts) chỉ đọc bảng này. */
export interface GiantSpec<Move extends string> {
  name: string;
  /** Cấp cố định, bằng cấp cao nhất của vùng. Mọi số trong bảng đã là số ở cấp này. */
  level: number;
  hp: number; radius: number; height: number;
  speed: number; turnRate: number; /** Lúc đang báo hiệu thì quay nhanh chừng này. Không ghi thì như lúc đi. */ aimTurn?: number;
  /** Tới gần chừng này thì đứng lại đánh. */
  stopAt: number;
  /** Thức dậy khi người chơi vào gần. rise: thời gian đứng lên, lúc này chưa mất máu. */
  sight: number; rise: number;
  /** Giáp: phần sát thương lọt qua, theo giai đoạn. Đủ cracks vết nứt thì mất giáp và choáng stun giây; vết cuối do nứt dần (dưới một vết mỗi lần) thì chỉ choáng worn giây. */
  armor: number[]; cracks: number; stun: number; worn: number;
  /** Sau một phản ứng phá giáp, chừng này giây sau trùm mới mang dấu nguyên tố lại được, để không bị choáng liên tục. */
  markRest: number;
  /** Nghỉ giữa hai đòn, từ và tới, theo giai đoạn. */
  rest: [number, number][];
  moves: Record<Move, BossMove>;
  /** Đòn tạo sóng: lần đầu sớm nhất sau first giây, rồi cách nhau every giây theo giai đoạn. */
  wave: { move: Move; first: number; every: number[] };
  /** Giai đoạn 2, từ phần máu at. breaking: vỏ đang vỡ chừng này giây, lúc đó không mất máu. speed, turn: đi và quay nhanh lên mấy lần. windup: báo hiệu còn chừng này phần, nhưng không bao giờ dưới least giây. */
  second: { at: number; breaking: number; speed: number; turn: number; windup?: number; least?: number };
  dying: number;
}
/** Sân của một trận trùm. */
export interface Yard {
  /** Trùm ở đây khi chưa thức. */
  home: { x: number; z: number; facing: number };
  floor: number;
  center: { x: number; z: number };
  /** Trùm không ra quá chừng này mét tính từ tâm sân. */
  roam: number;
  /** Người chơi cách tâm sân quá leave và cách trùm quá clear mét, quá wait giây, thì trận đánh đặt lại. */
  leave: number; clear: number; wait: number;
  /** Vừa trúng đòn thì chừng này giây sau mới bắt đầu tính wait: bị đánh văng ra khỏi sân không phải là bỏ chạy. */
  pushed: number;
}
/** Sóng lan trên mặt đất. Bàn chân cao hơn clear thì sóng chạy qua bên dưới. */
export interface WaveSpec {
  speed: number; from: number; to: number; thick: number; clear: number;
  /** Giai đoạn 2: sóng thứ hai chạy sau sóng đầu chừng này giây. */
  second: number;
  /** Né không tránh được, tường gốm không chặn được. */
  sure: boolean;
  /** Sóng thứ hai chạy ra từ chỗ trùm đang đứng lúc đó, không phải chỗ vừa ra đòn. */
  follows: boolean;
}

/** Vùng trúng của hai đòn tay. Đập tay: tâm vòng đi theo người chơi tới lúc chốt, nhưng không gần hơn và xa hơn hai mốc này. */
export const SLAM = { reach: 2.4, nearest: 2.2, farthest: 4.4 };
export const SWEEP: Extract<Shape, { kind: "arc" }> = { kind: "arc", reach: 5.4, angle: 2.7 };

/** Sóng chuông. */
export const WAVE = { speed: 7, from: 1.2, to: 13, thick: 0.55, clear: 0.42, every: [8, 6], second: 1.1, sure: true, follows: true };

export const BOSS = {
  name: "Hộ Vệ Chuông Vỡ",
  level: 5,
  hp: 22000, radius: 1.25, height: 4.5,
  speed: 1.9, turnRate: 2.4, stopAt: 3.5,
  sight: 10.5, rise: 1.9,
  armor: [0.6, 0.75], cracks: 3, stun: 5, worn: 2.5, markRest: 3,
  rest: [[1, 1.6], [0.55, 1]] as [number, number][],
  moves: {
    slam: { windup: 1.1, lockAim: 0.6, recover: 1, damage: 175, from: 0, to: 6, weight: 5 },
    sweep: { windup: 1, lockAim: 0.35, recover: 0.9, damage: 145, from: 0, to: 5.4, weight: 4 },
    wave: { windup: 1.3, lockAim: 1.3, recover: 0.9, damage: 120, from: 0, to: 14, weight: 4 },
  } as Record<BossMoveName, BossMove>,
  wave: { move: "wave", first: 5, every: WAVE.every },
  second: { at: 0.5, breaking: 2, windup: 0.8, least: 0.8, speed: 1.35, turn: 1.25 },
  dying: 3,
} satisfies GiantSpec<BossMoveName>;

export const DUEL = {
  /** Trùm quỳ ở đây khi chưa thức, quay mặt ra lối vào. */
  home: { x: TEMPLE.court.x, z: TEMPLE.court.z - 2.5, facing: 0 },
  floor: TEMPLE_ISLE.y + TEMPLE.court.lift,
  center: TEMPLE.court,
  roam: 9.6,
  /** Trạm trước đền nằm ngoài leave. clear nhỉnh hơn tầm đập tay xa nhất: trùm còn với tới thì chưa phải là bỏ chạy. */
  leave: 14.5, clear: SLAM.farthest + SLAM.reach + 0.5, wait: 1.5, pushed: 2.5,
} satisfies Yard;

/** Địch nhỏ trùm gọi ra ở giai đoạn 2. Không nằm trong CAMPS vì chúng chỉ có mặt trong trận. */
export const GUARDS: CampSpec & { every: number; first: number } = {
  name: "sân đền", level: 5, x: DUEL.center.x, z: DUEL.center.z, leash: 40,
  foes: ([["scarecrow", -1], ["lantern", 1]] as [FoeKind, number][]).map(([kind, side]) => ({ kind, x: DUEL.center.x + side * 9, z: DUEL.center.z - 5 })),
  first: 1.5, every: 20,
};
