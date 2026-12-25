import type { ChestKind } from "./adventure";
import type { HeroId, HeroSpec } from "./characters";
import type { FoeKind } from "./enemies";

/** Lên cấp, vũ khí, cây kỹ năng. Cấp 1 không cộng gì: đúng bằng chỉ số gốc trong characters.ts. */

export const LEVEL = {
  most: 20,
  /** Mỗi cấp thêm chừng này phần máu, sát thương đòn và sát thương phản ứng. */
  hp: 0.03, damage: 0.03,
  /** Kinh nghiệm để từ cấp n lên n + 1. */
  need: (level: number) => 100 + 40 * (level - 1),
  /** Cứ chừng này cấp được một điểm kỹ năng. Điểm dùng riêng cho từng người, không phải chia nhau. */
  pointEvery: 3,
} as const;

/** Nâng vũ khí: giá từng bậc bằng Mảnh Đồng, mỗi bậc thêm chừng này phần sát thương đòn. */
export const WEAPON = { costs: [20, 40, 70, 110, 160] as readonly number[], damage: 0.08 };
export const WEAPON_NAMES: Record<HeroId, string> = { lam: "Song kiếm khung diều", nhien: "Quạt sắt", moc: "Trượng tre sương" };

export interface Loot { xp: number; copper: number }
/** Phần từ rương, câu đố và trùm luôn tính lại từ Progress nên không ghi vào bản lưu, chỉ ghi phần từ địch. */
export const LOOT = {
  chests: { common: { xp: 50, copper: 15 }, hidden: { xp: 80, copper: 25 }, puzzle: { xp: 80, copper: 25 } } as Record<ChestKind, Loot>,
  puzzle: { xp: 100, copper: 20 } as Loot,
  boss: { xp: 400, copper: 100 } as Loot,
  foes: { scarecrow: { xp: 14, copper: 3 }, lantern: { xp: 14, copper: 3 } } as Record<FoeKind, Loot>,
};

/** Ba nhánh, mỗi nhánh hai ô: ô 2 cần ô 1. Id ô là "nhánh-số" và được ghi vào bản lưu, nên không đổi. */
export const BRANCHES = ["don", "ky", "chieu"] as const;
export type Branch = (typeof BRANCHES)[number];
export type NodeId = `${Branch}-${1 | 2}`;
export const NODE_IDS: readonly NodeId[] = BRANCHES.flatMap(branch => [`${branch}-1`, `${branch}-2`] as NodeId[]);
export const BRANCH_NAMES: Record<Branch, string> = { don: "Đòn đánh", ky: "Kỹ năng", chieu: "Chiêu cuối" };

export interface SkillNode {
  name: string; text: string;
  /** Sửa thẳng vào bản sao chỉ số của người đó. */
  change(spec: HeroSpec): void;
}

export const TREES: Record<HeroId, Record<NodeId, SkillNode>> = {
  lam: {
    "don-1": { name: "Nhịp Dồn", text: "Đòn thứ ba chém thêm một nhịp.", change: ({ hits }) => { hits[2].hits = 3; } },
    "don-2": { name: "Kiếm Vút", text: "Đòn nặng lướt xa hơn 1 mét và mạnh hơn 20%.", change: ({ heavy }) => { heavy.lunge += 1; heavy.shape = { kind: "line", reach: 4.4, width: 2.4 }; heavy.damage *= 1.2; } },
    "ky-1": { name: "Dây Căng", text: "Dây Diều Ngân hồi nhanh hơn 1,5 giây.", change: ({ skill }) => { skill.cooldown -= 1.5; } },
    "ky-2": { name: "Dây Đôi", text: "Dây Diều Ngân đánh năm nhịp thay vì ba.", change: ({ skill }) => { skill.hits = 5; } },
    "chieu-1": { name: "Gió Rộng", text: "Khúc Gió Lộng cuốn rộng hơn 1,2 mét.", change: ({ ultimate }) => { ultimate.shape = { kind: "circle", reach: 5.6, ahead: 0 }; } },
    "chieu-2": { name: "Điệp Khúc", text: "Khúc Gió Lộng đánh thêm ba nhịp.", change: ({ ultimate }) => { ultimate.hits += 3; } },
  },
  nhien: {
    "don-1": { name: "Than Bám", text: "Đòn thứ tư và đòn nặng làm địch cháy 2 giây.", change: ({ hits, heavy }) => { hits[3].burn = { damage: 24, time: 2 }; heavy.burn = { damage: 24, time: 2 }; } },
    "don-2": { name: "Vòng Quạt Lớn", text: "Đòn nặng quét rộng hơn 0,8 mét và thêm một vòng.", change: ({ heavy }) => { heavy.shape = { kind: "circle", reach: 4.1, ahead: 0 }; heavy.hits += 1; } },
    "ky-1": { name: "Quạt Xòe", text: "Quạt Lửa tỏa rộng và xa hơn.", change: ({ skill }) => { skill.shape = { kind: "arc", reach: 6.4, angle: 2.6 }; } },
    "ky-2": { name: "Lửa Lì", text: "Lửa từ Quạt Lửa cháy lâu gấp đôi.", change: ({ skill }) => { if (skill.burn) skill.burn.time *= 2; } },
    "chieu-1": { name: "Lò Lâu Tàn", text: "Lò Than Đỏ cháy thêm 2 giây.", change: ({ ultimate }) => { if (ultimate.zone) ultimate.zone.time += 2; } },
    "chieu-2": { name: "Lò Rực", text: "Vùng than của Lò Than Đỏ nóng hơn 40%.", change: ({ ultimate }) => { if (ultimate.zone) ultimate.zone.damage *= 1.4; } },
  },
  moc: {
    "don-1": { name: "Tay Trượng Dài", text: "Ba đòn đầu với xa hơn nửa mét.", change: ({ hits }) => { for (const move of hits.slice(0, 3)) move.shape = { ...move.shape, reach: move.shape.reach + 0.5 }; } },
    "don-2": { name: "Nện Sương", text: "Đòn nặng mạnh hơn 30% và nạp thêm năng lượng.", change: ({ heavy }) => { heavy.damage *= 1.3; heavy.energy += 6; } },
    "ky-1": { name: "Sương Dày", text: "Màn Sương rộng hơn 1 mét, làm chậm mạnh hơn.", change: ({ skill }) => { if (skill.zone) { skill.zone.radius += 1; skill.zone.slow = 0.62; } } },
    "ky-2": { name: "Sương Lành", text: "Đứng trong Màn Sương hồi máu nhanh hơn một nửa.", change: ({ skill }) => { if (skill.zone) skill.zone.heal *= 1.5; } },
    "chieu-1": { name: "Mưa Dai", text: "Mưa Sương kéo dài thêm 3 giây.", change: ({ ultimate }) => { if (ultimate.zone) ultimate.zone.time += 3; } },
    "chieu-2": { name: "Mưa Mát", text: "Mưa Sương hồi ngay 60% máu thay vì 40%.", change: ({ ultimate }) => { ultimate.heal = 0.6; } },
  },
};
