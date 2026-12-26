import * as THREE from "three";
import type { Blow, LiveZone } from "../combat/Combat";
import { CHEST, type ChestSpec } from "../data/adventure";
import { TALK, type NpcId } from "../data/quest";
import { TEXT } from "../data/strings";
import type { ZoneContent } from "../data/zones";
import type { PlayerController } from "../player/PlayerController";
import type { CollisionWorld, Toggle } from "../world/Collision";
import type { FieldEvent, Offer, VillageEvent } from "./events";
import { chestSpots } from "./layout";
import type { Progress } from "./Progress";
import { chestSolid, personSolid } from "./solids";

export interface Person { id: NpcId; name: string; at: THREE.Vector3; turn: number }
export type ZoneEvent = VillageEvent | FieldEvent;
type Ground = (x: number, z: number) => number;

/**
 * Luật chung của một vùng: rương, người, câu đố đã giải, mảnh lõi, tất cả đọc từ ZoneContent.
 * Vùng không có cơ chế riêng thì dùng thẳng lớp này. Có thì kế thừa, như VillageRules và Fields. Không đụng hình ảnh.
 */
export class ZoneRules {
  readonly chests: { spec: ChestSpec; at: THREE.Vector3 }[];
  readonly folk: Person[];
  /** Chỗ mảnh lõi hiện ra. */
  readonly shardAt: THREE.Vector3;
  /** Trùm đã nằm yên chưa. Adventure nối vào trận thật. */
  over: () => boolean = () => true;
  protected readonly ground: Ground;
  /** Khối của rương chưa hiện từ đầu, và của người sẽ đi khỏi chỗ. */
  private readonly late: { index: number; box: Toggle }[];
  private readonly leavers: { index: number; box: Toggle }[];
  private events: ZoneEvent[] = [];

  constructor(readonly content: ZoneContent, world: CollisionWorld, protected readonly progress: Progress, ground: Ground) {
    const { people, chests, boss } = content, plain = { camera: false };
    this.ground = content.ground ?? ground;
    this.chests = chestSpots(chests, this.ground);
    this.folk = people.map(({ id, name, x, z, turn }) => ({ id, name, at: this.on({ x, z }), turn }));
    this.shardAt = this.on(boss?.shard ?? { x: 0, y: 0, z: 0 });
    this.leavers = people.flatMap(({ leaves }, index) => (leaves ? [{ index, box: world.addToggle(personSolid(this.folk[index].at), { ...plain, on: true }) }] : []));
    this.late = this.chests.flatMap(({ spec, at }, index) => (spec.after ? [{ index, box: world.addToggle(chestSolid(at, spec.turn), { ...plain, on: false }) }] : []));
  }

  /** Đặt một chỗ lên mặt đất của vùng. */
  protected on({ x, y, z }: { x: number; y?: number; z: number }) { return new THREE.Vector3(x, y ?? this.ground(x, z), z); }

  chestShown(index: number) { const { after } = this.chests[index].spec; return !after || this.progress.puzzles.has(after); }
  /** Người thứ index còn đứng ở chỗ của mình không. */
  here(index: number) { return this.leavers.find(each => each.index === index)?.box.on ?? true; }
  /** Vừa nói xong một câu chuyện: ai đã tới lúc đi thì đi luôn. */
  farewell() { for (const { index, box } of this.leavers) if (this.progress.flags.has(this.content.people[index].leaves!)) box.on = false; }

  /** Mảnh lõi đang chờ được nhận. */
  get shardReady() {
    const { content: { boss }, progress: { flags } } = this;
    return !!boss && flags.has(boss.down) && !flags.has(boss.taken) && this.over();
  }

  /** Dựng lại từ Progress sau khi mở bản lưu. */
  restore() {
    for (const { index, box } of this.leavers) box.on = !this.progress.flags.has(this.content.people[index].leaves!);
    this.showChests();
  }

  /** Lấy và xóa mọi việc đã xảy ra từ lần trước. */
  drain(): ZoneEvent[] { const { events } = this; this.events = []; return events; }
  protected emit(...events: ZoneEvent[]) { this.events.push(...events); }

  /** Mỗi bước luật. zones: vùng phép người chơi đang đặt. */
  step(_dt: number, _player: PlayerController, _zones: readonly LiveZone[] = []) {}
  /** Mỗi nhịp đòn của người chơi. */
  blow(_blow: Blow) {}

  /** Mọi việc bấm được trong vùng, trừ nói chuyện vì hội thoại do Adventure giữ. */
  offer(offer: Offer) {
    this.chests.forEach(({ spec, at }, index) => { if (!this.progress.chests.has(spec.id) && this.chestShown(index)) offer("chest", at, CHEST.reach, () => this.open(index)); });
    if (this.shardReady) offer("shard", this.shardAt, 2.2, () => this.takeShard());
  }
  /** Những người đang có mặt. */
  greet(offer: Offer, speak: (person: Person) => void) {
    this.folk.forEach((person, index) => { if (this.here(index)) offer(person.id, person.at, TALK.reach, () => speak(person), TEXT.talkTo(person.name)); });
  }

  /** Lối tạm của câu đố đang hiện. */
  get wayUp() { return false; }

  /** Chỗ lóe sáng khi vừa giải xong một câu đố. */
  glowOf(puzzle: string): THREE.Vector3[] { return this.content.puzzles.filter(({ id }) => id === puzzle).map(({ at }) => this.on(at)); }

  protected solve(puzzle: string) {
    if (this.progress.puzzles.has(puzzle)) return;
    this.progress.puzzles.add(puzzle);
    this.showChests();
    this.emit({ type: "solved", zone: this.content.id, puzzle });
  }

  private open(index: number) {
    const { spec, at } = this.chests[index], { chests } = this.progress;
    if (chests.has(spec.id)) return;
    chests.add(spec.id);
    this.emit({ type: "chest", zone: this.content.id, spec, at });
  }

  protected takeShard() {
    this.progress.flags.add(this.content.boss!.taken);
    this.emit({ type: "shard", zone: this.content.id, at: this.shardAt });
  }

  private showChests() { for (const { index, box } of this.late) box.on = this.chestShown(index); }
}
