import { LOOK_OF_WORLD } from "./world";

/** Chỉ số hình ảnh: viền, mờ dần, cỏ, sỏi. Không ảnh hưởng luật chơi. */

export const OUTLINE = {
  /** Độ dày ở gần, điểm ảnh. Mỏng dần từ from tới to rồi biến mất. */
  pixels: 2.4, from: 4, to: 75,
  /** Xa hơn chừng này viền còn chưa tới 0,2 điểm ảnh: khối gộp khỏi gửi viền. */
  reach: 62,
  /** Trần độ dày, mét, để vật sát camera không bị viền đậm. */
  maxWorld: 0.02,
  /** Màu viền là màu của chính vật, sẫm lại chừng này. */
  shade: 0.26,
  /** Thanh mảnh hơn chừng này thì không viền, nếu không chỉ còn thấy viền. */
  minPart: 0.085,
};

export const FADE = {
  /** Mờ theo khoảng cách tới camera, mét. */
  nearEnd: 0.55, nearStart: 1.7,
  /** Lỗ nhìn xuyên quanh đường thẳng từ camera tới Lam: bán kính trong, bán kính ngoài. */
  holeInner: 0.55, holeOuter: 1.1,
  /** Vật cách Lam gần hơn phần này của đoạn đường thì không mờ, vì nó đứng cạnh Lam chứ không che Lam. */
  holeStop: 0.86,
  /** Viền tan sớm hơn vật chừng này mét, nếu không mặt trong sẫm của nó lốm đốm qua lưới. */
  lineEarly: 0.9,
  /** Tán cây và đèn mờ cả vật, còn lại chừng này. */
  least: 0.16, rate: 7,
};

export const GRASS = {
  /** Số khóm. Chỉ khóm gần camera được vẽ đủ, xem density trong Grass.ts. */
  village: 34000, kite: 5200, cliff: 1700, edge: 3200,
  /** Các đảo nhỏ: số khóm nhân với bình phương bán kính. */
  perMeter: 20,
  height: 0.23, spread: 0.2, blades: 7, cell: 13,
  /** Thưa dần từ thinFrom tới thinTo còn thinShare, tắt hẳn ở end. Mặt đất cùng màu nên không thấy ranh giới. */
  thinFrom: 8, thinTo: 19.6, thinShare: 0.22, fadeFrom: 27, end: 46,
};

/** Các mức bóng đổ trong Cài đặt: cỡ tranh bóng, điểm ảnh. */
export const SHADOW_SIZES = { low: 768, medium: 1024, high: LOOK_OF_WORLD.shadowMap };

/** reach: xa camera hơn chừng này mét thì không vẽ. Ở đó chúng đã nhỏ hơn một, hai điểm ảnh. */
export const PEBBLES = { count: 600, small: 0.025, large: 0.1, reach: 28 };
export const FLOWERS = { reach: 44 };

/** Mép đường: khoảng cách được ghi vào tranh nền trong tầm ±range mét. */
export const PATH_EDGE = { range: 2.5, soil: 0.09, lip: 0.06 };

/** Tâm vùng bóng nằm trước mặt Lam chừng này mét. Bán kính vùng: shadowRadius trong world.ts. */
export const SHADOW_AHEAD = 13;
