/** Địch: đồ làng nghề bị tro nhập. Mét, giây, m/s. */
export type FoeKind = "scarecrow" | "lantern";

export interface FoeSpec {
  name: string;
  hp: number; damage: number;
  speed: number; turnRate: number;
  radius: number; height: number;
  /** Thấy người chơi trong tầm này thì cả trại tỉnh. */
  sight: number;
  /** Khoảng đứng ưa thích khi áp sát: gần hơn near thì lùi, xa hơn far thì tiến. */
  near: number; far: number;
  /** Đánh được khi mục tiêu trong tầm này. */
  strikeFrom: number;
  /** Báo hiệu trước khi đánh. lockAim: chốt hướng trước khi đánh chừng này giây. */
  windup: number; lockAim: number; recover: number; rest: [number, number];
  /** Cận chiến: hình quạt trúng. */
  arc?: { reach: number; angle: number; lunge: number };
  /** Bắn xa: cầu tro. */
  shot?: { speed: number; radius: number; life: number; height: number };
  /** Bay lơ lửng, chỉ để vẽ. */
  hover: number;
}

export const FOES: Record<FoeKind, FoeSpec> = {
  scarecrow: {
    name: "Bù Nhìn Tro", hp: 900, damage: 120, speed: 3.3, turnRate: 8, radius: 0.45, height: 1.8,
    sight: 11, near: 0, far: 1.7, strikeFrom: 2.4, windup: 0.75, lockAim: 0.2, recover: 0.75, rest: [0.7, 1.5],
    arc: { reach: 2.9, angle: 1.9, lunge: 1 }, hover: 0,
  },
  lantern: {
    name: "Đèn Tro", hp: 560, damage: 95, speed: 2.6, turnRate: 6, radius: 0.42, height: 1.9,
    sight: 14, near: 5, far: 9, strikeFrom: 13, windup: 1, lockAim: 0.2, recover: 0.6, rest: [1.5, 2.6],
    shot: { speed: 8.5, radius: 0.34, life: 2.6, height: 1.05 }, hover: 0.55,
  },
};

export const FOE_RULES = {
  /** Tỉnh dậy: giật mình một nhịp rồi mới lao tới. */
  alert: 0.55,
  /** Đang chờ lượt thì đi vòng ở khoảng này. */
  waitAt: 3.4,
  flinch: 0.2,
  gravity: 20,
  dying: 0.75,
  /** Người chơi xa hơn mức này thì trại ngừng tính toán. */
  sleepBeyond: 45,
  /** Không tự bước ra khỏi mép đất. */
  edge: 0.9,
  fallY: -14,
  /** Khoảng cách giữa hai con, để không chồng lên nhau. */
  space: 1.15,
  /** Số con cùng lúc được ra đòn, theo loại. */
  turns: { scarecrow: 1, lantern: 1 } as Record<FoeKind, number>,
} as const;

export interface CampSpec {
  name: string;
  x: number; z: number;
  /** Địch không đuổi quá xa tâm trại. */
  leash: number;
  foes: { kind: FoeKind; x: number; z: number }[];
}

export const CAMPS: CampSpec[] = [
  { name: "đầu cầu", x: 30, z: 5.5, leash: 11, foes: [{ kind: "scarecrow", x: 30, z: 5.5 }] },
  {
    name: "Đảo Diều", x: 67, z: 0, leash: 17,
    foes: [{ kind: "scarecrow", x: 65, z: -1 }, { kind: "scarecrow", x: 64, z: 2.4 }, { kind: "lantern", x: 69.4, z: -6.8 }, { kind: "lantern", x: 77.4, z: -1.8 }],
  },
];
