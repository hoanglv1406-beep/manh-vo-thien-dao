import * as THREE from "three";
import type { Blow, Combat } from "../combat/Combat";
import { SLUICE } from "../data/bull";
import { CHEST, CHESTS, LAMPS, NEED_REACH, PINWHEELS, PUZZLE_NEEDS, REWARDS, type ChestKind, type ChestSpec, type PuzzleId } from "../data/adventure";
import type { HeroId } from "../data/characters";
import { ACTIONS, type Action } from "../data/controls";
import { FIELD_CHESTS, JOIN_LINES } from "../data/fieldQuest";
import { GATE, NPCS, TALK, TEMPLE, TEMPLE_ISLE, type NpcId } from "../data/quest";
import type { Growth } from "../growth/Growth";
import type { Enemy } from "../enemies/Enemy";
import { areaAt } from "../world/areas";
import type { CollisionWorld } from "../world/Collision";
import { RopeBridge } from "../world/terraces/ropeBridge";
import { Water } from "../water/Water";
import { Fields, type FieldEvent } from "./Fields";
import { Gate } from "./Gate";
import { chestSpots } from "./layout";
import { Lamps } from "./Lamps";
import { MistBridge } from "./MistBridge";
import { Pinwheels } from "./Pinwheels";
import type { Progress } from "./Progress";
import { wordsOf } from "./Journey";
import { questStep, sealsLeft } from "./Quest";

/** Việc vừa xảy ra, để hình ảnh, HUD và phần lưu game đọc mỗi khung hình. */
export type AdventureEvent =
  | { type: "chest"; spec: ChestSpec; at: THREE.Vector3 }
  | { type: "solved"; puzzle: PuzzleId }
  | { type: "turn"; index: number; right: boolean }
  | { type: "lamp"; index: number; right: boolean }
  | { type: "bridge" }
  /** Tới gần câu đố mà đội thiếu người giải được. */
  | { type: "needs"; hero: HeroId }
  /** Vừa nói chuyện xong với Cụ Đạc lần đầu. */
  | { type: "met" }
  | { type: "level"; level: number }
  /** Vừa dọn sạch một trại. */
  | { type: "cleared" }
  | { type: "gateShut"; missing: number }
  | { type: "gate" }
  /** Vừa hạ trùm: mảnh lõi hiện ra giữa sân. */
  | { type: "bossDown" }
  | { type: "shard"; at: THREE.Vector3 }
  /** Trâu Bùn vừa tỉnh, và vừa nhận mảnh lõi thứ hai. */
  | { type: "bullDown" }
  | { type: "shard2"; at: THREE.Vector3 }
  /** Cầu dây sang Ruộng Bậc Thang bắt đầu trải ra. */
  | { type: "ropeBridge" }
  /** Lần đầu bước vào một khu có tên, và lần đầu ghé một trạm. */
  | { type: "area"; name: string }
  | { type: "stationFound" }
  | FieldEvent;

export type PromptKind = "chest" | "pinwheel" | "gate" | "gateShut" | "shard" | "crank" | "stone" | "timber" | "dam" | "damShut" | "ducks" | "sluice" | "shard2" | NpcId;
/** Việc làm được ngay tại chỗ đứng khi bấm phím Tương tác. label: lời nhắc riêng, thay cho lời chung của loại đó. */
export interface Prompt { kind: PromptKind; at: THREE.Vector3; use: () => void; label?: string }

export interface Talk { npc: NpcId; name: string; lines: readonly string[]; index: number; /** Đi xa hơn chừng này mét thì tự đóng. */ leave: number }

export interface AdventureInput { takePress(action: Action): boolean }
export interface AdventureOptions { world: CollisionWorld; ground: (x: number, z: number) => number; combat: Combat; progress: Progress; /** Không có thì mọi người giữ chỉ số gốc. */ growth?: Growth; /** Mực nước dùng chung với người chơi và phần vẽ. */ water?: Water }

