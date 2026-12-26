import type { IslandSpec } from "./world";

/**
 * Bố cục Ruộng Bậc Thang. Mét, độ, giây.
 * Các tầng ôm quanh đỉnh núi, nên chỗ đặt ghi bằng hai số: angle là hướng nhìn từ đỉnh (0 là bắc, về phía làng; dương là đông),
 * out là cách đỉnh bao nhiêu mét.
 */
export const TERRACE_ISLAND: IslandSpec = { x: 0, z: 150, y: 0, radius: 62, depth: 44, seed: 4.4, bumps: 0, rings: 0, sides: 0 };
export const SUMMIT = { x: 0, z: 188 };

export const TIERS = {
  /** Mỗi tầng cao hơn tầng dưới chừng này. Nhảy cao 1,6 nên chỉ lên được bằng bậc đá. */
  rise: 2.4,
  /** Tầng k nằm trong khoảng cách edges[k] tính từ đỉnh. Tầng 0 ra tới mép đảo. */
  edges: [106, 88, 77, 61, 45, 31, 20],
  /** Bờ ruộng cao hơn mặt bùn, bề ngang bờ ngoài, dải khô dưới chân bờ dốc, và bề ngang chỗ dốc xuống ruộng. */
  lip: 0.35, dyke: 2.4, foot: 0.9, slope: 0.5,
  /** Bờ dốc giữa hai tầng choán chừng này trên mặt bằng. */
  riser: 0.55,
  /** Mặt nước ruộng cao hơn mặt bùn. */
  water: 0.14,
};

/** Bậc đá lên tầng 1 tới tầng 6, theo thứ tự. Bậc cuối nằm ở con đập. */
export const STEPS = { angles: [10, -14, 16, -18, 22, 0], run: 3.7, width: 2.3, count: 9 };

export type Crop = "none" | "young" | "green" | "gold";
export interface PaddySpec { tier: number; from: number; to: number; crop: Crop }
/** Từng thửa ruộng có nước. Hai thửa cạnh nhau cách một khe, khe đó thành bờ ngang. */
export const PADDIES: PaddySpec[] = [
  { tier: 1, from: -41, to: -31, crop: "young" }, { tier: 1, from: -30, to: -18.5, crop: "green" },
  { tier: 1, from: -9.5, to: -1.6, crop: "none" }, { tier: 1, from: -0.6, to: 6.4, crop: "green" },
  { tier: 2, from: -9.5, to: 0.4, crop: "gold" }, { tier: 2, from: 1.5, to: 11.5, crop: "young" },
  { tier: 2, from: 20.5, to: 28, crop: "none" }, { tier: 2, from: 29, to: 36, crop: "green" },
  { tier: 3, from: -13, to: -1, crop: "green" }, { tier: 3, from: 0.2, to: 11, crop: "none" },
  { tier: 3, from: -50, to: -37, crop: "young" }, { tier: 3, from: -35.6, to: -23, crop: "gold" },
  { tier: 4, from: -13, to: 1, crop: "none" }, { tier: 4, from: 2.6, to: 16.5, crop: "gold" },
  { tier: 4, from: 32, to: 69, crop: "none" },
  { tier: 5, from: 35, to: 56, crop: "green" }, { tier: 5, from: 58, to: 80, crop: "gold" },
  { tier: 5, from: -85, to: -55, crop: "gold" }, { tier: 5, from: -52.5, to: -24, crop: "young" },
];

export type LakeId = "can" | "be" | "guong";
export interface LakeSpec {
  id: LakeId; name: string; tier: number; angle: number; out: number;
  /** Nửa bề ngang (dọc theo tầng) và nửa bề sâu (từ ngoài vào núi). */
  wide: number; deep: number;
  /** Mức nước lúc bắt đầu. */
  high: boolean;
}
/** Ba hồ. Lòng hồ là chảo thoải, chỗ nào cũng đi bộ lên bờ được. */
export const LAKES: LakeSpec[] = [
  { id: "can", name: "Hồ Cạn", tier: 2, angle: -33, out: 66, wide: 13, deep: 8.4, high: true },
  { id: "be", name: "Hồ Bè", tier: 3, angle: 40, out: 53, wide: 17, deep: 5.6, high: false },
  { id: "guong", name: "Hồ Guồng", tier: 4, angle: -55, out: 38, wide: 13, deep: 5, high: true },
];
export const LAKE = {
  /** Đáy sâu dưới mặt bùn của tầng, và lòng hồ dốc xuống trong bao nhiêu mét. */
  depth: 2.8, shore: 3.6,
  /** Mặt nước so với mặt bùn của tầng khi cao và khi thấp. */
  high: 0.12, low: -2.5,
};

