/** Luật chiến đấu chung: né, khựng hình, dấu nguyên tố, phản ứng, khóa mục tiêu. Mét, giây, radian. */

export type Element = "sound" | "clay" | "light" | "ember" | "ink" | "mist";
/** Dấu để lại trên địch: nguyên tố nào cũng để lại dấu. */
export type Mark = Element;

export const ELEMENT_COLORS: Record<Element, string> = { sound: "#5fe0cf", clay: "#e0a067", light: "#ffe27a", ember: "#ff7a35", ink: "#a48bff", mist: "#a9dcff" };

export const COMBAT = {
  /** Bấm sớm chừng này giây vẫn được nhớ. */
  buffer: 0.25,
  /** Giữ nút đánh quá chừng này thì nối sang đòn nặng. */
  holdForHeavy: 0.3,
  /** Người có thế thủ hay thế ngắm: giữ chừng này là vào thế, kể cả khi cú đầu chưa kịp vung. */
  holdForStance: 0.17,
  /** Sau khi thu đòn, còn chừng này giây để bấm tiếp đòn kế trong combo. */
  comboMemory: 0.45,

  /** Thủ thế và ngắm: hướng đỡ (nửa góc), và phần thể lực tốn thêm mỗi giây khi đang thủ. */
  guard: { angle: 1.3, drain: 5, pace: 1.7, assist: 7, rest: 0.25 },
  aim: { pace: 2.3, reach: 60, height: 1.25 },

  dodge: {
    time: 0.45, safeFrom: 0.05, safeTo: 0.3,
    /** Từ lúc này được đánh tiếp hoặc né tiếp. */
    chain: 0.34,
    speed: 10.5, stamina: 18,
  },

  /** Bị trúng đòn: chững lại và lùi. */
  hurt: { time: 0.28, push: 3.2, safeAfter: 0.55 },

  /** Vùng trúng tính theo chênh lệch độ cao tối đa. */
  reachUp: 1.9,
  /** Phía trước không còn đất trong chừng này mét thì đà lao dừng lại. */
  edge: { ahead: 0.75, down: 1.6 },

  /** Khựng hình: không bao giờ dài hơn max, và nghỉ gap giây mới khựng tiếp. */
  freeze: { max: 0.12, gap: 0.09, hurt: 0.06, reaction: 0.12 },
  /** Phản ứng kéo: mỗi mét còn cách tâm (trừ near mét) thêm chừng này m/s. Lực bám của địch hãm lại vừa tới nơi. */
  pull: { near: 1.1, speed: 7.6 },
  shake: { hurt: 0.5, reaction: 0.95, boss: 0.6 },

  swapWait: 0.5,
  /** Sau lần trúng đòn cuối chừng này giây mới đổi được đội hình. */
  teamCalm: 3,
  /** Người đứng ngoài được chia phần năng lượng này. */
  energyShare: 0.6,
  energyMax: 100,

  /** Bình máu: mang nhiều nhất most bình, uống mất drink giây thì hồi share phần máu cả đội. Bị cắt ngang thì bình còn nguyên. */
  flask: { most: 1, share: 0.25, drink: 0.8 },
  /** Số vết nứt mỗi đòn nặng để lại trên giáp trùm. Một lần vung chỉ tính một lần; cung phải kéo căng. */
  heavyCrack: 0.25,

  /** Trạm đèn lồng: đứng trong bán kính này thì hồi máu cả đội, phần máu mỗi giây. */
  station: { radius: 3, heal: 0.35 },
  /** Gục cả đội: màn hình tối dần rồi hồi sinh. */
  wipe: { wait: 1.1, dark: 0.7 },

  /** Không khóa thì đòn đánh tự xoay về địch trong tầm và góc này. */
  assist: { reach: 4.6, angle: 1.25 },
  lock: {
    reach: 18, lose: 23, next: 13,
    /** Vẩy ngang quá chừng này radian thì đổi mục tiêu. */
    flick: 0.22,
  },
} as const;

/** Tường gốm: cao, dày, và phần cắm dưới đất. Mét. */
export const WALL = { height: 2.2, thick: 0.55, sink: 0.9 } as const;
/** Nhiều nhất bao nhiêu mũi tên đang bay. */
export const ARROWS_MOST = 16;

/** Dấu tan sau chừng này giây. Mỗi địch giữ được nhiều nhất chừng này dấu không phản ứng với nhau. */
export const MARK_TIME = 6;
export const MARKS_MOST = 2;

export type ReactionId = "steam" | "shatter" | "eclipse" | "rainbow" | "wildfire" | "resonance";
/** Một phản ứng. Trường nào không ghi thì không có tác dụng đó; Combat đọc từng trường, không hỏi tên. */
export interface ReactionSpec {
  id: ReactionId;
  pair: readonly [Mark, Mark];
  name: string;
  /** Màu số sát thương. */
  element: Element;
  radius: number; damage: number;
  push: number; lift: number; stun: number;
  /** Con vừa phản ứng phải chờ chừng này giây mới mang dấu lại được. */
  rest: number;
  energy: number;
  /** Số vết nứt để lại trên giáp trùm, tính theo phần tư vết. Đủ một vết trở lên thì mới là phản ứng phá giáp nhanh. */
  crack: number;
  /** Địch nhận thêm chừng này phần sát thương, trong bao lâu. */
  weaken?: { more: number; time: number };
  /** Trùm không ra đòn mới trong chừng này giây. */
  daze?: number;
  /** Hồi máu cả đội theo phần máu tối đa, cách nhau ít nhất every giây. */
  heal?: { share: number; every: number };
  /** Cháy lan: sang con chưa cháy đứng gần hơn spread mét, tối đa hops lượt kể từ con đầu. */
  burn?: { damage: number; time: number; spread: number; hops: number };
  /** Kéo mọi con trong bán kính về tâm thay vì đẩy ra. */
  pull?: boolean;
}

/** Một dấu mới khớp với hai dấu cũ cùng lúc thì lấy phản ứng đứng trước trong bảng. */
export const REACTIONS: readonly ReactionSpec[] = [
  { id: "steam", pair: ["ember", "mist"], name: "Nổ Hơi", element: "mist", radius: 4, damage: 260, push: 9.5, lift: 6.5, stun: 1.3, rest: 1, energy: 18, crack: 1 },
  { id: "shatter", pair: ["sound", "clay"], name: "Rạn Vỡ", element: "clay", radius: 3, damage: 150, push: 2, lift: 0, stun: 0, rest: 1, energy: 16, crack: 1, weaken: { more: 0.25, time: 8 } },
  { id: "eclipse", pair: ["light", "ink"], name: "Nhật Thực", element: "ink", radius: 4, damage: 150, push: 0, lift: 0, stun: 2, rest: 2.5, energy: 16, crack: 0.25, daze: 2 },
  { id: "rainbow", pair: ["mist", "light"], name: "Cầu Vồng", element: "light", radius: 3, damage: 110, push: 1.5, lift: 0, stun: 0, rest: 1.5, energy: 14, crack: 0.25, heal: { share: 0.1, every: 6 } },
  { id: "wildfire", pair: ["ink", "ember"], name: "Cháy Loang", element: "ember", radius: 1.5, damage: 90, push: 0, lift: 0, stun: 0, rest: 1.5, energy: 14, crack: 0.25, burn: { damage: 60, time: 5, spread: 3, hops: 2 } },
  { id: "resonance", pair: ["sound", "mist"], name: "Cộng Hưởng", element: "sound", radius: 8, damage: 90, push: 0, lift: 0, stun: 0, rest: 2, energy: 12, crack: 0.25, pull: true },
];
