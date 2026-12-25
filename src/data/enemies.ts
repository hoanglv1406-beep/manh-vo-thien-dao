/** Địch: đồ làng nghề bị tro nhập. Mét, giây, m/s. */
export type FoeKind = "scarecrow" | "lantern" | "crab" | "strawman";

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
  /** Mai chắn phía trước: angle là nửa góc che, share là phần sát thương lọt qua. Nứt đủ một vết thì vỡ, open giây sau mọc lại. */
  shell?: { angle: number; share: number; open: number };
  /** Đứng giả cảnh vật tới khi người chơi vào gần chừng này mét. Bị đánh trước thì choáng stun giây. */
  ambush?: { within: number; stun: number };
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
  // Quay chậm: vòng ra sau lưng là đánh được vào chỗ mềm.
  crab: {
    name: "Cua Giáp Bùn", hp: 820, damage: 130, speed: 2.6, turnRate: 1.7, radius: 0.62, height: 1.15,
    sight: 11, near: 0, far: 1.9, strikeFrom: 2.5, windup: 0.85, lockAim: 0.3, recover: 1, rest: [0.8, 1.6],
    arc: { reach: 3, angle: 1.6, lunge: 1.3 }, shell: { angle: (70 * Math.PI) / 180, share: 0.15, open: 5 }, hover: 0,
  },
  strawman: {
    name: "Bù Nhìn Rơm", hp: 720, damage: 125, speed: 3.8, turnRate: 9, radius: 0.45, height: 1.85,
    sight: 11, near: 0, far: 1.7, strikeFrom: 2.4, windup: 0.7, lockAim: 0.2, recover: 0.75, rest: [0.6, 1.3],
    arc: { reach: 2.9, angle: 1.9, lunge: 1.1 }, ambush: { within: 4.5, stun: 1.5 }, hover: 0,
  },
};

/** Mỗi cấp trên cấp 1, địch thêm chừng này phần máu và sát thương so với số gốc trong FOES. */
export const FOE_LEVEL = { hp: 0.09, damage: 0.04 } as const;

/** Chỉ số của một loại địch ở một cấp. Cấp 1 là đúng số gốc. */
export function foeAt(kind: FoeKind, level: number): FoeSpec {
  const base = FOES[kind], up = level - 1;
  return up <= 0 ? base : { ...base, hp: Math.round(base.hp * (1 + FOE_LEVEL.hp * up)), damage: Math.round(base.damage * (1 + FOE_LEVEL.damage * up)) };
}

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
  /** Không tự bước xuống chỗ nước ngập quá chừng này mét. */
  wade: 0.5,
  /** Khoảng cách giữa hai con, để không chồng lên nhau. */
  space: 1.15,
  /** Số con cùng lúc được ra đòn, theo loại. */
  turns: { scarecrow: 1, lantern: 1, crab: 1, strawman: 1 } as Record<FoeKind, number>,
} as const;

export interface CampSpec {
  name: string;
  /** Cấp cố định của cả trại, nằm trong khoảng cấp của vùng (ZONES). Không đổi theo cấp người chơi. */
  level: number;
  x: number; z: number;
  /** Địch không đuổi quá xa tâm trại. */
  leash: number;
  foes: { kind: FoeKind; x: number; z: number }[];
}

export const CAMPS: CampSpec[] = [
  { name: "đầu cầu", level: 1, x: 30, z: 5.5, leash: 11, foes: [{ kind: "scarecrow", x: 30, z: 5.5 }] },
  {
    name: "Đảo Diều", level: 3, x: 67, z: 0, leash: 17,
    foes: [{ kind: "scarecrow", x: 65, z: -1 }, { kind: "scarecrow", x: 64, z: 2.4 }, { kind: "lantern", x: 69.4, z: -6.8 }, { kind: "lantern", x: 77.4, z: -1.8 }],
  },
];
