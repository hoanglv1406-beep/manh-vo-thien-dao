import * as THREE from "three";
import type { Blow, Combat } from "../combat/Combat";
import { CHEST, CHESTS, LAMPS, PINWHEELS, REWARDS, type ChestKind, type ChestSpec, type PuzzleId } from "../data/adventure";
import type { Action } from "../data/controls";
import type { CollisionWorld } from "../world/Collision";
import { chestSpots } from "./layout";
import { Lamps } from "./Lamps";
import { MistBridge } from "./MistBridge";
import { Pinwheels } from "./Pinwheels";
import type { Progress } from "./Progress";

/** Việc vừa xảy ra, để hình ảnh, HUD và phần lưu game đọc mỗi khung hình. */
export type AdventureEvent =
  | { type: "chest"; spec: ChestSpec; at: THREE.Vector3 }
  | { type: "solved"; puzzle: PuzzleId }
  | { type: "turn"; index: number; right: boolean }
  | { type: "lamp"; index: number; right: boolean }
  | { type: "bridge" };

export type PromptKind = "chest" | "pinwheel";
/** Việc làm được ngay tại chỗ đứng khi bấm phím Tương tác. */
export interface Prompt { kind: PromptKind; at: THREE.Vector3; use: () => void }

export interface AdventureInput { takePress(action: Action): boolean }
export interface AdventureOptions { world: CollisionWorld; ground: (x: number, z: number) => number; combat: Combat; progress: Progress }

/** Rương và câu đố. Chạy trong onStep, không đụng DOM hay hình ảnh. */
export class Adventure {
  readonly pinwheels = new Pinwheels();
  readonly lamps: Lamps;
  readonly bridge: MistBridge;
  readonly chests: { spec: ChestSpec; at: THREE.Vector3 }[];
  readonly posts: THREE.Vector3[];
  prompt: Prompt | null = null;
  private events: AdventureEvent[] = [];

  constructor(private readonly options: AdventureOptions) {
    const { ground, world } = options, on = ({ x, z }: { x: number; z: number }) => new THREE.Vector3(x, ground(x, z), z);
    this.chests = chestSpots(ground);
    this.posts = PINWHEELS.posts.map(on);
    this.lamps = new Lamps(LAMPS.posts.map(on));
    this.bridge = new MistBridge(world);
  }

  /** Độ cao chân đèn đá tại (x, z). */
  lampHeight(x: number, z: number) { return this.options.ground(x, z); }

  drain(): AdventureEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  /** Dựng lại mọi thứ từ những việc đã làm. Gọi sau khi nạp bản lưu, trước khi đặt máu và chỗ đứng. */
  restore() {
    const { puzzles } = this.options.progress;
    if (puzzles.has("chong-chong")) this.pinwheels.finish();
    if (puzzles.has("thap-den")) this.lamps.finish();
    if (puzzles.has("cau-suong")) this.bridge.finish();
    this.applyRewards();
  }

  /** Nối vào Combat: mỗi nhịp đòn của người chơi. */
  blow(blow: Blow) {
    const { result, index } = this.lamps.blow(blow);
    if (!result) return;
    this.events.push({ type: "lamp", index, right: result !== "wrong" });
    if (result === "solved") this.solve("thap-den");
  }

  step(dt: number, input: AdventureInput) {
    const { combat } = this.options, { player } = combat;
    this.lamps.step(dt);
    const bridge = this.bridge.step(dt, combat.zones, player.position, player.state === "ground");
    if (bridge === "shown") this.events.push({ type: "bridge" });
    if (bridge === "solved") this.solve("cau-suong");

    this.prompt = this.findPrompt();
    // Luôn đọc phím, để cú bấm lúc không có việc gì không dồn lại cho lần sau.
    if (input.takePress("interact") && this.prompt) {
      this.prompt.use();
      this.prompt = this.findPrompt();
    }
  }

  private findPrompt(): Prompt | null {
    const { combat, progress } = this.options, { player } = combat, { position } = player;
    if (player.state !== "ground" || combat.fighter.busy || combat.party.wiped) return null;
    let found: Prompt | null = null, near = Infinity;
    const offer = (kind: PromptKind, at: THREE.Vector3, reach: number, use: () => void) => {
      const far = Math.hypot(at.x - position.x, at.z - position.z);
      if (far < reach && far < near && Math.abs(at.y - position.y) < 1.2) { near = far; found = { kind, at, use }; }
    };
    for (const { spec, at } of this.chests) if (!progress.chests.has(spec.id)) offer("chest", at, CHEST.reach, () => this.open(spec, at));
    if (!progress.puzzles.has("chong-chong")) this.posts.forEach((at, index) => offer("pinwheel", at, PINWHEELS.reach, () => this.turn(index)));
    return found;
  }

  private open(spec: ChestSpec, at: THREE.Vector3) {
    const { chests } = this.options.progress;
    if (chests.has(spec.id)) return;
    chests.add(spec.id);
    this.applyRewards();
    this.events.push({ type: "chest", spec, at });
  }

  private turn(index: number) {
    this.pinwheels.turn(index);
    this.events.push({ type: "turn", index, right: this.pinwheels.turns[index] === 0 });
    if (this.pinwheels.solved) this.solve("chong-chong");
  }

  private solve(puzzle: PuzzleId) {
    this.options.progress.puzzles.add(puzzle);
    this.events.push({ type: "solved", puzzle });
  }

  /** Tính lại phần thưởng từ số rương đã mở. Máu tối đa tăng bao nhiêu thì máu đang có tăng theo bấy nhiêu. */
  private applyRewards() {
    const { combat, progress } = this.options, { party, player } = combat;
    const opened = (kind: ChestKind) => CHESTS.filter(chest => chest.kind === kind && progress.chests.has(chest.id)).length;
    for (const member of party.members) {
      const most = Math.round(member.spec.hp * (1 + REWARDS.commonHp * opened("common")));
      if (member.hp > 0) member.hp += most - member.maxHp;
      member.maxHp = most;
    }
    player.stamina.bonus = REWARDS.hiddenStamina * opened("hidden");
    party.cooldownScale = REWARDS.puzzleCooldown ** opened("puzzle");
  }
}