/** Mực nước dâng hoặc hạ chừng này mét mỗi giây. */
export const WATER_SPEED = 0.5;
/** Tay quay cửa nước, theo thứ tự ba hồ. Luôn nằm trên bờ khô, để mực nước nào cũng tới được. */
export const CRANKS: { angle: number; out: number }[] = [{ angle: -19.6, out: 75.4 }, { angle: 19.6, out: 59.2 }, { angle: -31.5, out: 43.4 }];
export const CRANK = { reach: 1.9, height: 1.25 };
/** Mỗi hồ một dấu khắc, có trên tay quay và trên bia ở guồng. */
export const LAKE_SYMBOLS = ["leaf", "wave", "moon"] as const;

/** Ba câu đố nước. Mỗi câu cho một thứ để sửa đập. */
export const FIELD_PUZZLES = ["bac-nuoc", "be-tre", "ba-guong"] as const;
export type FieldPuzzle = (typeof FIELD_PUZZLES)[number];
/** Hang đá dưới chân bờ dốc của Hồ Cạn: nước cao thì ngập kín cửa. Bề trong, tính từ đáy hồ. */
export const CAVE = { angle: -33, width: 2.3, height: 2.25, depth: 3.1, wall: 0.45, reach: 1.8 };
/** Bè tre trong Hồ Bè, trượt theo cung tròn quanh đỉnh núi. from là chỗ lúc đầu, to là chỗ cập bệ đá. */
export const RAFT = { from: 31, to: 46, out: 51.7, long: 2.6, wide: 2, thick: 0.42, /** Mặt bè cao hơn mặt nước. */ above: 0.25, speed: 1.9, grip: 3.2, drag: 1.4, reach: 0.22 };
/** Bệ đá giữa hồ, mặt bệ cao hơn mặt nước lúc cao chừng này: đứng trên bè nhảy thì tới, đang bơi thì không. */
export const PIER = { angle: 46, out: 53.7, size: 1.7, above: 1.55, reach: 1.9 };
/** Ba guồng cùng quay khi ba hồ ở đúng mức này. */
export const WHEEL_GOAL = [true, true, false] as const;
/** Bia trước mỗi guồng. */
export const STELE_OUT = 42.9;
/** Mỏm đá giữa Hồ Guồng: nước cao thì bơi ra leo lên được. */
export const ISLET = { angle: -60, out: 38, radius: 1.7, above: 0.4 };

/** Sân trùm trên đỉnh. */
export const ARENA = { x: SUMMIT.x, z: SUMMIT.z, radius: 14 };

/** Cầu dây nối mép nam làng với tầng dưới cùng. */
export const ROPE_BRIDGE = { x: 0.8, width: 2.4, sag: 2.6, overlap: 1.8, railHeight: 1.05, plank: 0.42, slab: 0.45, segments: 16, /** Thời gian cầu trải ra. */ time: 5 };

export const TERRACE_STATIONS = [
  { id: "cau-ruong", name: "Đầu Cầu Dây", angle: -4.5, out: 94.5 },
  { id: "dam-trau", name: "Trước Đầm Trâu", angle: 11, out: 25.6 },
] as const;

export const TERRACE_HOUSES: { angle: number; out: number; roof: number; cloth: number; side: -1 | 1 }[] = [
  { angle: 22.5, out: 82.4, roof: 1, cloth: 2, side: -1 },
  { angle: 35, out: 82.2, roof: 0, cloth: 1, side: -1 },
];
export const WATCHTOWERS: { angle: number; out: number }[] = [{ angle: -11.5, out: 91.6 }, { angle: 45, out: 69 }, { angle: -25.5, out: 37.6 }];
export const WATCHTOWER = { size: 2.7, floor: 3.2, wall: 2.1, run: 4.4 };

/** Guồng nước. Ba cái đầu là ba guồng của câu đố, theo thứ tự ba hồ. */
export const WHEELS: { angle: number; out: number }[] = [
  { angle: 40, out: 38 }, { angle: 50, out: 38 }, { angle: 60, out: 38 },
  { angle: -24.5, out: 79.9 }, { angle: 24.3, out: 63.8 },
];
export const WHEEL = { radius: 2.3, wide: 0.85, spokes: 10, spin: 0.7 };

/** Dòng nước đổ từ tầng tier xuống tầng dưới. Chỉ để nhìn, không chặn đường. */
export const FALLS: { tier: number; angle: number; wide: number }[] = [
  { tier: 1, angle: -5, wide: 2.6 }, { tier: 1, angle: -36, wide: 3.2 }, { tier: 2, angle: -24.5, wide: 2.9 }, { tier: 2, angle: 5, wide: 2.5 },
  { tier: 3, angle: -6, wide: 2.6 }, { tier: 3, angle: 24.3, wide: 3.2 }, { tier: 4, angle: 8, wide: 2.6 }, { tier: 4, angle: -28.4, wide: 2.2 },
  { tier: 5, angle: 45, wide: 3.2 }, { tier: 5, angle: -36, wide: 2.6 },
];

