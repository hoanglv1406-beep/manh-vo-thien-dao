import { TERRACE_STATIONS } from "./terraces";

/** Bản đồ phím M: khu có tên, trạm, và khung nhìn. Mét. Id khu đã phát hành thì không đổi, vì bản lưu ghi theo id. */

export interface AreaSpec {
  id: string; name: string; zone: string;
  /** Chỗ ghi tên trên bản đồ, cũng là tâm của khu hình tròn. */
  x: number; z: number;
  /** Ghi tên lệch sang chỗ khác, để không đè lên trạm. */
  label?: [x: number, z: number];
  /** Khu hình tròn quanh (x, z). Khu của ruộng chia theo tầng nên ghi tier, và khoảng góc (độ, quanh đỉnh núi). */
  radius?: number;
  tier?: number; from?: number; to?: number;
  /** Không để lộ là có đảo ở đây cho tới khi người chơi tới. */
  secret?: true;
}

const LANG = "lang", RUONG = "ruong-bac-thang";
export const AREAS: readonly AreaSpec[] = [
  { id: "san-lang", name: "Sân Làng", zone: LANG, x: 0, z: 9, radius: 21, label: [-7, 14] },
  { id: "vach-gio", name: "Vách Gió", zone: LANG, x: 0, z: -26, radius: 17 },
  { id: "bai-dong", name: "Bãi Đông", zone: LANG, x: 29, z: 2, radius: 17 },
  { id: "mep-tay", name: "Mép Tây", zone: LANG, x: -28, z: 1, radius: 15 },
  { id: "dao-dieu", name: "Đảo Diều", zone: LANG, x: 70, z: 0, radius: 17 },
  { id: "dao-nho", name: "Đảo Nhỏ", zone: LANG, x: -36, z: -44, radius: 7.5, secret: true },
  { id: "dao-suong", name: "Đảo Sương", zone: LANG, x: -59, z: -3, radius: 9.5, secret: true },
  { id: "den", name: "Đền Chuông Vỡ", zone: LANG, x: 0, z: -68, radius: 24, label: [0, -79] },
  { id: "bai-cau", name: "Bãi Đầu Cầu", zone: RUONG, x: 12, z: 98, tier: 0 },
  { id: "xom-ma", name: "Xóm Mạ", zone: RUONG, x: 20, z: 108, tier: 1 },
  { id: "ho-can", name: "Hồ Cạn", zone: RUONG, x: -38, z: 132, tier: 2, from: -180, to: -16 },
  { id: "ruong-lua", name: "Ruộng Lúa Vàng", zone: RUONG, x: 6, z: 119, tier: 2 },
  { id: "ho-be", name: "Hồ Bè", zone: RUONG, x: 37, z: 143, tier: 3, from: 18, to: 180 },
  { id: "ruong-giua", name: "Ruộng Giữa", zone: RUONG, x: -13, z: 135, tier: 3 },
  { id: "ho-guong", name: "Hồ Guồng", zone: RUONG, x: -33, z: 164, tier: 4, from: -180, to: -22 },
  { id: "ba-guong", name: "Ba Guồng", zone: RUONG, x: 23, z: 157, tier: 4 },
  { id: "chan-dap", name: "Chân Đập", zone: RUONG, x: -3, z: 162, tier: 5 },
  { id: "dam-trau", name: "Đầm Trâu Ngủ", zone: RUONG, x: 0, z: 188, tier: 6 },
];
/** Đứng ngoài khu hình tròn thêm chừng này phần bán kính vẫn tính là trong khu, để mép đảo không bị sót. */
export const AREA_SLACK = 1.2;

export const MAP_STATIONS: readonly { id: string; name: string; zone: string }[] = [
  { id: "lang", name: "Cổng Làng", zone: LANG }, { id: "den", name: "Đầu Cầu Đá", zone: LANG },
  ...TERRACE_STATIONS.map(({ id, name }) => ({ id, name, zone: RUONG })),
];

/** Chỗ ghi tên và cấp của từng vùng trên toàn cảnh. */
export const ZONE_TAGS: readonly { zone: string; x: number; z: number }[] = [
  { zone: LANG, x: 66, z: 32 }, { zone: RUONG, x: 0, z: 182 }, { zone: "rung-tre-suong", x: -112, z: 92 }, { zone: "tan-tich-tro", x: 128, z: 74 },
];
/** Khung nhìn: phần thế giới phải nằm trọn trong bản đồ. "all" là toàn cảnh. */
export interface MapView { id: string; west: number; east: number; north: number; south: number }
export const MAP_VIEWS: readonly MapView[] = [
  { id: "all", west: -172, east: 176, north: -98, south: 222 },
  { id: LANG, west: -74, east: 90, north: -94, south: 44 },
  { id: RUONG, west: -70, east: 70, north: 80, south: 218 },
];
/** Vùng chưa làm: chỉ là đám mây có tên trên toàn cảnh. */
export const CLOUD_ZONES: readonly { zone: string; x: number; z: number; radius: number }[] = [
  { zone: "rung-tre-suong", x: -112, z: 92, radius: 34 }, { zone: "tan-tich-tro", x: 128, z: 74, radius: 34 },
];