/** Rương, câu đố, dân làng, cổng đền. Chạy trong onStep, không đụng DOM hay hình ảnh. */
export class Adventure {
  readonly pinwheels = new Pinwheels();
  readonly lamps: Lamps;
  readonly bridge: MistBridge;
  readonly gate: Gate;
  /** Cầu dây sang ruộng: có mảnh lõi thứ nhất thì trải ra. */
  readonly ropeBridge: RopeBridge;
  /** Cửa nước, bè và ba câu đố ở Ruộng Bậc Thang. */
  readonly fields: Fields;
  readonly folk: { id: NpcId; name: string; at: THREE.Vector3 }[];
  readonly shardAt = new THREE.Vector3(TEMPLE.court.x, TEMPLE_ISLE.y + TEMPLE.court.lift, TEMPLE.court.z);
  /** Đang nói chuyện: nhân vật đứng yên, main.ts không đưa phím cho chiến đấu. */
  talk: Talk | null = null;
  readonly chests: { spec: ChestSpec; at: THREE.Vector3 }[];
  readonly posts: THREE.Vector3[];
  prompt: Prompt | null = null;
  private readonly gateAt = new THREE.Vector3(GATE.x, GATE.y, GATE.z);
  private events: AdventureEvent[] = [];
  private level = 1;
  /** Đã nhắc thiếu người ở câu đố nào. */
  private readonly told = new Set<PuzzleId>();

  constructor(private readonly options: AdventureOptions) {
    const { ground, world } = options, on = ({ x, z }: { x: number; z: number }) => new THREE.Vector3(x, ground(x, z), z);
    this.chests = chestSpots(ground);
    this.posts = PINWHEELS.posts.map(on);
    this.lamps = new Lamps(LAMPS.posts.map(on));
    this.bridge = new MistBridge(world);
    this.gate = new Gate(world);
    this.ropeBridge = new RopeBridge(world);
    this.fields = new Fields(world, options.progress, options.water ?? new Water(options.progress));
    this.folk = [...NPCS.map(({ id, name, ...spot }) => ({ id, name, at: on(spot) })), ...this.fields.folk];
    this.callFriends();
  }

  /** Ai chưa gặp thì chưa vào đội được. */
  private callFriends() {
    const { combat: { party: { absent } }, progress: { flags } } = this.options;
    if (flags.has("thachJoined")) absent.delete("thach"); else absent.add("thach");
  }

  /** Đang đánh trùm: mục tiêu ở ngay trước mặt, không cần dấu chỉ. */
  get fighting() { return this.options.combat.fight !== null; }

  /** Độ cao chân đèn đá tại (x, z). */
  lampHeight(x: number, z: number) { return this.options.ground(x, z); }

  /** Trâu đã nằm xuống bên đầm thì mảnh lõi mới hiện ra. */
  get shard2Ready() {
    const { progress: { flags }, combat: { bull } } = this.options;
    return flags.has("bullDown") && !flags.has("shard2Taken") && (!bull || bull.boss.state === "calm");
  }

  drain(): AdventureEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  /** Dựng lại mọi thứ từ những việc đã làm. Gọi sau khi nạp bản lưu, trước khi đặt máu và chỗ đứng. */
  restore() {
    const { puzzles, flags } = this.options.progress;
    if (flags.has("gateOpen")) this.gate.finish();
    if (flags.has("bossDown")) this.options.combat.duel?.finish();
    if (flags.has("bullDown")) this.options.combat.bull?.finish();
    this.ropeBridge.set(flags.has("shardTaken"));
    this.fields.restore();
    if (puzzles.has("chong-chong")) this.pinwheels.finish();
    if (puzzles.has("thap-den")) this.lamps.finish();
    if (puzzles.has("cau-suong")) this.bridge.finish();
    this.level = this.options.growth?.level ?? 1;
    this.applyRewards();
  }

  /** Nối vào Combat: mỗi nhịp đòn của người chơi. */
  blow(blow: Blow) {
    const { result, index } = this.lamps.blow(blow);
    if (!result) return;
    this.events.push({ type: "lamp", index, right: result !== "wrong" });
    if (result === "solved") this.solve("thap-den");
  }

  /** Nối vào Combat: trùm vừa gục. */
  bossDown() {
    this.options.progress.flags.add("bossDown");
    this.events.push({ type: "bossDown" });
    this.applyRewards();
  }

  /** Nối vào Combat: Trâu Bùn vừa được thanh tẩy. */
  bullDown() {
    this.options.progress.flags.add("bullDown");
    this.events.push({ type: "bullDown" });
    this.applyRewards();
  }

  /** Nối vào Combat: vừa hạ một con địch thường. */
  slain(foe: Enemy) {
    const { growth, combat } = this.options;
    growth?.slay(foe.kind);
    this.applyRewards();
    if (combat.camps.some(camp => camp.foes.includes(foe) && camp.cleared)) this.events.push({ type: "cleared" });
  }

