import * as THREE from "three";
import { CHEST } from "../data/adventure";
import { BULL_DUEL } from "../data/bull";
import { DAM, FIELD_CHESTS, FIELD_NPCS, FLOCK, FLOCKS } from "../data/fieldQuest";
import type { NpcId } from "../data/quest";
import { CAVE, CRANK, CRANKS, LAKES, PIER, type FieldPuzzle, type LakeId } from "../data/terraces";
import { FIELD_TEXT } from "../data/strings";
import type { PlayerController } from "../player/PlayerController";
import { Raft } from "../water/Raft";
import type { Water } from "../water/Water";
import type { CollisionWorld, Toggle } from "../world/Collision";
import { caveFoot, outward, pierTop, spot, steps, terraceGround } from "../world/terraces/shape";
import type { PromptKind } from "./Adventure";
import { partsLeft } from "./Journey";
import type { Progress } from "./Progress";

export type FieldEvent =
  /** Vừa quay một cửa nước. */
  | { type: "water"; lake: LakeId; high: boolean }
  /** Bè vừa cập bệ đá. */
  | { type: "raft" }
  /** Muốn lấy gỗ mà chưa có bè đỡ. */
  | { type: "needsRaft" }
  | { type: "solved"; puzzle: FieldPuzzle }
  | { type: "damShut"; left: number }
  /** Đập vừa kè xong. */
  | { type: "damFixed"; joined: boolean }
  /** Vừa gọi một đàn vịt về. */
  | { type: "flock"; index: number; left: number };

export interface Person { id: NpcId; name: string; at: THREE.Vector3; turn: number }
type Offer = (kind: PromptKind, at: THREE.Vector3, reach: number, use: () => void, label?: string) => void;
const on = ({ angle, out }: { angle: number; out: number }) => { const { x, z } = spot(angle, out); return new THREE.Vector3(x, terraceGround(x, z), z); };

/** Luật của Ruộng Bậc Thang: cửa nước, bè, ba câu đố. */
export class Fields {
  readonly raft: Raft;
  readonly cranks = CRANKS.map(({ angle, out }) => { const { x, z } = spot(angle, out); return new THREE.Vector3(x, terraceGround(x, z), z); });
  readonly stoneAt: THREE.Vector3;
  readonly timberAt: THREE.Vector3;
  readonly folk: Person[] = FIELD_NPCS.map(({ id, name, aside, ...at }) => ({ id, name, at: on(at), turn: outward(at.angle) + aside }));
  readonly chests = FIELD_CHESTS.map(spec => ({ spec, at: new THREE.Vector3(spec.x, spec.y ?? terraceGround(spec.x, spec.z), spec.z) }));
  readonly flocks = FLOCKS.map(on);
  /** Chân bậc đá dưới con đập. */
  readonly damAt = new THREE.Vector3(steps[5].foot.x, terraceGround(steps[5].foot.x, steps[5].foot.z), steps[5].foot.z);
  /** Mảnh lõi thứ hai, trước mặt chỗ trâu nằm. */
  readonly shardAt = new THREE.Vector3(BULL_DUEL.shard.x, BULL_DUEL.floor, BULL_DUEL.shard.z);
  private readonly rubble: Toggle;
  private readonly potter: Toggle;
  /** Khối va chạm của những rương chưa hiện từ đầu. */
  private readonly late: { index: number; box: Toggle }[];
  private events: FieldEvent[] = [];

