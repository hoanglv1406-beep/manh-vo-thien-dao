import type { HeroId } from "./characters";
import type { IslandSpec } from "./world";

/** Khám phá: rương, câu đố, đảo nhỏ. Mét, giây, radian. Id đã phát hành thì không đổi, vì bản lưu ghi theo id. */

export type ChestKind = "common" | "hidden" | "puzzle";
export interface ChestSpec {
  id: string; kind: ChestKind; x: number; z: number;
  /** Mặt trước quay về góc này. */
  turn: number;
  /** Độ cao mặt sàn, khi rương không nằm trên mặt đất. */
  y?: number;
}

export const CHESTS: readonly ChestSpec[] = [
  { id: "hien-nha", kind: "common", x: -18.62, z: 4.55, turn: 1.476, y: 2.13 },
  { id: "go-vach", kind: "common", x: 4.3, z: -18.05, turn: 0.1, y: 6 },
  { id: "dinh-vach", kind: "common", x: 7.6, z: -25.4, turn: -0.9, y: 12.09 },
  { id: "thap-dieu", kind: "common", x: 74.3, z: -4.55, turn: 0, y: 3.79 },
  { id: "trai-dich", kind: "common", x: 66.6, z: -5.2, turn: 0.4 },
  { id: "khe-vach", kind: "hidden", x: -4.4, z: -34.6, turn: Math.PI },
  { id: "dao-nho", kind: "hidden", x: -37.4, z: -45.2, turn: 0.75 },
  { id: "dao-suong", kind: "puzzle", x: -61, z: -3.4, turn: Math.PI / 2 },
];
export const CHEST = { width: 0.95, height: 0.46, depth: 0.6, reach: 1.7, openTime: 0.7 };

/** Mỗi rương thêm chừng này. Phần thưởng luôn tính lại từ số rương đã mở, không cộng dồn vào chỗ khác. */
export const REWARDS = { commonHp: 0.02, hiddenStamina: 8, puzzleCooldown: 0.9 };

/** Hai đảo nhỏ: một chỉ lượn từ đỉnh vách mới tới, một ở cuối cầu sương. */
export const HIDDEN_ISLE: IslandSpec = { x: -36, z: -44, y: 4.5, radius: 5, depth: 6, seed: 3.3, bumps: 0.12, rings: 6, sides: 26 };
export const MIST_ISLE: IslandSpec = { x: -59, z: -3, y: 4, radius: 6.5, depth: 8, seed: 5.9, bumps: 0.12, rings: 7, sides: 30 };

export const PUZZLES = ["chong-chong", "thap-den", "cau-suong"] as const;
export type PuzzleId = (typeof PUZZLES)[number];

/** Gió thổi về (x, z) này: cùng hướng diều trên trời đang bay lệch, xem Kites.ts. */
export const WIND_WAY = { x: 0.55, z: -0.8 };

/** Xoay từng nấc một phần tám vòng. Nấc 0 là đón đúng hướng gió. */
export const PINWHEELS = {
  steps: 8, reach: 1.7, height: 2.25,
  posts: [{ x: 22.9, z: 14.3, start: 5 }, { x: 25, z: 15.8, start: 3 }, { x: 27.1, z: 17.3, start: 6 }],
  /** Cọc treo dải lụa chỉ hướng gió. */
  ribbon: { x: 23, z: 17.4 },
};

export type Symbol = "leaf" | "moon" | "wave" | "kite";
/** Câu đố cần đúng một người: tới gần mà đội thiếu người đó thì nhắc. Đi quá xa rồi quay lại thì nhắc lần nữa. */
export const PUZZLE_NEEDS: { puzzle: PuzzleId; hero: HeroId; x: number; z: number }[] = [
  { puzzle: "thap-den", hero: "nhien", x: 33.6, z: -9.8 }, { puzzle: "cau-suong", hero: "moc", x: -34, z: 0.5 },
];
export const NEED_REACH = { near: 6, far: 14 };

export const LAMPS = {
  /** Thứ tự phải thắp, cũng là thứ tự khắc trên bia từ trên xuống. */
  order: ["moon", "leaf", "kite", "wave"] as Symbol[],
  posts: [
    { x: 31.7, z: -11.7, symbol: "kite" }, { x: 35.4, z: -11.9, symbol: "moon" },
    { x: 35.4, z: -7.8, symbol: "wave" }, { x: 31.7, z: -7.9, symbol: "leaf" },
  ] as { x: number; z: number; symbol: Symbol }[],
  stele: { x: 36.6, z: -9.9, turn: -Math.PI / 2 },
  /** Bán kính tính trúng đòn, và nghỉ bao lâu sau khi thắp sai. */
  radius: 0.4, wrongTime: 1,
};

export const MIST_BRIDGE = {
  /** Chậu nằm lệch sang bên để không chắn đầu cầu; cầu đi từ phía start sang tâm đảo. */
  basin: { x: -34, z: 0.5 },
  start: { x: -33.4, z: -3 },
  /** Cầu hiện bao lâu sau khi sương tan khỏi chậu, và nhấp nháy báo sắp tan từ lúc nào. */
  time: 16, warn: 4,
  width: 2.4, thick: 0.4,
  /** Hai đầu cầu gối vào trong mép đảo. */
  overlap: 1.6,
};