  step(dt: number, input: AdventureInput) {
    const { combat } = this.options, { player } = combat;
    this.lamps.step(dt);
    this.gate.step(dt);
    this.ropeBridge.step(dt);
    const bridge = this.bridge.step(dt, combat.zones, player.position, player.state === "ground");
    if (bridge === "shown") this.events.push({ type: "bridge" });
    if (bridge === "solved") this.solve("cau-suong");
    this.fields.step(dt, player);
    this.takeFieldEvents();

    this.explore();
    this.remind();

    if (this.talk) { this.prompt = null; this.stepTalk(input); return; }
    this.prompt = this.findPrompt();
    // Luôn đọc phím, để cú bấm lúc không có việc gì không dồn lại cho lần sau.
    if (input.takePress("interact") && this.prompt) {
      this.prompt.use();
      this.takeFieldEvents();
      this.prompt = this.findPrompt();
    }
  }

  private takeFieldEvents() {
    for (const event of this.fields.drain()) {
      this.events.push(event);
      if (event.type === "solved" || event.type === "damFixed" || event.type === "flock") this.applyRewards();
      if (event.type === "damFixed" && event.joined) this.speak(this.folk.find(({ id }) => id === "potter")!, JOIN_LINES);
    }
  }

  /** Bản đồ: ghi lại khu đang đứng và trạm gần nhất. */
  private explore() {
    const { combat: { player: { position, state }, station, visitingId }, progress } = this.options;
    if (state === "ground" || state === "climb") {
      const area = areaAt(position.x, position.z);
      if (area && !progress.areas.has(area.id)) { progress.areas.add(area.id); this.events.push({ type: "area", name: area.name }); }
    }
    for (const id of [station.id, visitingId]) if (id && !progress.stations.has(id)) { progress.stations.add(id); this.events.push({ type: "stationFound" }); }
  }

  private remind() {
    const { combat: { party, player: { position } }, progress } = this.options;
    for (const { puzzle, hero, x, z } of PUZZLE_NEEDS) {
      const far = Math.hypot(position.x - x, position.z - z);
      if (far > NEED_REACH.far || party.team.includes(hero)) this.told.delete(puzzle);
      else if (far < NEED_REACH.near && !progress.puzzles.has(puzzle) && !this.told.has(puzzle)) { this.told.add(puzzle); this.events.push({ type: "needs", hero }); }
    }
  }

  private findPrompt(): Prompt | null {
    const { combat, progress } = this.options, { player } = combat, { position } = player;
    if (player.state !== "ground" || combat.fighter.busy || combat.party.wiped) return null;
    let found: Prompt | null = null, near = Infinity;
    const offer = (kind: PromptKind, at: THREE.Vector3, reach: number, use: () => void, label?: string) => {
      const far = Math.hypot(at.x - position.x, at.z - position.z);
      if (far < reach && far < near && Math.abs(at.y - position.y) < 1.2) { near = far; found = { kind, at, use, label }; }
    };
    const { fields } = this;
    fields.chests.forEach(({ spec, at }, index) => { if (!progress.chests.has(spec.id) && fields.chestShown(index)) offer("chest", at, CHEST.reach, () => this.open(spec, at)); });
    for (const { spec, at } of this.chests) if (!progress.chests.has(spec.id)) offer("chest", at, CHEST.reach, () => this.open(spec, at));
    if (!progress.puzzles.has("chong-chong")) this.posts.forEach((at, index) => offer("pinwheel", at, PINWHEELS.reach, () => this.turn(index)));
    for (const each of this.folk) if (each.id !== "potter" || fields.potterHere) offer(each.id, each.at, TALK.reach, () => this.speak(each));
    if (!progress.flags.has("gateOpen")) {
      const ready = questStep(progress) === "gate";
      offer(ready ? "gate" : "gateShut", this.gateAt, GATE.reach, () => this.tryGate(ready));
    }
    fields.offer(offer);
    if (questStep(progress) === "shard") offer("shard", this.shardAt, 2.2, () => this.takeShard());
    if (this.shard2Ready) offer("shard2", fields.shardAt, 2.2, () => { progress.flags.add("shard2Taken"); this.events.push({ type: "shard2", at: fields.shardAt }); });
    combat.bull?.sluices.forEach(({ at }, index) => { if (combat.bull!.canOpen(index)) offer("sluice", at, SLUICE.reach, () => combat.bull!.open(index)); });
    return found;
  }

