import type { PuzzleId } from "./adventure";
import type { IslandSpec } from "./world";

/** Cờ nhiệm vụ của mọi vùng, ghi vào bản lưu theo tên nên đã phát hành thì không đổi. Vùng mới thêm vào cuối. */
export const QUEST_FLAGS = ["metElder", "gateOpen", "bossDown", "shardTaken", "metDam", "damFixed", "thachJoined", "bullDown", "shard2Taken"] as const;
export type QuestFlag = (typeof QUEST_FLAGS)[number];

/** Nhiệm vụ của Làng Diều: đảo đền, cổng, dân làng, từng bước và lời thoại. Mét, giây, radian. */

/** Cao hơn mọi chỗ lượn tới được từ làng, nên chỉ có một đường vào: cầu đá sau cổng. */
export const TEMPLE_ISLE: IslandSpec = { x: 0, z: -68, y: 15, radius: 21, depth: 20, seed: 8.8, bumps: 0, rings: 12, sides: 56 };
export const TEMPLE = {
  /** Sân tròn lát đá, mặt sân cao hơn đất một chút. */
  court: { x: 0, z: -70, radius: 12, lift: 0.06 },
  wall: { radius: 13.4, height: 0.85, thick: 0.55, /** Nửa góc để trống ở lối vào phía nam. */ gap: 0.24 },
  station: { x: -1.9, z: -52.6, facing: Math.PI },
  poles: [{ x: -3.4, z: -52.4 }, { x: 3.4, z: -54.4 }],
};

export const GATE = {
  /** Trên đỉnh vách, ở đầu cầu đá. */
  x: 0, z: -29.2, y: 11.95, reach: 2.6,
  width: 2.7, height: 2.7,
  bridge: { fromZ: -30.6, toZ: -49.2, width: 3.4, thick: 0.5, /** Cầu trồi lên từ dưới sâu chừng này mét. */ rise: 9, time: 2.6 },
};
/** Thứ tự ba ô ấn trên xà cổng. */
export const SEALS: { puzzle: PuzzleId; symbol: "wind" | "fire" | "mist"; color: string }[] = [
  { puzzle: "chong-chong", symbol: "wind", color: "#5fe0cf" },
  { puzzle: "thap-den", symbol: "fire", color: "#ff7a35" },
  { puzzle: "cau-suong", symbol: "mist", color: "#a9dcff" },
];

/** Ba người sau ở Ruộng Bậc Thang, xem fieldQuest.ts. */
export type NpcId = "elder" | "lampwright" | "damkeeper" | "potter" | "duckgirl";
export const NPCS: { id: NpcId; name: string; x: number; z: number; turn: number }[] = [
  { id: "elder", name: "Cụ Đạc", x: -2, z: 7, turn: 0.25 },
  { id: "lampwright", name: "Dì Thoa", x: -4, z: 2, turn: 0.9 },
];
export const TALK = { reach: 2.4, /** Đi xa hơn chừng này thì hội thoại tự đóng. */ leave: 4 };

export type StepId = "meet" | "puzzles" | "gate" | "boss" | "shard" | "done";
export const STEP_TEXT: Record<StepId, string> = {
  meet: "Gặp Cụ Đạc ở sân làng",
  puzzles: "Giải ba câu đố để lấy ấn",
  gate: "Mở cổng đền ở đầu bắc đỉnh vách",
  boss: "Đánh bại Hộ Vệ Chuông Vỡ",
  shard: "Nhận Mảnh Lõi Gió",
  done: "Còn 4 mảnh Lõi Gió nữa. Làng Diều đã yên.",
};

/** Cụ Đạc nói theo bước đang làm. meet là lần gặp đầu. */
export const ELDER_LINES: Record<StepId, string[]> = {
  meet: [
    "Lam đấy à! Từ hôm Lõi Gió vỡ, đảo mình mỗi ngày lại thấp xuống một chút.",
    "Một mảnh lõi rơi vào đền Chuông Vỡ, trên hòn đảo phía bắc. Pho tượng gác đền đã nuốt lấy nó rồi hóa dữ.",
    "Cổng đền khóa bằng ba ấn: ấn gió ở bãi đông nam, ấn lửa ở bãi đông, ấn sương ở mép tây.",
    "Đủ ba ấn thì lên đỉnh vách mà mở cổng. Rủ cả Nhiên và Mộc đi cùng, con nhé.",
  ],
  puzzles: ["Ba ấn vẫn chưa sáng đủ. Cứ theo dấu vàng mà tìm.", "Bí quá thì hỏi Dì Thoa. Dì ấy dựng mấy chỗ đó cùng ta hồi trẻ."],
  gate: ["Đủ ba ấn rồi! Cổng đền ở đầu bắc đỉnh vách, con lên mà mở."],
  boss: ["Tượng ấy bọc giáp gốm dày lắm. Gốm đang nóng mà gặp sương thì phải nứt.", "Nghe chuông ngân thì nhảy lên, đừng đứng yên."],
  shard: ["Chuông im rồi! Mảnh lõi còn trong sân đền, con lên nhận đi."],
  done: ["Gió về rồi, con nghe không? Diều cả làng lại căng dây.", "Còn bốn mảnh nữa ở những đảo xa. Cầu dây phía nam vừa thả xuống, sang bên ruộng mà hỏi Bà Mẫn."],
};

/** Dì Thoa gợi ý câu đố đang dở, theo thứ tự này, rồi tới rương ẩn. */
export const HINT_LINES: Record<PuzzleId, string[]> = {
  "chong-chong": ["Ba cái chong chóng ở bãi đông nam cứ quay mặt lung tung.", "Nhìn diều với dải lụa xem gió thổi đi đâu, rồi xoay cho mặt chong chóng đón gió."],
  "thap-den": ["Bốn cây đèn đá ở bãi đông chỉ bắt lửa của Nhiên thôi.", "Bia đá khắc thứ tự từ trên xuống. Thắp sai thì tắt hết, cứ làm lại từ đầu."],
  "cau-suong": ["Mép tây có cái chậu đá xin sương. Bảo Mộc phủ sương lên đó.", "Sương đọng thành cầu, mà mau tan lắm. Thấy cầu là phải chạy ngay."],
};
export const CHEST_LINES: Record<string, string[]> = {
  "khe-vach": ["Hồi bé dì hay giấu đồ ở khe sau vách đá, chỗ chẳng ai buồn đi vòng ra."],
  "dao-nho": ["Đứng trên đỉnh vách nhìn về tây bắc có hòn đảo con. Lượn khéo thì tới."],
};
export const NOTHING_LEFT = ["Dì hết chuyện để mách rồi. Đèn nhà dì lúc nào cũng thắp, mệt thì về."];
export const ALL_CHESTS = ["Con mở được hết rương rồi cơ à? Giỏi hơn dì hồi trẻ."];
