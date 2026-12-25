import type { ChestSpec } from "./adventure";
import type { CampSpec } from "./enemies";
import type { NpcId } from "./quest";
import { TIERS, WATCHTOWER, WATCHTOWERS, type FieldPuzzle } from "./terraces";
import { outward, spot, terraceGround } from "../world/terraces/shape";

/** Nhiệm vụ, người, rương, đàn vịt và trại địch ở Ruộng Bậc Thang. Chỗ đặt ghi bằng angle, out như trong terraces.ts. Id đã phát hành thì không đổi. */

type Polar = { angle: number; out: number };
const chest = (id: string, kind: ChestSpec["kind"], { angle, out }: Polar, more: Partial<ChestSpec> = {}): ChestSpec => ({ id, kind, ...spot(angle, out), turn: outward(angle), ...more });
/** Trên sàn chòi canh, lưng dựa lan can đối diện cầu thang. */
const upTower = (index: number) => {
  const { angle, out } = WATCHTOWERS[index], { x, z } = spot(angle, out), turn = outward(angle) + Math.PI / 2;
  return { x: x - Math.sin(turn) * 0.72, z: z - Math.cos(turn) * 0.72, y: terraceGround(x, z) + WATCHTOWER.floor + 0.02, turn };
};

/** after: rương chỉ hiện ra khi câu đố này đã giải. */
export interface FieldChest extends ChestSpec { after?: FieldPuzzle }
export const FIELD_CHESTS: readonly FieldChest[] = [
  chest("choi-dau-cau", "common", WATCHTOWERS[0], upTower(0)),
  chest("sau-xom", "common", { angle: 31.6, out: 83.6 }),
  chest("choi-ho-be", "common", WATCHTOWERS[1], upTower(1)),
  chest("bo-tay", "common", { angle: -63, out: 47.4 }),
  chest("bo-dong", "common", { angle: 86, out: 34.6 }),
  // Mỏm đá giữa Hồ Guồng chỉ lên được khi nước cao; đáy hồ chỉ tới được khi nước cạn.
  chest("mom-da", "hidden", { angle: -60, out: 37.1 }, { y: 4 * TIERS.rise + 0.12 + 0.4 + 0.07 }),
  chest("day-ho-guong", "hidden", { angle: -50, out: 37.4 }),
  { ...chest("guong-keo", "puzzle", { angle: 45, out: 43.2 }), after: "ba-guong" },
];

/** Trại địch, đều trên bờ không bao giờ ngập. */
const camp = (name: string, level: number, center: Polar, leash: number, foes: [CampSpec["foes"][number]["kind"], number, number][]): CampSpec =>
  ({ name, level, ...spot(center.angle, center.out), leash, foes: foes.map(([kind, angle, out]) => ({ kind, ...spot(angle, out) })) });
export const FIELD_CAMPS: CampSpec[] = [
  camp("bờ Hồ Bè", 5, { angle: 48, out: 67 }, 12, [["crab", 48, 64.8], ["crab", 51.5, 69.5], ["strawman", 42.4, 65.4]]),
  camp("bờ Hồ Cạn", 6, { angle: -52, out: 67.5 }, 12, [["strawman", -49, 71.5], ["strawman", -56.6, 67], ["crab", -51.4, 66.4]]),
  camp("bờ tây", 7, { angle: -66, out: 52.5 }, 12, [["crab", -64, 55], ["crab", -67.5, 51.6], ["strawman", -61.4, 50.4]]),
  camp("bờ đông", 8, { angle: 87, out: 38.6 }, 11, [["strawman", 82.4, 40.6], ["strawman", 90, 41], ["crab", 88, 37]]),
  camp("sau đầm", 9, { angle: 107, out: 26 }, 11, [["crab", 108.4, 26], ["strawman", 102.6, 27.4]]),
];

/** Bù nhìn thật: có sẻ đậu trên tay, đầu không bao giờ xoay. */
export const SCARECROWS: (Polar & { turn?: number })[] = [
  { angle: -24, out: 81.4 }, { angle: 3.4, out: 82.4 }, { angle: -5.4, out: 69 }, { angle: 33, out: 69.6 }, { angle: -46.4, out: 65.2 },
  { angle: -30, out: 52.6 }, { angle: 9, out: 38 }, { angle: 45, out: 26.2 }, { angle: -40, out: 26.4 }, { angle: 78, out: 44 },
];

// --- Người ---

export const FIELD_NPCS: { id: NpcId; name: string; angle: number; out: number; /** Quay mặt lệch khỏi hướng nhìn ra ngoài. */ aside: number }[] = [
  { id: "damkeeper", name: "Bà Mẫn", angle: -8.6, out: 26.2, aside: 0.5 },
  { id: "potter", name: "Thạch", angle: 6.6, out: 24.9, aside: -0.5 },
  { id: "duckgirl", name: "Bé Nếp", angle: -11.2, out: 83.6, aside: -0.5 },
];

/** Đập vỡ: đống đất đá chặn bậc cuối. repair: đứng ở chân bậc để sửa. */
export const DAM = { width: 3.5, height: 3.3, long: 4.3, reach: 2.4, time: 2.4 };

