/** Luật chiến đấu chung: né, khựng hình, dấu nguyên tố, phản ứng, khóa mục tiêu. Mét, giây, radian. */

export type Element = "sound" | "ember" | "mist";
/** Nguyên tố để lại dấu trên địch. Âm Thanh chưa có cặp phản ứng nào ở bước 2 nên chưa để lại dấu. */
export type Mark = "ember" | "mist";

export const ELEMENT_COLORS: Record<Element, string> = { sound: "#5fe0cf", ember: "#ff7a35", mist: "#a9dcff" };

export const COMBAT = {
  /** Bấm sớm chừng này giây vẫn được nhớ. */
  buffer: 0.25,
  /** Giữ nút đánh quá chừng này thì nối sang đòn nặng. */
  holdForHeavy: 0.3,
  /** Sau khi thu đòn, còn chừng này giây để bấm tiếp đòn kế trong combo. */
  comboMemory: 0.45,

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
  shake: { hurt: 0.5, reaction: 0.95, boss: 0.6 },

  swapWait: 0.5,
  /** Sau lần trúng đòn cuối chừng này giây mới đổi được đội hình. */
  teamCalm: 3,
  /** Người đứng ngoài được chia phần năng lượng này. */
  energyShare: 0.6,
  energyMax: 100,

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

export const MARK_TIME = 6;

export const REACTIONS = [
  {
    pair: ["ember", "mist"] as [Mark, Mark],
    name: "Nổ Hơi",
    radius: 4, damage: 260, push: 9.5, lift: 6.5, stun: 1.3,
    /** Con vừa phản ứng phải chờ chừng này giây mới mang dấu lại được. */
    rest: 1,
    energy: 18,
    /** Số vết nứt để lại trên giáp trùm. */
    crack: 1,
  },
];
export type ReactionSpec = (typeof REACTIONS)[number];
