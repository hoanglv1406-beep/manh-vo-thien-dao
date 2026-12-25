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

/** Vùng trúng của hai đòn tay. Đập tay: tâm vòng đi theo người chơi tới lúc chốt, nhưng không gần hơn và xa hơn hai mốc này. */
export const SLAM = { reach: 2.4, nearest: 2.2, farthest: 4.4 };
export const SWEEP: Extract<Shape, { kind: "arc" }> = { kind: "arc", reach: 5.4, angle: 2.7 };

/** Sóng chuông lan trên mặt đất. Bàn chân cao hơn clear thì sóng chạy qua bên dưới. Né không tránh được. */
export const WAVE = {
  speed: 7, from: 1.2, to: 13, thick: 0.55, clear: 0.42,
  /** Hai lần dùng cách nhau ít nhất chừng này giây, theo giai đoạn. */
  every: [8, 6],
  /** Giai đoạn 2: sóng thứ hai chạy sau sóng đầu chừng này giây. */
  second: 1.1,
};

export const BOSS = {
  name: "Hộ Vệ Chuông Vỡ",
  /** Cấp cố định, bằng cấp cao nhất của vùng. Mọi số dưới đây đã là số ở cấp này. */
  level: 5,
  hp: 22000, radius: 1.25, height: 4.5,
  speed: 1.9, turnRate: 2.4,
  /** Tới gần chừng này thì đứng lại đánh. */
  stopAt: 3.5,
  /** Thức dậy khi người chơi vào gần. rise: thời gian đứng lên, lúc này chưa mất máu. */
  sight: 10.5, rise: 1.9,
  /** Giáp gốm: phần sát thương lọt qua, theo giai đoạn. Đủ cracks vết nứt thì mất giáp và choáng stun giây; vết cuối do nứt dần (dưới một vết mỗi lần) thì chỉ choáng worn giây. */
  armor: [0.6, 0.75], cracks: 3, stun: 5, worn: 2.5,
  /** Sau một vụ Nổ Hơi, chừng này giây sau trùm mới mang dấu nguyên tố lại được, để không bị choáng liên tục. */
  markRest: 3,
  rest: [[1, 1.6], [0.55, 1]] as [number, number][],
  moves: {
    slam: { windup: 1.1, lockAim: 0.6, recover: 1, damage: 175, from: 0, to: 6, weight: 5 },
    sweep: { windup: 1, lockAim: 0.35, recover: 0.9, damage: 145, from: 0, to: 5.4, weight: 4 },
    wave: { windup: 1.3, lockAim: 1.3, recover: 0.9, damage: 120, from: 0, to: 14, weight: 4 },
  } as Record<BossMoveName, BossMove>,
  /** Dưới phần máu này thì vỏ gốm vỡ. Lúc vỏ đang vỡ thì không mất máu. */
  second: { at: 0.5, breaking: 2, /** Báo hiệu ngắn lại, nhưng không bao giờ dưới least giây. */ windup: 0.8, least: 0.8, speed: 1.35 },
  dying: 3,
};

export const DUEL = {
  /** Trùm quỳ ở đây khi chưa thức, quay mặt ra lối vào. */
  home: { x: TEMPLE.court.x, z: TEMPLE.court.z - 2.5, facing: 0 },
  floor: TEMPLE_ISLE.y + TEMPLE.court.lift,
  center: TEMPLE.court,
  /** Trùm không ra quá chừng này mét tính từ tâm sân. */
  roam: 9.6,
  /**
   * Cách tâm sân quá leave và cách trùm quá clear mét, quá wait giây, thì trận đánh đặt lại. Trạm trước đền nằm ngoài khoảng này.
   * clear nhỉnh hơn tầm đập tay xa nhất: trùm còn với tới thì chưa phải là bỏ chạy.
   */
  leave: 14.5, clear: SLAM.farthest + SLAM.reach + 0.5, wait: 1.5,
  /** Vừa trúng đòn thì chừng này giây sau mới bắt đầu tính wait: bị đánh văng ra khỏi sân không phải là bỏ chạy. */
  pushed: 2.5,
};

/** Địch nhỏ trùm gọi ra ở giai đoạn 2. Không nằm trong CAMPS vì chúng chỉ có mặt trong trận. */
export const GUARDS: CampSpec & { every: number; first: number } = {
  name: "sân đền", level: 5, x: DUEL.center.x, z: DUEL.center.z, leash: 40,
  foes: ([["scarecrow", -1], ["lantern", 1]] as [FoeKind, number][]).map(([kind, side]) => ({ kind, x: DUEL.center.x + side * 9, z: DUEL.center.z - 5 })),
  first: 1.5, every: 20,
};
