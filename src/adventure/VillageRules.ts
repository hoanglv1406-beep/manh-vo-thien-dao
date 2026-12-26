import type * as THREE from "three";
import type { Blow, LiveZone } from "../combat/Combat";
import { LAMPS, PINWHEELS } from "../data/adventure";
import { GATE } from "../data/quest";
import { VILLAGE_ZONE } from "../data/zones";
import type { PlayerController } from "../player/PlayerController";
import type { CollisionWorld } from "../world/Collision";
import { RopeBridge } from "../world/terraces/ropeBridge";
import type { Offer } from "./events";
import { Gate } from "./Gate";
import { mistBridgeEnds } from "./layout";
import { Lamps } from "./Lamps";
import { MistBridge } from "./MistBridge";
import { Pinwheels } from "./Pinwheels";
import type { Progress } from "./Progress";
import { puzzlesLeft, stepOf } from "./Quest";
import { ZoneRules } from "./ZoneRules";

/** Cơ chế riêng của Làng Diều: chong chóng, đèn đá, cầu sương, cổng đền, và cầu dây sang ruộng. */
export class VillageRules extends ZoneRules {
  readonly pinwheels = new Pinwheels();
  readonly lamps: Lamps;
  readonly bridge: MistBridge;
  readonly gate: Gate;
  /** Có mảnh lõi thứ nhất thì trải ra. */
  readonly ropeBridge: RopeBridge;
  /** Chân từng cột chong chóng. */
  readonly posts: THREE.Vector3[];
  private readonly gateAt = this.on(GATE);

  constructor(world: CollisionWorld, progress: Progress, ground: (x: number, z: number) => number) {
    super(VILLAGE_ZONE, world, progress, ground);
    this.posts = PINWHEELS.posts.map(post => this.on(post));
    this.lamps = new Lamps(LAMPS.posts.map(post => this.on(post)));
    this.bridge = new MistBridge(world);
    this.gate = new Gate(world);
    this.ropeBridge = new RopeBridge(world);
  }

  override get wayUp() { return this.bridge.shown; }
  /** Độ cao chân đèn đá tại (x, z). */
  lampHeight(x: number, z: number) { return this.ground(x, z); }

  override restore() {
    super.restore();
    const { puzzles, flags } = this.progress;
    if (flags.has("gateOpen")) this.gate.finish();
    this.ropeBridge.set(flags.has("shardTaken"));
    if (puzzles.has("chong-chong")) this.pinwheels.finish();
    if (puzzles.has("thap-den")) this.lamps.finish();
    if (puzzles.has("cau-suong")) this.bridge.finish();
  }

  override blow(blow: Blow) {
    const { result, index } = this.lamps.blow(blow);
    if (!result) return;
    this.emit({ type: "lamp", index, right: result !== "wrong" });
    if (result === "solved") this.solve("thap-den");
  }

  override step(dt: number, player: PlayerController, zones: readonly LiveZone[] = []) {
    this.lamps.step(dt);
    this.gate.step(dt);
    this.ropeBridge.step(dt);
    const bridge = this.bridge.step(dt, zones, player.position, player.state === "ground");
    if (bridge === "shown") this.emit({ type: "bridge" });
    if (bridge === "solved") this.solve("cau-suong");
  }

  override offer(offer: Offer) {
    super.offer(offer);
    const { progress } = this;
    if (!progress.puzzles.has("chong-chong")) this.posts.forEach((at, index) => offer("pinwheel", at, PINWHEELS.reach, () => this.turn(index)));
    if (progress.flags.has("gateOpen")) return;
    const ready = stepOf(this.content, progress).id === "gate";
    offer(ready ? "gate" : "gateShut", this.gateAt, GATE.reach, () => (ready ? this.openGate() : this.emit({ type: "gateShut", missing: puzzlesLeft(this.content, progress) })));
  }

  override glowOf(puzzle: string) {
    if (puzzle === "chong-chong") return this.posts;
    if (puzzle === "thap-den") return LAMPS.posts.map(post => this.on(post));
    return this.bridge.solved ? [mistBridgeEnds().from] : [];
  }

  private turn(index: number) {
    this.pinwheels.turn(index);
    this.emit({ type: "turn", index, right: this.pinwheels.turns[index] === 0 });
    if (this.pinwheels.solved) this.solve("chong-chong");
  }

  private openGate() {
    this.progress.flags.add("gateOpen");
    this.gate.open();
    this.emit({ type: "gate" });
  }

  protected override takeShard() {
    super.takeShard();
    if (this.ropeBridge.open()) this.emit({ type: "ropeBridge" });
  }
}
