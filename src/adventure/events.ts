import type * as THREE from "three";
import type { ChestSpec } from "../data/adventure";
import type { HeroId } from "../data/characters";
import type { NpcId } from "../data/quest";
import type { TEXT } from "../data/strings";
import type { LakeId } from "../data/terraces";

/** Việc ai cũng có: vùng nào cũng phát ra được. */
type SharedEvent =
  | { type: "chest"; zone: string; spec: ChestSpec; at: THREE.Vector3 }
  | { type: "solved"; zone: string; puzzle: string }
  /** Vừa hạ trùm của vùng, và vừa nhận mảnh lõi. */
  | { type: "bossDown"; zone: string }
  | { type: "shard"; zone: string; at: THREE.Vector3 }
  /** Có người lên tiếng trước, không chờ hỏi. Adventure mở hội thoại, không chuyển tiếp việc này. */
  | { type: "speaks"; npc: NpcId; lines: readonly string[] };

export type VillageEvent = SharedEvent
  | { type: "turn"; index: number; right: boolean }
  | { type: "lamp"; index: number; right: boolean }
  | { type: "bridge" }
  | { type: "gateShut"; missing: number }
  | { type: "gate" }
  /** Cầu dây sang Ruộng Bậc Thang bắt đầu trải ra. */
  | { type: "ropeBridge" };

export type FieldEvent = SharedEvent
  /** Vừa quay một cửa nước. */
  | { type: "water"; lake: LakeId; high: boolean }
  /** Bè vừa cập bệ đá. */
  | { type: "raft" }
  /** Muốn lấy gỗ mà chưa có bè đỡ. */
  | { type: "needsRaft" }
  | { type: "damShut"; left: number }
  /** Đập vừa kè xong. */
  | { type: "damFixed"; joined: boolean }
  /** Vừa gọi một đàn vịt về. */
  | { type: "flock"; index: number; left: number };

/** Việc vừa xảy ra, để hình ảnh, HUD và phần lưu game đọc mỗi khung hình. */
export type AdventureEvent = Exclude<VillageEvent | FieldEvent, { type: "speaks" }>
  /** Tới gần câu đố mà đội thiếu người giải được. */
  | { type: "needs"; hero: HeroId }
  /** Vừa nói chuyện xong lần đầu với người giao việc. */
  | { type: "met" }
  | { type: "level"; level: number }
  /** Vừa dọn sạch một trại. */
  | { type: "cleared" }
  /** Lần đầu bước vào một khu có tên, và lần đầu ghé một trạm. */
  | { type: "area"; name: string }
  | { type: "stationFound" };

/** Loại việc bấm được: có lời nhắc sẵn trong TEXT.prompts, hoặc là nói chuyện với một người. */
export type PromptKind = keyof typeof TEXT.prompts | NpcId;
/** Mời người chơi bấm phím Tương tác ở chỗ at, trong tầm reach. Nhiều lời mời thì lấy chỗ gần nhất. label: lời nhắc riêng, thay cho lời chung. */
export type Offer = (kind: PromptKind, at: THREE.Vector3, reach: number, use: () => void, label?: string) => void;
