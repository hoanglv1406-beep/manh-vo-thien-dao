/** Tải và gỡ vùng. Mét, mili giây, byte. */
export const REGIONS = {
  /** Cách mép vùng dưới load mét thì bắt đầu tải, trên unload mét thì gỡ. Chênh nhau xa để đi qua đi lại không tải mãi. */
  load: 130, unload: 190,
  /** Mỗi khung hình được dựng chừng này, và khi đang chờ sau màn mờ thì chừng này. */
  budget: 4, hurry: 28,
  /** Mỗi khung hình gửi lên GPU không quá chừng này byte và chừng này khối. */
  upload: 500_000, meshes: 4,
} as const;

/** Cả quần đảo làng là một vùng: tính từ tâm tới mép ngoài cùng (Đảo Diều, đảo đền). */
export const VILLAGE_REGION = { x: 5, z: -12, radius: 92 };
