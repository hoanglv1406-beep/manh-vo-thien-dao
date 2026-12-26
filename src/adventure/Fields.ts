import * as THREE from "three";
import { DAM, FLOCK, FLOCKS, JOIN_LINES } from "../data/fieldQuest";
import { CAVE, CRANK, CRANKS, LAKES, PIER, WHEELS } from "../data/terraces";
import { FIELD_TEXT } from "../data/strings";
import { TERRACE_ZONE } from "../data/zones";
import type { PlayerController } from "../player/PlayerController";
import { Raft } from "../water/Raft";
import type { Water } from "../water/Water";
import type { CollisionWorld, Toggle } from "../world/Collision";
import { caveFoot, outward, pierTop, spot, steps, terraceGround } from "../world/terraces/shape";
import type { Offer } from "./events";
import type { Progress } from "./Progress";
import { puzzlesLeft } from "./Quest";
import { ZoneRules } from "./ZoneRules";

export type { FieldEvent } from "./events";

/** Cơ chế riêng của Ruộng Bậc Thang: cửa nước, bè, ba câu đố nước, đập vỡ và đàn vịt. */
export class Fields extends ZoneRules {
  readonly raft: Raft;
  readonly cranks = CRANKS.map(({ angle, out }) => this.on(spot(angle, out)));
  readonly stoneAt: THREE.Vector3;
  readonly timberAt: THREE.Vector3;
  readonly flocks = FLOCKS.map(({ angle, out }) => this.on(spot(angle, out)));
  /** Chân bậc đá dưới con đập. */
  readonly damAt = this.on({ x: steps[5].foot.x, z: steps[5].foot.z });
  private readonly rubble: Toggle;

  constructor(world: CollisionWorld, progress: Progress, readonly water: Water) {
    super(TERRACE_ZONE, world, progress, terraceGround);
    this.raft = new Raft(world, water, progress);
    const inside = spot(CAVE.angle, caveFoot.out + 1), pier = spot(PIER.angle, PIER.out);
    this.stoneAt = new THREE.Vector3(inside.x, caveFoot.y, inside.z);
    this.timberAt = new THREE.Vector3(pier.x, pierTop, pier.z);
    // Đống đổ phủ kín cả bậc đá, cao hơn tầm nhảy từ chân đập.
    const { x, z } = spot(steps[5].angle, steps[5].top + DAM.long / 2 - 0.3);
    this.rubble = world.addToggle(new THREE.BoxGeometry(DAM.width, DAM.height, DAM.long).translate(0, DAM.height / 2 - 0.3, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(outward(steps[5].angle)).setPosition(x, this.damAt.y, z)), { on: true, camera: false });
    this.restore();
  }

  /** Thạch đứng ở đập tới khi vào đội. */
  get potterHere() { return this.here(this.folk.findIndex(({ id }) => id === "potter")); }

  override restore() {
    super.restore();
    this.water.settle();
    this.raft.settle();
    this.rubble.on = !this.progress.flags.has("damFixed");
  }

  override step(dt: number, player: PlayerController) {
    const { water, progress } = this;
    water.step(dt);
    if (this.raft.step(dt, player)) this.emit({ type: "raft" });
    if (!progress.puzzles.has("ba-guong") && LAKES.every((_, i) => water.fits(i))) this.solve("ba-guong");
  }

  override offer(offer: Offer) {
    super.offer(offer);
    const { puzzles, flags, flocks } = this.progress;
    if (!flags.has("damFixed")) {
      const left = puzzlesLeft(this.content, this.progress), ready = left === 0 && flags.has("metDam");
      offer(ready ? "dam" : "damShut", this.damAt, DAM.reach, () => (ready ? this.repair() : this.emit({ type: "damShut", left })));
    }
    this.flocks.forEach((at, index) => { if (!flocks.has(FLOCKS[index].id)) offer("ducks", at, FLOCK.reach, () => this.call(index)); });
    this.cranks.forEach((at, i) => offer("crank", at, CRANK.reach, () => this.turn(i), FIELD_TEXT.crank(LAKES[i].name, !this.water.high(i))));
    if (!puzzles.has("bac-nuoc")) offer("stone", this.stoneAt, CAVE.reach, () => this.solve("bac-nuoc"));
    if (!puzzles.has("be-tre")) offer("timber", this.timberAt, PIER.reach, () => { if (this.raft.docked && this.raft.afloat) this.solve("be-tre"); else this.emit({ type: "needsRaft" }); });
  }

  private repair() {
    const { flags } = this.progress, joined = !flags.has("thachJoined");
    // Ghi cả hai cờ cùng lúc: tắt máy giữa lời chào của Thạch thì anh vẫn đã vào đội.
    flags.add("damFixed").add("thachJoined");
    this.rubble.on = false;
    this.emit({ type: "damFixed", joined });
    if (joined) this.emit({ type: "speaks", npc: "potter", lines: JOIN_LINES });
  }

  private call(index: number) {
    const { flocks } = this.progress;
    flocks.add(FLOCKS[index].id);
    this.emit({ type: "flock", index, left: FLOCKS.filter(({ id }) => !flocks.has(id)).length });
  }

  private turn(i: number) {
    this.water.toggle(i);
    this.emit({ type: "water", lake: LAKES[i].id, high: this.water.high(i) });
  }

  override glowOf(puzzle: string) {
    if (puzzle === "bac-nuoc") return [this.stoneAt];
    if (puzzle === "be-tre") return [this.timberAt];
    return WHEELS.slice(0, 3).map(({ angle, out }) => { const at = this.on(spot(angle, out)); at.y += 1; return at; });
  }
}
