import type { FightId } from "../../enemies/fights";
import type { ChestKind, ChestSpec } from "../adventure";
import type { HeroId } from "../characters";
import type { CampSpec } from "../enemies";
import type { Loot } from "../growth";
import type { NpcId, QuestFlag } from "../quest";

/** Khung khai báo nội dung một vùng: rương, câu đố, người, địch, nhiệm vụ, trùm, phần thưởng. Luật chung đọc các bảng này, không hỏi tên vùng. */

/** Một chỗ trên mặt bằng. Không ghi y thì lấy độ cao mặt đất. */
export interface Spot { x: number; z: number; y?: number }

export interface PuzzleSpec {
  /** Ghi vào bản lưu, nên đã phát hành thì không đổi. */
  id: string;
  /** Chỗ dấu chỉ hướng trỏ tới. */
  at: Spot;
  /** Dòng báo lúc vừa giải xong. */
  solved: string;
  /** Lời của người gợi ý khi câu đố này còn dở. */
  hint: readonly string[];
  /** Câu đố cần đúng một người: tới gần (x, z) mà đội thiếu người đó thì nhắc. */
  needs?: { hero: HeroId; x: number; z: number };
  /** Câu đố có lối tạm: lúc lối đang hiện thì dấu chỉ trỏ sang đầu bên kia. */
  across?: Spot;
}

/** Cách một người nói chuyện. */
export type Speech =
  /** Theo bước nhiệm vụ. Bước không ghi thì dùng lời của bước gần nhất phía trước. hints: ở bước tìm câu đố thì nói thêm gợi ý của câu đố còn dở. */
  | { by: "step"; lines: Partial<Record<string, readonly string[]>>; hints?: true }
  /** Gợi ý câu đố còn dở, rồi tới những rương khó thấy, rồi hết chuyện. */
  | { by: "hint"; chests: Record<string, readonly string[]>; nothingLeft: readonly string[]; allFound: readonly string[] }
  /** Nhờ tìm những món trong finds. */
  | { by: "finds"; ask: readonly string[]; more(left: number): string; done: readonly string[] };

export interface PersonSpec {
  id: NpcId; name: string; x: number; z: number; turn: number;
  says: Speech;
  /** Nói chuyện xong lần đầu thì ghi cờ này. */
  meets?: QuestFlag;
  /** Có cờ này rồi thì người ấy đi khỏi chỗ, sau khi nói xong câu đang dở. */
  leaves?: QuestFlag;
}

/** Điều kiện xong một bước: có cờ, giải hết câu đố của vùng, hoặc đã bước chân vào vùng. */
export type Need = QuestFlag | "puzzles" | "visited";
export interface StepSpec {
  id: string;
  /** Mục tiêu hiện trên màn hình. */
  text: string;
  /** Bước cuối của vùng thì không ghi. */
  done?: Need;
  /** Chưa xong bước này thì chưa tính bước nào phía sau, dù lỡ làm trước. */
  first?: true;
  /** Dấu chỉ trỏ tới đâu: một chỗ, câu đố gần nhất chưa giải, hoặc tùy chỗ đang đứng. Không ghi là không còn gì phải tìm. */
  target?: Spot | "puzzles" | ((from: Spot) => Spot);
  /** Dòng đếm câu đố dưới mục tiêu. */
  count?(have: number, all: number): string;
}

export interface BossPlan {
  fight: FightId;
  /** Cờ ghi lúc hạ trùm, và lúc nhận mảnh lõi. */
  down: QuestFlag; taken: QuestFlag;
  shard: Spot;
  /** Dòng báo lúc nhận mảnh. */
  got: string;
}

export interface ZoneContent {
  /** Trùng với ZONES và RegionSpec. */
  id: string;
  /** Độ cao mặt đất riêng của vùng. Không ghi thì dùng mặt đất chung. */
  ground?(x: number, z: number): number;
  chests: readonly ChestSpec[];
  puzzles: readonly PuzzleSpec[];
  people: readonly PersonSpec[];
  camps: readonly CampSpec[];
  /** Món phải tìm của nhiệm vụ phụ. hint: gợi ý món còn thiếu. Bản lưu ghi vào mục flocks. */
  finds?: readonly { id: string; hint: string }[];
  /** Nhiệm vụ chính, theo thứ tự. Bước đang làm suy ra từ Progress. */
  steps: readonly StepSpec[];
  boss?: BossPlan;
  loot: { chests: Record<ChestKind, Loot>; puzzle: Loot; find?: Loot; /** Thưởng khi có cờ. */ flags: Partial<Record<QuestFlag, Loot>> };
}
