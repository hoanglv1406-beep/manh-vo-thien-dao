import * as THREE from "three";
import { CAVE, CRANK, CRANKS, LAKES, PIER, type FieldPuzzle, type LakeId } from "../data/terraces";
import { FIELD_TEXT } from "../data/strings";
import type { PlayerController } from "../player/PlayerController";
import { Raft } from "../water/Raft";
import type { Water } from "../water/Water";
import type { CollisionWorld } from "../world/Collision";
import { caveFoot, pierTop, spot, terraceGround } from "../world/terraces/shape";
import type { PromptKind } from "./Adventure";
import type { Progress } from "./Progress";

export type FieldEvent =
  /** Vừa quay một cửa nước. */
  | { type: "water"; lake: LakeId; high: boolean }
  /** Bè vừa cập bệ đá. */
  | { type: "raft" }
  /** Muốn lấy gỗ mà chưa có bè đỡ. */
  | { type: "needsRaft" }
  | { type: "solved"; puzzle: FieldPuzzle };


/** Luật của Ruộng Bậc Thang: cửa nước, bè, ba câu đố. */
export class Fields {
  readonly raft: Raft;
  readonly cranks = CRANKS.map(({ angle, out }) => { const { x, z } = spot(angle, out); return new THREE.Vector3(x, terraceGround(x, z), z); });
  readonly stoneAt: THREE.Vector3;
  readonly timberAt: THREE.Vector3;
  private events: FieldEvent[] = [];

  constructor(world: CollisionWorld, private readonly progress: Progress, readonly water: Water) {
    this.raft = new Raft(world, water, progress);
    const inside = spot(CAVE.angle, caveFoot.out + 1), pier = spot(PIER.angle, PIER.out);
    this.stoneAt = new THREE.Vector3(inside.x, caveFoot.y, inside.z);
    this.timberAt = new THREE.Vector3(pier.x, pierTop, pier.z);
  }

  /** Dựng lại từ Progress sau khi mở bản lưu. */
  restore() { this.water.settle(); this.raft.settle(); }

  drain() { const { events } = this; this.events = []; return events; }

  step(dt: number, player: PlayerController) {
    const { water, progress } = this;
    water.step(dt);
    if (this.raft.step(dt, player)) this.events.push({ type: "raft" });
    if (!progress.puzzles.has("ba-guong") && LAKES.every((_, i) => water.fits(i))) this.solve("ba-guong");
  }

  offer(offer: (kind: PromptKind, at: THREE.Vector3, reach: number, use: () => void, label?: string) => void) {
    const { puzzles } = this.progress;
    this.cranks.forEach((at, i) => offer("crank", at, CRANK.reach, () => this.turn(i), FIELD_TEXT.crank(LAKES[i].name, !this.water.high(i))));
    if (!puzzles.has("bac-nuoc")) offer("stone", this.stoneAt, CAVE.reach, () => this.solve("bac-nuoc"));
    if (!puzzles.has("be-tre")) offer("timber", this.timberAt, PIER.reach, () => { if (this.raft.docked && this.raft.afloat) this.solve("be-tre"); else this.events.push({ type: "needsRaft" }); });
  }

  private turn(i: number) {
    this.water.toggle(i);
    this.events.push({ type: "water", lake: LAKES[i].id, high: this.water.high(i) });
  }

  private solve(puzzle: FieldPuzzle) {
    if (this.progress.puzzles.has(puzzle)) return;
    this.progress.puzzles.add(puzzle);
    this.events.push({ type: "solved", puzzle });
  }
}
