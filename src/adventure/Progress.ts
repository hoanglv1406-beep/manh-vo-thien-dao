import type { QuestFlag } from "../data/quest";
import { LAKES, type LakeId } from "../data/terraces";

/** Mức từng hồ, true là cao. */
export type WaterState = Record<LakeId, boolean>;
export const startingWater = (): WaterState => Object.fromEntries(LAKES.map(({ id, high }) => [id, high])) as WaterState;

/** Những việc đã làm được. Bước nhiệm vụ và phần thưởng rương đều suy ra từ đây, không giữ bản sao ở đâu khác. */
export class Progress {
  readonly chests = new Set<string>();
  readonly puzzles = new Set<string>();
  readonly flags = new Set<QuestFlag>();
  /** Khu đã đi, để bản đồ hiện, và trạm đã ghé, để dịch chuyển. */
  readonly areas = new Set<string>();
  readonly stations = new Set<string>();
  /** Món đã tìm thấy của nhiệm vụ phụ (đàn vịt). */
  readonly flocks = new Set<string>();
  /** Mức nước đã chọn ở từng cửa, và chỗ của bè trên tuyến (0..1). */
  readonly water = startingWater();
  raft = 0;
}
