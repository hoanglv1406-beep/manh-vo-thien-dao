import type { Updraft } from "../player/PlayerController";

/** Bản đồ: mét, x sang đông, z xuống nam, y lên trời. Góc 0 nhìn về +z. */

export const LOOK_OF_WORLD = {
  skyTop: "#3f9fe0", skyHorizon: "#d4f0ee", skyBelow: "#eaf6ee",
  fogColor: "#cfeceb", fogNear: 90, fogFar: 360,
  sunColor: "#fff1cf", sunPower: 2.5, sunFrom: [0.55, 0.95, 0.5] as [number, number, number],
  skyLight: "#d8efff", groundLight: "#93a86a", ambientPower: 2.1,
  shadowRadius: 34, shadowMap: 2048,
  /**
   * Độ sáng từng nấc của tô bóng kiểu hoạt hình, từ khuất nắng tới hướng nắng.
   * Hai nấc đầu phải bằng 0: mặt khuất nắng khi đó giống hệt mặt nằm trong bóng, nên không lộ sọc bóng đổ.
   */
  toonSteps: [0, 0, 180, 255],
};

export const COLORS = {
  grass: ["#7cc04f", "#8fcf58", "#69b04a"], grassTip: "#c4e86c",
  dirt: ["#d9b67c", "#cfa76c"], rim: "#b9c86a",
  rock: ["#9d8f83", "#8c8078", "#b0a08e", "#7f7672"], soil: ["#9a6a45", "#87593a"],
  wood: "#8d5a36", woodDark: "#5f3b26", woodLight: "#b98350", plank: ["#b07a48", "#a26e40", "#bd8854"],
  bambooWall: "#dcb878", bambooWallDark: "#c19a5c", thatch: ["#c79a4c", "#b8893f", "#d4a95a"],
  rope: "#d8c79c", door: "#4c3323", windowGlow: "#ffd982", clay: "#bf6a43", cloth: ["#e4573d", "#f2b134", "#2f9c95", "#f4efe0", "#d8527a"],
  leaves: ["#5cab4b", "#79bd4f", "#4d9c55"], palmLeaves: ["#5fb04c", "#74bb48"], bark: "#8a5b3d",
  bamboo: "#8fb84a", bambooLeaf: "#6aa344",
  lanterns: ["#ff6a3c", "#ffb53a", "#ff8f4a", "#ffd76a"],
  flowers: ["#ffffff", "#ffd54a", "#ff8fab", "#ff7043"],
  wind: "#eafff8", cloud: "#ffffff",
};

export interface IslandSpec { x: number; z: number; y: number; radius: number; depth: number; seed: number; bumps: number; rings: number; sides: number }

export const VILLAGE_ISLAND: IslandSpec = { x: 0, z: 0, y: 0, radius: 38, depth: 24, seed: 1.7, bumps: 0.42, rings: 28, sides: 80 };
export const KITE_ISLAND: IslandSpec = { x: 70, z: 0, y: 1, radius: 14, depth: 13, seed: 4.1, bumps: 0.25, rings: 12, sides: 48 };
export const FAR_ISLETS: IslandSpec[] = [
  { x: -120, z: -90, y: 14, radius: 16, depth: 20, seed: 2.2, bumps: 1.5, rings: 4, sides: 18 },
  { x: 60, z: -170, y: 30, radius: 24, depth: 30, seed: 5.3, bumps: 2, rings: 4, sides: 20 },
  { x: 175, z: -60, y: -6, radius: 18, depth: 24, seed: 7.9, bumps: 1.5, rings: 4, sides: 18 },
  { x: -70, z: 160, y: -10, radius: 20, depth: 26, seed: 9.4, bumps: 1.5, rings: 4, sides: 18 },
  { x: 130, z: 130, y: 20, radius: 13, depth: 18, seed: 3.6, bumps: 1.2, rings: 4, sides: 16 },
];

export const SPAWN = { x: 0, z: 25, facing: Math.PI };
/** Rơi thấp hơn killY thì hồi sinh. Màn hình bắt đầu mờ từ fadeY. */
export const FALL = { fadeY: -17, killY: -30 };

export const CLIFF = {
  x: 0, z: -24, radiusX: 14, radiusZ: 8.6, height: 12,
  ledgeHeight: 6, ledgeWidth: 1.8, bury: 1.6, sides: 60, seed: 11, roughness: 0.12,
};

