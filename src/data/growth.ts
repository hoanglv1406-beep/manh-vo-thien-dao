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
export const WEAPON_NAMES: Record<HeroId, string> = { lam: "Song kiếm khung diều", nhien: "Quạt sắt", moc: "Trượng tre sương", thach: "Búa gốm nung", vy: "Cung tre đèn", da: "Song đao ngòi bút" };

export interface Loot { xp: number; copper: number }
/** Phần từ rương, câu đố và trùm luôn tính lại từ Progress nên không ghi vào bản lưu, chỉ ghi phần từ địch. */
export const LOOT = {
  chests: { common: { xp: 50, copper: 15 }, hidden: { xp: 80, copper: 25 }, puzzle: { xp: 80, copper: 25 } } as Record<ChestKind, Loot>,
  puzzle: { xp: 100, copper: 20 } as Loot,
  /** Mở cổng đền. Nhiệm vụ chính của một vùng cho khoảng hai phần ba kinh nghiệm tới cấp trùm, phần còn lại là khoảng nửa số việc phụ. */
  gate: { xp: 100, copper: 20 } as Loot,
  boss: { xp: 400, copper: 100 } as Loot,
  foes: { scarecrow: { xp: 14, copper: 3 }, lantern: { xp: 14, copper: 3 }, crab: { xp: 22, copper: 5 }, strawman: { xp: 22, copper: 5 } } as Record<FoeKind, Loot>,
  /** Ruộng Bậc Thang. dam: sửa xong đập, flock: mỗi đàn vịt. */
  fields: {
    chests: { common: { xp: 70, copper: 25 }, hidden: { xp: 110, copper: 40 }, puzzle: { xp: 110, copper: 40 } } as Record<ChestKind, Loot>,
    puzzle: { xp: 160, copper: 30 } as Loot, dam: { xp: 210, copper: 40 } as Loot, flock: { xp: 50, copper: 15 } as Loot, boss: { xp: 600, copper: 200 } as Loot,
  },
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
  thach: {
    "don-1": { name: "Búa Đanh", text: "Đòn thứ tư và cú nện sau khi thủ mạnh hơn 25%.", change: ({ hits, heavy }) => { hits[3].damage *= 1.25; heavy.damage *= 1.25; } },
    "don-2": { name: "Vai Gốm", text: "Thủ thế chặn 90% sát thương, và dễ đỡ đúng lúc hơn.", change: ({ guard }) => { if (guard) { guard.cut = 0.9; guard.parry = 0.35; } } },
    "ky-1": { name: "Đất Nện", text: "Tường Gốm đứng thêm 4 giây.", change: ({ skill }) => { if (skill.wall) skill.wall.time += 4; } },
    "ky-2": { name: "Tường Dài", text: "Tường Gốm rộng hơn 1,8 mét.", change: ({ skill }) => { if (skill.wall) skill.wall.width += 1.8; } },
    "chieu-1": { name: "Lò Bền", text: "Lò Nung Dậy che chở cả đội thêm 4 giây.", change: ({ ultimate }) => { if (ultimate.ward) ultimate.ward.time += 4; } },
    "chieu-2": { name: "Men Dày", text: "Lò Nung Dậy giảm 50% sát thương thay vì 35%.", change: ({ ultimate }) => { if (ultimate.ward) ultimate.ward.share = 0.5; } },
  },
  vy: {
    "don-1": { name: "Dây Cung Dẻo", text: "Kéo căng cung chỉ mất 0,55 giây.", change: ({ aim }) => { if (aim) aim.draw = 0.55; } },
    "don-2": { name: "Tên Xuyên", text: "Phát ngắm bắn xuyên qua mọi địch trên đường.", change: ({ heavy }) => { if (heavy.arrow) heavy.arrow.pierce = true; } },
    "ky-1": { name: "Rọi Rộng", text: "Tên Rọi nổ rộng hơn 1,2 mét.", change: ({ skill }) => { if (skill.arrow) skill.arrow.burst = 4.2; } },
    "ky-2": { name: "Rọi Kỹ", text: "Điểm yếu lộ ra thêm 4 giây và rõ hơn: 35% thay vì 30%.", change: ({ skill }) => { skill.weaken = { more: 0.35, time: 12 }; } },
    "chieu-1": { name: "Mưa Lâu", text: "Mưa Sao Đèn rơi thêm 1,2 giây.", change: ({ ultimate }) => { if (ultimate.zone) ultimate.zone.time += 1.2; } },
    "chieu-2": { name: "Trời Sao", text: "Mưa Sao Đèn phủ rộng hơn 1,5 mét.", change: ({ ultimate }) => { if (ultimate.zone) ultimate.zone.radius += 1.5; } },
  },
  da: {
    "don-1": { name: "Nét Dồn", text: "Đòn thứ ba chém bốn nhịp thay vì hai.", change: ({ hits }) => { hits[2].hits = 4; hits[2].damage *= 0.75; } },
    "don-2": { name: "Nét Phóng", text: "Đòn nặng mạnh hơn 30% và lướt xa hơn 1 mét.", change: ({ heavy }) => { heavy.damage *= 1.3; heavy.lunge += 1; } },
    "ky-1": { name: "Nét Dài", text: "Nét Mực đưa đi xa tới 11 mét.", change: ({ skill }) => { skill.blink = 11; } },
    "ky-2": { name: "Mực Đặc", text: "Mây mực làm địch mù 5 giây thay vì 3.", change: ({ skill }) => { if (skill.zone) skill.zone.blind = 5; } },
    "chieu-1": { name: "Đêm Dài", text: "Đêm Loang chém thêm ba nhát.", change: ({ ultimate }) => { ultimate.hits += 3; ultimate.active += 0.4; ultimate.recover -= 0.05; ultimate.chain += 0.4; } },
    "chieu-2": { name: "Loang Xa", text: "Vũng mực của Đêm Loang rộng hơn 1,5 mét.", change: ({ ultimate }) => { ultimate.shape = { kind: "circle", reach: 7.5, ahead: 0 }; if (ultimate.zone) ultimate.zone.radius = 7.5; } },
  },
};
