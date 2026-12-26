import * as THREE from "three";
import type { Blow, Combat } from "../combat/Combat";
import { NEED_REACH, REWARDS, type ChestKind } from "../data/adventure";
import { ACTIONS, type Action } from "../data/controls";
import { TALK, type NpcId } from "../data/quest";
import { CONTENT, TERRACE_ZONE, VILLAGE_ZONE } from "../data/zones";
import type { FightId } from "../enemies/fights";
import type { Growth } from "../growth/Growth";
import type { Enemy } from "../enemies/Enemy";
import { areaAt } from "../world/areas";
import type { CollisionWorld } from "../world/Collision";
import { Water } from "../water/Water";
import type { AdventureEvent, Offer, PromptKind } from "./events";
import { Fields } from "./Fields";
import type { Progress } from "./Progress";
import { linesOf } from "./Quest";
import { VillageRules } from "./VillageRules";
import { ZoneRules, type Person } from "./ZoneRules";

export type { AdventureEvent, PromptKind } from "./events";

/** Việc làm được ngay tại chỗ đứng khi bấm phím Tương tác. label: lời nhắc riêng, thay cho lời chung của loại đó. */
export interface Prompt { kind: PromptKind; at: THREE.Vector3; use: () => void; label?: string }

export interface Talk { npc: NpcId; name: string; lines: readonly string[]; index: number; /** Đi xa hơn chừng này mét thì tự đóng. */ leave: number }

export interface AdventureInput { takePress(action: Action): boolean }
export interface AdventureOptions { world: CollisionWorld; ground: (x: number, z: number) => number; combat: Combat; progress: Progress; /** Không có thì mọi người giữ chỉ số gốc. */ growth?: Growth; /** Mực nước dùng chung với người chơi và phần vẽ. */ water?: Water }

/** Ghép luật của mọi vùng: lời nhắc phím E, hội thoại, phần thưởng, khu đã đi. Chạy trong onStep, không đụng DOM hay hình ảnh. */
export class Adventure {
  readonly village: VillageRules;
  readonly fields: Fields;
  /** Luật từng vùng, cùng thứ tự với CONTENT. */
  readonly zones: readonly ZoneRules[];
  /** Đang nói chuyện: nhân vật đứng yên, main.ts không đưa phím cho chiến đấu. */
  talk: Talk | null = null;
  prompt: Prompt | null = null;
  private events: AdventureEvent[] = [];
  private level = 1;
  /** Đã nhắc thiếu người ở câu đố nào. */
  private readonly told = new Set<string>();

  constructor(private readonly options: AdventureOptions) {
    const { ground, world, progress, combat } = options;
    this.village = new VillageRules(world, progress, ground);
    this.fields = new Fields(world, progress, options.water ?? new Water(progress));
    // Vùng có cơ chế riêng thì ghi lớp của nó ở đây, vùng khác chạy bằng luật chung.
    const own = new Map<string, ZoneRules>([[VILLAGE_ZONE.id, this.village], [TERRACE_ZONE.id, this.fields]]);
    this.zones = CONTENT.map(content => own.get(content.id) ?? new ZoneRules(content, world, progress, ground));
    for (const zone of this.zones) { const { boss } = zone.content; if (boss) zone.over = () => combat.fightOf(boss.fight)?.over ?? true; }
    this.callFriends();
  }

  /** Ai chưa gặp thì chưa vào đội được. */
  private callFriends() {
    const { combat: { party: { absent } }, progress: { flags } } = this.options;
    if (flags.has("thachJoined")) absent.delete("thach"); else absent.add("thach");
  }

  /** Đang đánh trùm: mục tiêu ở ngay trước mặt, không cần dấu chỉ. */
  get fighting() { return this.options.combat.fight !== null; }
  /** Lối tạm của một câu đố đang hiện, nên dấu chỉ trỏ sang đầu bên kia. */
  get wayUp() { return this.zones.some(zone => zone.wayUp); }

  drain(): AdventureEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  /** Dựng lại mọi thứ từ những việc đã làm. Gọi sau khi nạp bản lưu, trước khi đặt máu và chỗ đứng. */
  restore() {
    const { progress: { flags }, combat, growth } = this.options;
    for (const { content: { boss } } of this.zones) if (boss && flags.has(boss.down)) combat.fightOf(boss.fight)?.finish();
    for (const zone of this.zones) zone.restore();
    this.level = growth?.level ?? 1;
    this.applyRewards();
  }

  /** Nối vào Combat: mỗi nhịp đòn của người chơi. */
  blow(blow: Blow) {
    for (const zone of this.zones) zone.blow(blow);
    this.collect();
  }