export const PLAZA = { x: 0, z: 4, radius: 6 };
export const PATH_WIDTH = 1.5;
/** Đường đất. Lối tới từng nhà được tự nối thêm từ chân cầu thang. */
export const PATHS: [number, number][][] = [
  [[0, 27], [0.6, 16], [0, 4]],
  [[0, 4], [-0.8, -6], [0, -14.5]],
  [[0, 4], [12, 5], [24, 2.6], [37, 2]],
];

/** Nhà luôn quay mặt về sân làng. */
export const HOUSES: { x: number; z: number; roof: number; cloth: number }[] = [
  { x: 15, z: 17, roof: 0, cloth: 0 },
  { x: -14.5, z: 17, roof: 1, cloth: 1 },
  { x: -21, z: 2, roof: 2, cloth: 2 },
  { x: -17, z: -12, roof: 0, cloth: 4 },
  { x: 18.5, z: -8, roof: 1, cloth: 3 },
];
export const HOUSE = {
  width: 6.2, depth: 4.4, floor: 2.2, wall: 2.5, veranda: 1.8, ridge: 2.5, eave: 0.8,
  postRadius: 0.14, railHeight: 0.85, stairRun: 3.1, stairWidth: 1.4, stairSteps: 9,
};

export const BRIDGE = { z: 2, width: 2.4, sag: 1, overlap: 1.8, railHeight: 1.05, postEvery: 2.1, plank: 0.36, slab: 0.45, segments: 14 };

export const KITE_TOWER = { x: 73, z: -3, size: 4.4, floor: 2.8, pole: 9 };

export const LANTERN_POLES: { x: number; z: number }[] = [
  { x: -6.6, z: 8.5 }, { x: 6.6, z: 9.2 }, { x: 6.4, z: -1.6 }, { x: -6.6, z: -1.2 },
  { x: -2.4, z: 21 }, { x: 2.8, z: 14.5 }, { x: -3, z: -11 }, { x: 20, z: 5.8 }, { x: 31, z: 0.2 },
  { x: 60.5, z: 4.6 }, { x: 66.5, z: 3.6 },
];
/** Dây đèn nối giữa các cột, theo thứ tự trong LANTERN_POLES. */
export const LANTERN_STRINGS: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [9, 10]];
export const LANTERN = { poleHeight: 3.9, sag: 0.8, perString: 6, size: 0.3 };

export const WINDS: Updraft[] = [
  // Giữa hai đảo: bắt gió để sang Đảo Diều.
  { x: 47, z: 13, radius: 3.4, bottom: -16, top: 15, lift: 6 },
  // Cạnh vách: bay thẳng lên đỉnh.
  { x: 19.5, z: -21, radius: 2.4, bottom: -1, top: 17, lift: 6 },
];

export const VEGETATION = {
  seed: 23,
  // trunk: bán kính va chạm. foot: bán kính gốc nhìn thấy. sink: chôn sâu bao nhiêu dưới điểm đất thấp nhất quanh gốc.
  oaks: { count: 15, height: 6.4, gap: 4.5, trunk: 0.42, foot: 0.8, sink: 0.08 },
  // Đáy model dừa vát vào trong khoảng 0,3 m, phải chôn hết phần vát.
  palms: { count: 12, height: 7, gap: 4, trunk: 0.32, foot: 0.7, sink: 0.36 },
  bamboo: { count: 20, gap: 2.4, trunk: 0.55, foot: 0.5, sink: 0.05 },
  grass: { village: 6500, kite: 1100, cliff: 420, height: 0.42 },
  flowers: 420,
};

export const FLYING_KITES: { x: number; z: number; ground: "village" | "kite" | "tower"; height: number; lean: number; size: number; colors: [number, number]; shape: "leaf" | "moon" }[] = [
  { x: -9, z: 25, ground: "village", height: 17, lean: 9, size: 1.7, colors: [0, 1], shape: "leaf" },
  { x: 24, z: 16, ground: "village", height: 21, lean: 11, size: 2, colors: [2, 3], shape: "moon" },
  { x: -29, z: 8, ground: "village", height: 19, lean: 8, size: 1.8, colors: [4, 1], shape: "moon" },
  { x: 73, z: -3, ground: "tower", height: 12, lean: 7, size: 2.8, colors: [0, 3], shape: "moon" },
  { x: 63, z: -8, ground: "kite", height: 14, lean: 7, size: 1.5, colors: [1, 2], shape: "leaf" },
];

export const CLOUDS = { below: 34, above: 16, seed: 5, spin: 0.0035 };
