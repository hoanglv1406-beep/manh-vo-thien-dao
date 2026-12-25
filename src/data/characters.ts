import type { Element } from "./combat";

/** Vùng trúng, tính từ bàn chân người đánh, hướng về phía trước. Mét, radian. */
export type Shape =
  | { kind: "arc"; reach: number; angle: number }
  | { kind: "circle"; reach: number; ahead: number }
  | { kind: "line"; reach: number; width: number };

export interface Zone {
  look: "fire" | "mist";
  element: Element;
  radius: number; time: number; every: number;
  damage: number;
  /** Địch trong vùng đi chậm lại, 0.4 là chậm 40%. */
  slow: number;
  /** Phần máu hồi cho cả đội mỗi nhịp, khi người đang ra sân đứng trong vùng. */
  heal: number;
}

/** Một đòn: vung (chưa trúng), trúng (chia đều cho hits nhịp), thu đòn. */
export interface Move {
  windup: number; active: number; recover: number;
  /** Từ giây này được nối sang đòn kế. */
  chain: number;
  shape: Shape;
  hits: number;
  damage: number;
  /** Quãng đường lao tới trong lúc vung và trúng. */
  lunge: number;
  push: number;
  /** Hất lên trời, m/s. */
  lift?: number;
  /** Đủ mạnh để ngắt đòn địch đang vung. */
  stagger?: boolean;
  /** Để lại dấu nguyên tố. */
  mark?: boolean;
  energy: number;
  freeze: number;
  shake: number;
  /** Đốt cháy: sát thương mỗi giây, trong bao lâu. */
  burn?: { damage: number; time: number };
  zone?: Zone;
  /** Vùng đặt cách trước mặt chừng này mét. Đang có mục tiêu gần hơn thì đặt ngay chỗ nó. */
  zoneAhead?: number;
  /** Phần máu hồi ngay cho cả đội. */
  heal?: number;
}

export type HeroId = "lam" | "nhien" | "moc";
export interface HeroSpec {
  id: HeroId;
  name: string;
  element: Element;
  hp: number;
  hits: [Move, Move, Move, Move];
  heavy: Move;
  skill: Move & { name: string; cooldown: number };
  ultimate: Move & { name: string };
}

/** Đội lúc mới chơi. */
export const DEFAULT_TEAM: readonly HeroId[] = ["lam", "nhien", "moc"];

