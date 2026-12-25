import type { Progress } from "../adventure/Progress";
import { LAKE, LAKES, WATER_SPEED, WHEEL_GOAL } from "../data/terraces";
import type { WaterSource } from "../player/PlayerController";
import { lakeAt, tierY } from "../world/terraces/shape";

const levelOf = (high: boolean) => (high ? LAKE.high : LAKE.low);

/** Mực nước ba hồ. Mức đã chọn nằm trong Progress; ở đây là mặt nước đang ở đâu, dâng hạ từ từ. Không đụng hình ảnh. */
export class Water implements WaterSource {
  /** Mặt nước hiện tại so với mặt bùn của tầng. */
  readonly levels: number[];

  constructor(private readonly progress: Progress) { this.levels = LAKES.map(({ id }) => levelOf(progress.water[id])); }

  high(i: number) { return this.progress.water[LAKES[i].id]; }
  /** Nước của hồ đã đứng yên ở mức đã chọn. */
  still(i: number) { return this.levels[i] === levelOf(this.high(i)); }
  toggle(i: number) { this.progress.water[LAKES[i].id] = !this.high(i); }
  /** Mở bản lưu: nước vào thẳng mức đã chọn. */
  settle() { LAKES.forEach((_, i) => { this.levels[i] = levelOf(this.high(i)); }); }

  step(dt: number) {
    for (let i = 0; i < LAKES.length; i += 1) {
      const goal = levelOf(this.high(i)), away = goal - this.levels[i], most = WATER_SPEED * dt;
      this.levels[i] = Math.abs(away) <= most ? goal : this.levels[i] + Math.sign(away) * most;
    }
  }

  surface(x: number, z: number): number | null {
    const i = lakeAt(x, z);
    return i < 0 ? null : tierY(LAKES[i].tier) + this.levels[i];
  }

  // --- Cho phần hình ---
  level(i: number) { return this.levels[i]; }
  /** Guồng thứ i của câu đố đã đủ nước chưa. */
  fits(i: number) { return this.high(i) === WHEEL_GOAL[i] && this.still(i); }
  /** Tốc độ quay của guồng: ba guồng đầu chờ đúng mực nước, các guồng khác quay luôn. */
  turning(i: number) { return i >= WHEEL_GOAL.length || this.progress.puzzles.has("ba-guong") || this.fits(i) ? 1 : 0; }
}
