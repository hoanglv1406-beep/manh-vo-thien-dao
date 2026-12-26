/** Chi tiết sống và gợn nước ở Ruộng Bậc Thang. Chỉ để nhìn: không chặn đường, không đánh được. Chỗ đặt ghi bằng angle, out như trong terraces.ts. */

type Polar = { angle: number; out: number };

/** Cò trắng: mỗi con đứng ở một chỗ, có người tới gần thì bay sang chỗ trống khác. */
export const EGRETS = {
  count: 6, shy: 6.5, /** Chỗ đáp phải cách người chơi chừng này mét. */ clear: 15, speed: 6.5, lift: 3.4,
  perches: [
    { angle: -3.2, out: 85 }, { angle: 26, out: 71 }, { angle: 22.4, out: 72.6 }, { angle: 9, out: 50 }, { angle: 2.4, out: 56.4 }, { angle: -10.5, out: 41 },
    { angle: -2, out: 35.4 }, { angle: 65, out: 41 }, { angle: 35, out: 41.4 }, { angle: -7.4, out: 71 }, { angle: -26, out: 84 }, { angle: -31, out: 57 },
  ] as Polar[],
};

/** Chuồn chuồn: từng cặp lượn trên thửa sen và mép hồ. */
export const DRAGONFLIES = {
  pair: 2, reach: 2.6,
  homes: [{ angle: -7.4, out: 83 }, { angle: 24.5, out: 68 }, { angle: 5.5, out: 53 }, { angle: -6, out: 38.5 }, { angle: -22, out: 70 }] as Polar[],
};

/** Bù nhìn thường đứng giữa lúa, có sẻ đậu như mọi bù nhìn thật. Để riêng khỏi SCARECROWS vì đá ven đường được đặt theo danh sách kia. */
export const LONE_DOLLS: (Polar & { turn: number })[] = [
  { angle: -36, out: 83.4, turn: 0.3 }, { angle: 6.5, out: 71.5, turn: -0.4 }, { angle: 70, out: 25.8, turn: -0.3 },
];

/** Gợn khi lội: cứ đi chừng này mét thì một vòng, đứng yên thì chừng ấy giây một vòng. Nhanh hơn splash m/s thì bắn nước. */
export const WAKES = { count: 48, stride: 0.95, rest: 1.3, life: 1.2, splash: 3.6, reach: 34 };