export const HEROES: readonly HeroSpec[] = [
  {
    id: "lam", name: "Lam", element: "sound", hp: 900,
    hits: [
      { windup: 0.09, active: 0.06, recover: 0.25, chain: 0.22, shape: { kind: "arc", reach: 2.3, angle: 2.2 }, hits: 1, damage: 46, lunge: 0.55, push: 1.4, energy: 3, freeze: 0.05, shake: 0.24 },
      { windup: 0.08, active: 0.06, recover: 0.25, chain: 0.21, shape: { kind: "arc", reach: 2.3, angle: 2.2 }, hits: 1, damage: 50, lunge: 0.55, push: 1.4, energy: 3, freeze: 0.05, shake: 0.24 },
      { windup: 0.1, active: 0.14, recover: 0.27, chain: 0.32, shape: { kind: "arc", reach: 2.4, angle: 2.4 }, hits: 2, damage: 34, lunge: 0.7, push: 1.2, energy: 2, freeze: 0.045, shake: 0.24 },
      { windup: 0.17, active: 0.08, recover: 0.42, chain: 0.46, shape: { kind: "arc", reach: 2.7, angle: 2.8 }, hits: 1, damage: 96, lunge: 1.1, push: 4.5, stagger: true, mark: true, energy: 6, freeze: 0.08, shake: 0.42 },
    ],
    heavy: { windup: 0.24, active: 0.14, recover: 0.42, chain: 0.6, shape: { kind: "line", reach: 3.4, width: 2.4 }, hits: 2, damage: 92, lunge: 3.4, push: 3.6, stagger: true, mark: true, energy: 6, freeze: 0.08, shake: 0.42 },
    skill: { name: "Dây Diều Ngân", cooldown: 7, windup: 0.2, active: 0.24, recover: 0.36, chain: 0.6, shape: { kind: "line", reach: 8, width: 2.2 }, hits: 3, damage: 62, lunge: 0, push: 2.2, stagger: true, mark: true, energy: 5, freeze: 0.05, shake: 0.32 },
    ultimate: { name: "Khúc Gió Lộng", windup: 0.35, active: 1.35, recover: 0.4, chain: 1.95, shape: { kind: "circle", reach: 4.4, ahead: 0 }, hits: 9, damage: 78, lunge: 0, push: -1.2, stagger: true, mark: true, energy: 0, freeze: 0.03, shake: 0.4 },
  },
  {
    id: "nhien", name: "Nhiên", element: "ember", hp: 820,
    hits: [
      { windup: 0.13, active: 0.08, recover: 0.31, chain: 0.31, shape: { kind: "arc", reach: 2.7, angle: 2.7 }, hits: 1, damage: 58, lunge: 0.45, push: 1.8, energy: 4, freeze: 0.055, shake: 0.26 },
      { windup: 0.13, active: 0.08, recover: 0.31, chain: 0.31, shape: { kind: "arc", reach: 2.7, angle: 2.7 }, hits: 1, damage: 62, lunge: 0.45, push: 1.8, energy: 4, freeze: 0.055, shake: 0.26 },
      { windup: 0.15, active: 0.1, recover: 0.33, chain: 0.37, shape: { kind: "arc", reach: 2.8, angle: 3 }, hits: 1, damage: 74, lunge: 0.5, push: 2, energy: 4, freeze: 0.06, shake: 0.28 },
      { windup: 0.24, active: 0.12, recover: 0.46, chain: 0.6, shape: { kind: "circle", reach: 3.1, ahead: 0.5 }, hits: 1, damage: 118, lunge: 0.6, push: 4.8, stagger: true, mark: true, energy: 7, freeze: 0.085, shake: 0.46 },
    ],
    heavy: { windup: 0.3, active: 0.42, recover: 0.4, chain: 0.86, shape: { kind: "circle", reach: 3.3, ahead: 0 }, hits: 3, damage: 66, lunge: 1.6, push: 2.6, stagger: true, mark: true, energy: 4, freeze: 0.05, shake: 0.36 },
    skill: { name: "Quạt Lửa", cooldown: 8, windup: 0.26, active: 0.16, recover: 0.42, chain: 0.62, shape: { kind: "arc", reach: 5.4, angle: 1.9 }, hits: 1, damage: 150, lunge: 0, push: 3, stagger: true, mark: true, energy: 14, freeze: 0.08, shake: 0.46, burn: { damage: 30, time: 3 } },
    ultimate: { name: "Lò Than Đỏ", windup: 0.5, active: 0.12, recover: 0.5, chain: 0.95, shape: { kind: "circle", reach: 5, ahead: 0 }, hits: 1, damage: 260, lunge: 0, push: 3, stagger: true, mark: true, energy: 0, freeze: 0.1, shake: 0.8, zone: { look: "fire", element: "ember", radius: 5, time: 5, every: 0.5, damage: 46, slow: 0, heal: 0 }, zoneAhead: 0 },
  },
  {
    id: "moc", name: "Mộc", element: "mist", hp: 1000,
    hits: [
      { windup: 0.17, active: 0.08, recover: 0.33, chain: 0.36, shape: { kind: "arc", reach: 3.1, angle: 1.9 }, hits: 1, damage: 54, lunge: 0.35, push: 2.2, energy: 4, freeze: 0.055, shake: 0.26 },
      { windup: 0.17, active: 0.08, recover: 0.33, chain: 0.36, shape: { kind: "arc", reach: 3.1, angle: 1.9 }, hits: 1, damage: 58, lunge: 0.35, push: 2.2, energy: 4, freeze: 0.055, shake: 0.26 },
      { windup: 0.16, active: 0.1, recover: 0.34, chain: 0.38, shape: { kind: "line", reach: 3.6, width: 1.5 }, hits: 1, damage: 72, lunge: 0.7, push: 3.4, energy: 4, freeze: 0.06, shake: 0.28 },
      { windup: 0.3, active: 0.1, recover: 0.5, chain: 0.66, shape: { kind: "circle", reach: 2.5, ahead: 1.8 }, hits: 1, damage: 112, lunge: 0.4, push: 4, stagger: true, mark: true, energy: 7, freeze: 0.085, shake: 0.46 },
    ],
    heavy: { windup: 0.4, active: 0.1, recover: 0.48, chain: 0.76, shape: { kind: "circle", reach: 3, ahead: 2.1 }, hits: 1, damage: 176, lunge: 0.8, push: 5, stagger: true, mark: true, energy: 9, freeze: 0.095, shake: 0.55 },
    skill: { name: "Màn Sương", cooldown: 10, windup: 0.3, active: 0.1, recover: 0.4, chain: 0.6, shape: { kind: "circle", reach: 0, ahead: 0 }, hits: 1, damage: 0, lunge: 0, push: 0, energy: 14, freeze: 0, shake: 0, heal: 0.08, zone: { look: "mist", element: "mist", radius: 4, time: 5, every: 1, damage: 34, slow: 0.45, heal: 0.03 }, zoneAhead: 4 },
    ultimate: { name: "Mưa Sương", windup: 0.5, active: 0.1, recover: 0.5, chain: 0.95, shape: { kind: "circle", reach: 6, ahead: 0 }, hits: 1, damage: 140, lunge: 0, push: 2, stagger: true, mark: true, energy: 0, freeze: 0.06, shake: 0.4, heal: 0.4, zone: { look: "mist", element: "mist", radius: 6, time: 6, every: 1, damage: 40, slow: 0.45, heal: 0.05 }, zoneAhead: 0 },
  },
];
