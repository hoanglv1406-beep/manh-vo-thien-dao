/** Số ngẫu nhiên 0..1 lặp lại được theo seed, để bản đồ và test luôn giống nhau. */
export function seeded(seed = 1): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 1831565813) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ngẫu nhiên thật, chỉ cho hiệu ứng hình ảnh. */
export const rand = (low: number, high: number) => low + Math.random() * (high - low);
export const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** Hệ số làm mềm không phụ thuộc tốc độ khung hình. */
export const smooth = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** Hiệu hai góc, luôn trong khoảng -PI..PI. */
export const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