  /** Nối vào Combat: vừa thắng một trận trùm. */
  fightWon(id: FightId) {
    for (const { content: { id: zone, boss } } of this.zones) {
      if (boss?.fight !== id) continue;
      this.options.progress.flags.add(boss.down);
      this.events.push({ type: "bossDown", zone });
    }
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
    const { combat } = this.options;
    for (const zone of this.zones) zone.step(dt, combat.player, combat.zones);
    this.collect();
    this.explore();
    this.remind();

    if (this.talk) { this.prompt = null; this.stepTalk(input); return; }
    this.prompt = this.findPrompt();
    // Luôn đọc phím, để cú bấm lúc không có việc gì không dồn lại cho lần sau.
    if (input.takePress("interact") && this.prompt) {
      this.prompt.use();
      this.collect();
      this.prompt = this.findPrompt();
    }
  }

  /** Nhận việc vừa xảy ra ở các vùng, rồi tính lại phần thưởng. */
  private collect() {
    let any = false;
    for (const zone of this.zones) for (const event of zone.drain()) {
      any = true;
      if (event.type === "speaks") this.speak(this.person(event.npc), event.lines); else this.events.push(event);
    }
    if (any) this.applyRewards();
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

  /** Tới gần câu đố mà đội thiếu người giải được thì nhắc một lần. */
  private remind() {
    const { combat: { party, player: { position } }, progress } = this.options;
    for (const { content: { puzzles } } of this.zones) for (const { id, needs } of puzzles) {
      if (!needs) continue;
      const far = Math.hypot(position.x - needs.x, position.z - needs.z);
      if (far > NEED_REACH.far || party.team.includes(needs.hero)) this.told.delete(id);
      else if (far < NEED_REACH.near && !progress.puzzles.has(id) && !this.told.has(id)) { this.told.add(id); this.events.push({ type: "needs", hero: needs.hero }); }
    }
  }

  private findPrompt(): Prompt | null {
    const { combat } = this.options, { player } = combat, { position } = player;
    if (player.state !== "ground" || combat.fighter.busy || combat.party.wiped) return null;
    let found: Prompt | null = null, near = Infinity;
    const offer: Offer = (kind, at, reach, use, label) => {
      const far = Math.hypot(at.x - position.x, at.z - position.z);
      if (far < reach && far < near && Math.abs(at.y - position.y) < 1.2) { near = far; found = { kind, at, use, label }; }
    };
    for (const zone of this.zones) { zone.offer(offer); zone.greet(offer, person => this.speak(person)); }
    for (const fight of combat.fights) fight.offer?.(offer);
    return found;
  }

  // --- Hội thoại ---

  private person(npc: NpcId): Person { return this.zones.flatMap(({ folk }) => folk).find(({ id }) => id === npc)!; }

  private speak({ id, name, at }: Person, lines = linesOf(id, this.options.progress)) {
    const { combat: { player } } = this.options, { position } = player;
    player.facing = Math.atan2(at.x - position.x, at.z - position.z);
    // Có người lên tiếng khi người chơi còn đứng xa hơn tầm nói chuyện thường, như Thạch ở đập.
    this.talk = { npc: id, name, lines, index: 0, leave: Math.max(TALK.leave, at.distanceTo(position) + 1.5) };
  }

  private stepTalk(input: AdventureInput) {
    const { combat: { player, party }, progress } = this.options, talk = this.talk!, spot = this.person(talk.npc).at;
    const next = input.takePress("interact") || input.takePress("attack") || input.takePress("jump");
    // Phím khác bấm trong lúc nói chuyện thì bỏ, để nói xong không tự nhảy hay tung chiêu.
    for (const action of ACTIONS) input.takePress(action);
    const end = () => { this.talk = null; for (const zone of this.zones) zone.farewell(); };
    if (party.wiped || spot.distanceTo(player.position) > talk.leave) { end(); return; }
    if (!next) return;
    talk.index += 1;
    if (talk.index < talk.lines.length) return;
    end();
    const meets = this.zones.flatMap(({ content }) => content.people).find(({ id }) => id === talk.npc)?.meets;
    if (!meets || progress.flags.has(meets)) return;
    progress.flags.add(meets);
    this.events.push({ type: "met" });
  }

  /** Tính lại chỉ số từ cấp, vũ khí, cây kỹ năng và số rương đã mở. Gọi mỗi khi một trong số đó đổi. Máu tối đa tăng bao nhiêu thì máu đang có tăng theo bấy nhiêu. */
  applyRewards() {
    const { combat, progress, growth } = this.options, { party, player } = combat, level = growth?.level ?? 1;
    const opened = (kind: ChestKind) => CONTENT.flatMap(({ chests }) => chests).filter(chest => chest.kind === kind && progress.chests.has(chest.id)).length;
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