/** Ba đàn vịt lạc, và thửa ruộng để trống cạnh Bé Nếp là chỗ chúng bơi về. */
export const FLOCKS: { id: string; angle: number; out: number; hint: string }[] = [
  { id: "lua-non", angle: -36.4, out: 80.6, hint: "Một đàn trốn trong ruộng lúa non phía tây, ngay tầng này thôi." },
  { id: "chan-guong", angle: 66, out: 36.6, hint: "Một đàn mê tiếng nước, chắc quanh quẩn cuối bãi ba guồng." },
  { id: "lua-chin", angle: -72, out: 26, hint: "Một đàn đi ăn lúa chín. Ruộng lúa chín cao nhất nằm sau chân đập, về phía tây." },
];
export const FLOCK = { ducks: 5, reach: 4.2, /** Chạy về trong chừng này giây. */ time: 2.6, home: { angle: -5.6, out: 81.6 } };

// --- Bước và lời thoại ---

export type FieldStep = "cross" | "dam" | "water" | "repair" | "bull" | "shard2" | "rest";
export const FIELD_STEP_TEXT: Record<FieldStep, string> = {
  cross: "Qua cầu dây phía nam làng, sang Ruộng Bậc Thang",
  dam: "Lên con đập vỡ gần đỉnh ruộng, gặp Bà Mẫn",
  water: "Tìm đá kè, gỗ lim và đất sét để sửa đập",
  repair: "Mang đủ ba thứ về sửa đập",
  bull: "Vào Đầm Trâu Ngủ, thanh tẩy Trâu Bùn Ngàn Năm",
  shard2: "Nhận Mảnh Lõi Gió thứ hai",
  rest: "Còn 3 mảnh Lõi Gió nữa. Ruộng Bậc Thang đã yên.",
};

/** Bà Mẫn nói theo bước. dam là lần gặp đầu. */
export const DAM_LINES: Record<Exclude<FieldStep, "cross">, string[]> = {
  dam: [
    "Từ ngày mảnh lõi rơi xuống đầm, con trâu già ngủ dưới đó hóa dữ. Nó húc vỡ cả đập của bà.",
    "Muốn lên đầm thì phải kè lại đập đã. Cần ba thứ: đá kè, gỗ lim và đất sét.",
    "Đá nằm trong hang dưới đáy Hồ Cạn. Gỗ để trên bệ giữa Hồ Bè. Đất sét thì nhờ ba guồng nước kéo lên.",
    "Mỗi hồ có một tay quay. Quay một cái là nước dâng, quay cái nữa là nước hạ.",
  ],
  water: ["Còn thiếu đồ đấy con. Bí chỗ nào thì để ý mực nước, cao thấp gì cũng có lối."],
  repair: ["Đủ cả rồi! Con ra chân bậc đá, mình kè lại đập."],
  bull: ["Con trâu ấy hiền lắm, chỉ tại bùn đen bám vào nó. Rửa sạch bùn là nó nhớ ra.", "Nó húc thì cứ đứng trước cột đá, rồi né. Sân ngập thì quay hai cửa nước cạnh đầm."],
  shard2: ["Trâu tỉnh rồi! Mảnh lõi còn trong đầm, con lên nhận đi."],
  rest: ["Nước lại chảy đều từ đầm xuống tận chân ruộng. Vụ này được mùa rồi con ạ.", "Bà già rồi, giữ đập thôi. Mấy mảnh còn lại trông cả vào các con."],
};
/** Bà Mẫn mách câu đố còn dở, sau câu mở đầu. */
export const FIELD_HINTS: Record<FieldPuzzle, string> = {
  "bac-nuoc": "Hồ Cạn ở phía tây, tầng hai. Nước còn cao thì cửa hang ngập kín, chẳng ai thấy.",
  "be-tre": "Gỗ lim nặng, phải có bè đỡ. Hồ Bè mà cạn thì bè nằm im trên bùn.",
  "ba-guong": "Mỗi guồng có một tấm bia: dấu của hồ nào, và hồ đó phải đầy hay cạn. Đúng cả ba thì guồng mới cùng quay.",
};
/** Thạch, lúc chưa vào đội. */
export const POTTER_LINES: Record<"dam" | "water" | "repair", string[]> = {
  dam: ["Chào! Tôi là Thạch, thợ gốm. Nghe đập vỡ nên tôi vác búa lên đây xem sao.", "Kè đập thì tôi làm được, chỉ thiếu đồ. Bà Mẫn biết chỗ, bạn hỏi bà nhé."],
  water: ["Tôi dọn đất đá ở đây trước. Bạn kiếm được gì thì mang về, tôi nện vào chỗ ấy.", "Đất sét ở ruộng này dẻo lắm. Nung lên thì cứng chẳng kém đá."],
  repair: ["Đá tốt, gỗ tốt, đất cũng tốt. Ra chân bậc đi, mình làm luôn!"],
};
/** Thạch nói ngay sau khi sửa xong đập, lúc vào đội. */
export const JOIN_LINES = ["Xong! Đập này đứng được thêm trăm năm nữa.", "Con trâu trên kia khỏe lắm, một mình bạn đỡ không nổi đâu. Cho tôi đi cùng nhé!"];
export const DUCK_LINES = {
  ask: ["Anh chị ơi! Trâu gầm một tiếng là ba đàn vịt của em chạy mất tiêu.", "Thấy đàn nào thì gọi một tiếng giùm em, tụi nó tự biết đường về."],
  more: (left: number) => `Còn ${left === 1 ? "một" : "hai"} đàn nữa thôi!`,
  done: ["Đủ cả ba đàn rồi! Tối nay em đếm vịt cho dễ ngủ.", "Em cảm ơn nhiều lắm. Anh chị mà đói thì cứ ghé, nhà em lúc nào cũng có trứng."],
};
