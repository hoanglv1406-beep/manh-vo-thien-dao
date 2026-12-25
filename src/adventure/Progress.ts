/** Những việc đã làm được. Bước nhiệm vụ và phần thưởng rương đều suy ra từ đây, không giữ bản sao ở đâu khác. */
export const QUEST_FLAGS = ["metElder", "gateOpen", "bossDown", "shardTaken", "metDam", "damFixed", "thachJoined", "bullDown", "shard2Taken"] as const;
export type QuestFlag = (typeof QUEST_FLAGS)[number];

export class Progress {
  readonly chests = new Set<string>();
  readonly puzzles = new Set<string>();
  readonly flags = new Set<QuestFlag>();
  /** Khu đã đi, để bản đồ hiện, và trạm đã ghé, để dịch chuyển. */
  readonly areas = new Set<string>();
  readonly stations = new Set<string>();
}