export const TERRACE_POLES: { angle: number; out: number }[] = [
  { angle: -6, out: 93.6 }, { angle: 6.2, out: 97 }, { angle: 15.8, out: 85 }, { angle: 28.5, out: 79.6 }, { angle: 13.4, out: 26 }, { angle: -11.4, out: 25 }, { angle: 20, out: 74.6 }, { angle: -21.6, out: 57.6 },
];
export const TERRACE_STRINGS: [number, number][] = [[0, 1], [2, 3], [4, 5]];

export const TERRACE_SIGNS: { angle: number; out: number; boards: { text: string; arrow: -1 | 1 }[] }[] = [
  { angle: 3.2, out: 96.6, boards: [{ text: "Ruộng Trên", arrow: 1 }, { text: "Làng Diều", arrow: -1 }] },
  { angle: 25.4, out: 28, boards: [{ text: "Đầm Trâu", arrow: 1 }] },
];

/** Cây tán lá và bụi tre, chọn tay để không che đường và không đứng trong nước. */
export const TERRACE_TREES: { angle: number; out: number; size?: number }[] = [
  { angle: -21, out: 89.6 }, { angle: 18, out: 93.6 }, { angle: 23, out: 91.8, size: 0.85 }, { angle: 42.5, out: 80 }, { angle: 28.6, out: 85.4, size: 0.8 },
  { angle: 52, out: 71 }, { angle: 54, out: 65 }, { angle: -52, out: 71 }, { angle: -55, out: 65, size: 0.9 },
  { angle: -58, out: 57 }, { angle: -73, out: 50 }, { angle: 64, out: 56 }, { angle: 72, out: 49 },
  { angle: 78, out: 41 }, { angle: 93, out: 35 }, { angle: -84, out: 40 }, { angle: -96, out: 34 },
  { angle: 96, out: 24 }, { angle: 118, out: 26.5 }, { angle: -102, out: 25 }, { angle: -122, out: 26 },
];
export const TERRACE_BAMBOO: { angle: number; out: number }[] = [
  { angle: -16.8, out: 90.4 }, { angle: 25.6, out: 90 }, { angle: -44, out: 80.6 }, { angle: 45, out: 78.6 }, { angle: -57, out: 68.6 }, { angle: 56, out: 68 },
  { angle: -78, out: 51 }, { angle: 76, out: 51.6 }, { angle: 99, out: 37.5 }, { angle: -98, out: 38.5 }, { angle: 130, out: 26 }, { angle: -131, out: 23.6 }, { angle: 85, out: 29 }, { angle: -91, out: 29 },
];

export const TERRACE_COLORS = {
  mud: "#7b5d43", wetMud: "#6a4d38", lakeBed: "#93805c", arena: "#806449",
  bank: ["#b98a5c", "#a67a4e", "#8f6542"],
  /** Lúa từ tầng thấp nhất (xanh non) tới tầng cao nhất (vàng óng): gốc, ngọn, và cả thửa khi nhìn từ xa. Xem `tones.ts`. */
  rice: { leaf: ["#5fb340", "#86bd42", "#b3bb40", "#d2ab3a", "#d99a2e"], tip: ["#a4de5e", "#c3e264", "#e2de6a", "#f3d364", "#fbcb58"], field: ["#7cc557", "#9bc955", "#c0c855", "#dabd52", "#e2ae48"] },
  /** Thửa để trống, chỉ có nước. */
  pond: "#9ccfe0",
  /** Nước từ mép vào giữa, rồi màu trời và mây soi trên mặt nước. */
  shore: "#b9c79a", shallow: "#6fb8ab", deep: "#1f6f80",
  mirror: { low: "#b3dbe2", high: "#58a5d2", cloud: "#eef8f6" },
};

/** Đá, rễ, dây leo, cỏ rủ trên bờ dốc: tầm vẽ, mỗi đoạn dài bao nhiêu mét, và mỗi tầng rải từ -wide tới wide độ. */
export const BANK_DECOR = { near: 24, chunk: 2.6, wide: [0, 62, 70, 82, 100, 125, 180] };

/** Khóm lúa: số khóm mỗi mét vuông, và tầm nhìn riêng vì lúa cao hơn cỏ. */
export const RICE = { perMeter: 5.2, height: 0.62, spread: 0.18, blades: 7, cell: 34, thinFrom: 12, thinTo: 28, thinShare: 0.24, fadeFrom: 42, end: 66 };
/** Cỏ trên bờ: số khóm, và ô to hơn ở làng để ít lệnh vẽ hơn. */
export const TERRACE_GRASS = { count: 16800, cell: 24 };