  constructor(world: CollisionWorld, private readonly progress: Progress, readonly water: Water) {
    this.raft = new Raft(world, water, progress);
    const inside = spot(CAVE.angle, caveFoot.out + 1), pier = spot(PIER.angle, PIER.out);
    this.stoneAt = new THREE.Vector3(inside.x, caveFoot.y, inside.z);
    this.timberAt = new THREE.Vector3(pier.x, pierTop, pier.z);
    // Đống đổ phủ kín cả bậc đá, cao hơn tầm nhảy từ chân đập.
    const { x, z } = spot(steps[5].angle, steps[5].top + DAM.long / 2 - 0.3);
    this.rubble = world.addToggle(new THREE.BoxGeometry(DAM.width, DAM.height, DAM.long).translate(0, DAM.height / 2 - 0.3, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(outward(steps[5].angle)).setPosition(x, this.damAt.y, z)), { on: true, camera: false });
    const potter = this.folk.find(({ id }) => id === "potter")!.at;
    this.potter = world.addToggle(new THREE.BoxGeometry(0.62, 1.7, 0.62).translate(potter.x, potter.y + 0.8, potter.z), { on: true, camera: false });
    const { width, height, depth } = CHEST;
    this.late = this.chests.flatMap(({ spec, at }, index) => (FIELD_CHESTS[index].after
      ? [{ index, box: world.addToggle(new THREE.BoxGeometry(width, height + 0.3, depth).translate(0, (height + 0.3) / 2, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(spec.turn).setPosition(at)), { on: false, camera: false }) }] : []));
    this.restore();
  }

  /** Thạch đứng ở đập tới khi vào đội. */
  get potterHere() { return this.potter.on; }
  /** Nói xong lời chào thì đi cùng đội luôn. */
  leavePotter() { this.potter.on = false; }
  chestShown(index: number) { const { after } = FIELD_CHESTS[index]; return !after || this.progress.puzzles.has(after); }

  /** Dựng lại từ Progress sau khi mở bản lưu. */
  restore() {
    const { flags } = this.progress;
    this.water.settle();
    this.raft.settle();
    this.rubble.on = !flags.has("damFixed");
    this.potter.on = !flags.has("thachJoined");
    this.showChests();
  }

  private showChests() { for (const { index, box } of this.late) box.on = this.chestShown(index); }

  drain() { const { events } = this; this.events = []; return events; }

  step(dt: number, player: PlayerController) {
    const { water, progress } = this;
    water.step(dt);
    if (this.raft.step(dt, player)) this.events.push({ type: "raft" });
    if (!progress.puzzles.has("ba-guong") && LAKES.every((_, i) => water.fits(i))) this.solve("ba-guong");
  }

  offer(offer: Offer) {
    const { puzzles, flags, flocks } = this.progress;
    if (!flags.has("damFixed")) {
      const left = partsLeft(this.progress), ready = left === 0 && flags.has("metDam");
      offer(ready ? "dam" : "damShut", this.damAt, DAM.reach, () => (ready ? this.repair() : this.events.push({ type: "damShut", left })));
    }
    this.flocks.forEach((at, index) => { if (!flocks.has(FLOCKS[index].id)) offer("ducks", at, FLOCK.reach, () => this.call(index)); });
    this.cranks.forEach((at, i) => offer("crank", at, CRANK.reach, () => this.turn(i), FIELD_TEXT.crank(LAKES[i].name, !this.water.high(i))));
    if (!puzzles.has("bac-nuoc")) offer("stone", this.stoneAt, CAVE.reach, () => this.solve("bac-nuoc"));
    if (!puzzles.has("be-tre")) offer("timber", this.timberAt, PIER.reach, () => { if (this.raft.docked && this.raft.afloat) this.solve("be-tre"); else this.events.push({ type: "needsRaft" }); });
  }

  private repair() {
    const { flags } = this.progress, joined = !flags.has("thachJoined");
    // Ghi cả hai cờ cùng lúc: tắt máy giữa lời chào của Thạch thì anh vẫn đã vào đội.
    flags.add("damFixed").add("thachJoined");
    this.rubble.on = false;
    this.events.push({ type: "damFixed", joined });
  }

  private call(index: number) {
    const { flocks } = this.progress;
    flocks.add(FLOCKS[index].id);
    this.events.push({ type: "flock", index, left: FLOCKS.filter(({ id }) => !flocks.has(id)).length });
  }

  private turn(i: number) {
    this.water.toggle(i);
    this.events.push({ type: "water", lake: LAKES[i].id, high: this.water.high(i) });
  }

  private solve(puzzle: FieldPuzzle) {
    if (this.progress.puzzles.has(puzzle)) return;
    this.progress.puzzles.add(puzzle);
    this.showChests();
    this.events.push({ type: "solved", puzzle });
  }
}
