/** Tải và gỡ vùng. Mét, mili giây, byte. */
export const REGIONS = {
  /** Cách mép vùng dưới load mét thì bắt đầu tải, trên unload mét thì gỡ. Chênh nhau xa để đi qua đi lại không tải mãi. */
  load: 130, unload: 190,
  /** Mỗi khung hình được dựng chừng này, và khi đang chờ sau màn mờ thì chừng này. */
  budget: 4, hurry: 28,
  /** Mỗi khung hình gửi lên GPU không quá chừng này byte và chừng này khối. */
  upload: 500_000, meshes: 4,
  /** Hình chi tiết và hình nhìn xa đổi cho nhau ở mốc `detail` của vùng, lệch chừng này mét để không nhấp nháy ở ranh giới. */
  slack: 4,
} as const;

/**
 * Cấp của từng vùng trong game.md. Địch có cấp cố định trong khoảng này và không mạnh lên theo người chơi;
 * trùm đứng ở cấp to. from cũng là cấp đề nghị khi bước vào vùng, để bản đồ hiện. built: vùng đã dựng.
 */
export interface ZoneSpec { id: string; name: string; from: number; to: number; built: boolean }
export const ZONES: readonly ZoneSpec[] = [
  { id: "lang", name: "Làng Diều", from: 1, to: 5, built: true },
  { id: "ruong-bac-thang", name: "Ruộng Bậc Thang", from: 5, to: 10, built: true },
  { id: "rung-tre-suong", name: "Rừng Tre Sương", from: 10, to: 15, built: false },
  { id: "tan-tich-tro", name: "Tàn Tích Tro", from: 15, to: 20, built: false },
];

/** Cả quần đảo làng là một vùng: tính từ tâm tới mép ngoài cùng (Đảo Diều, đảo đền). */
export const VILLAGE_REGION = { x: 5, z: -12, radius: 92 };
/** Trong vòng này không có đất của làng, chỉ có cầu dây. Mép bắc của vòng nằm ngay sau đầu cầu phía ruộng. */
export const TERRACE_REGION = { x: 0, z: 150, radius: 68 };
/** Camera cách mép vùng xa hơn chừng này mét thì vẽ hình nhìn xa thay cho hình chi tiết. */
export const DETAIL = { village: 1, terraces: 38 };
