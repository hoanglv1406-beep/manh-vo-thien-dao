import * as THREE from "three";
import { inShape } from "../combat/Hits";
import { BOSS, DUEL, SLAM, SWEEP, type BossMoveName } from "../data/boss";
import { Giant, type GiantNews, type GiantState, type GiantView } from "./Giant";

export type BossState = GiantState | "gone";
export type BossNews = GiantNews | "strike";

/** Pho tượng Hộ Vệ Chuông Vỡ: hai đòn tay và sóng chuông. */
export class Boss extends Giant<BossMoveName, "gone", "strike"> {
  /** Đập tay: tâm vòng trúng cách chân tượng chừng này mét. */
  ahead = SLAM.nearest;

  constructor(random: () => number) { super(BOSS, DUEL, random); }

  override get alive() { return this.state !== "dying" && this.state !== "gone"; }
  finish() { this.reset(); this.hp = 0; this.enter("gone"); }

  /** Đòn tay đang ra có trúng chỗ này không. */
  reaches(spot: THREE.Vector3, radius: number) {
    return this.move === "slam" ? inShape({ kind: "circle", reach: SLAM.reach, ahead: this.ahead }, this.position, this.facing, spot, radius)
      : this.move === "sweep" && inShape(SWEEP, this.position, this.facing, spot, radius);
  }

  protected override aim(far: number) { this.ahead = THREE.MathUtils.clamp(far, SLAM.nearest, SLAM.farthest); }
  protected strike(view: GiantView<BossNews>) { this.enter("recover"); view.news("strike"); }
  protected own() { if (this.state === "dying" && this.time >= BOSS.dying) this.enter("gone"); return null; }
}