  private open(spec: ChestSpec, at: THREE.Vector3) {
    const { chests } = this.options.progress;
    if (chests.has(spec.id)) return;
    chests.add(spec.id);
    this.applyRewards();
    this.events.push({ type: "chest", spec, at });
  }

  // --- Dân làng ---

  private speak({ id, name, at }: { id: NpcId; name: string; at: THREE.Vector3 }, lines = wordsOf(id, this.options.progress)) {
    const { combat: { player } } = this.options, { position } = player;
    player.facing = Math.atan2(at.x - position.x, at.z - position.z);
    // Thạch lên tiếng khi người chơi còn đứng ở chân bậc, xa hơn tầm nói chuyện thường.
    this.talk = { npc: id, name, lines, index: 0, leave: Math.max(TALK.leave, at.distanceTo(position) + 1.5) };
  }

  private stepTalk(input: AdventureInput) {
    const { combat: { player, party }, progress } = this.options, talk = this.talk!, spot = this.folk.find(({ id }) => id === talk.npc)!.at;
    const next = input.takePress("interact") || input.takePress("attack") || input.takePress("jump");
    // Phím khác bấm trong lúc nói chuyện thì bỏ, để nói xong không tự nhảy hay tung chiêu.
    for (const action of ACTIONS) input.takePress(action);
    const end = () => { this.talk = null; if (progress.flags.has("thachJoined")) this.fields.leavePotter(); };
    if (party.wiped || spot.distanceTo(player.position) > talk.leave) { end(); return; }
    if (!next) return;
    talk.index += 1;
    if (talk.index < talk.lines.length) return;
    end();
    // Gặp Cụ Đạc, rồi bên ruộng là Bà Mẫn. Thạch chỉ chỗ sang bà, chưa tính là đã nhận việc.
    const met = talk.npc === "elder" ? "metElder" : talk.npc === "damkeeper" ? "metDam" : null;
    if (!met || progress.flags.has(met)) return;
    progress.flags.add(met);
    this.events.push({ type: "met" });
  }

  // --- Cổng và mảnh lõi ---

  private tryGate(ready: boolean) {
    const { progress } = this.options;
    if (!ready) { this.events.push({ type: "gateShut", missing: sealsLeft(progress) }); return; }
    progress.flags.add("gateOpen");
    this.gate.open();
    this.applyRewards();
    this.events.push({ type: "gate" });
  }

  private takeShard() {
    this.options.progress.flags.add("shardTaken");
    this.events.push({ type: "shard", at: this.shardAt });
    if (this.ropeBridge.open()) this.events.push({ type: "ropeBridge" });
  }

  private turn(index: number) {
    this.pinwheels.turn(index);
    this.events.push({ type: "turn", index, right: this.pinwheels.turns[index] === 0 });
    if (this.pinwheels.solved) this.solve("chong-chong");
  }

  private solve(puzzle: PuzzleId) {
    this.options.progress.puzzles.add(puzzle);
    this.events.push({ type: "solved", puzzle });
    this.applyRewards();
  }

  /** Tính lại chỉ số từ cấp, vũ khí, cây kỹ năng và số rương đã mở. Gọi mỗi khi một trong số đó đổi. Máu tối đa tăng bao nhiêu thì máu đang có tăng theo bấy nhiêu. */
  applyRewards() {
    const { combat, progress, growth } = this.options, { party, player } = combat, level = growth?.level ?? 1;
    const opened = (kind: ChestKind) => [...CHESTS, ...FIELD_CHESTS].filter(chest => chest.kind === kind && progress.chests.has(chest.id)).length;
    this.callFriends();
    for (const member of party.roster) {
      if (growth) member.spec = growth.specOf(member.spec.id);
      const most = Math.round(member.spec.hp * (1 + REWARDS.commonHp * opened("common")));
      if (member.hp > 0) member.hp += most - member.maxHp;
      member.maxHp = most;
    }
    player.stamina.bonus = REWARDS.hiddenStamina * opened("hidden");
    party.cooldownScale = REWARDS.puzzleCooldown ** opened("puzzle");
    party.power = growth?.power ?? 1;
    // Lên cấp giữa trận: đòn đang đánh dở chạy tiếp với chỉ số mới.
    combat.fighter.spec = party.active.spec;
    if (level > this.level) { this.level = level; this.events.push({ type: "level", level }); }
  }
}
