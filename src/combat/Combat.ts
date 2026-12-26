import * as THREE from "three";
import { angleDelta } from "../core/random";
import { COMBAT } from "../data/combat";
import { HERO_ACTIONS } from "../data/controls";
import { PLAYER } from "../data/player";
import type { Camp } from "../enemies/Camp";
import type { Enemy } from "../enemies/Enemy";
import type { Fight } from "../enemies/Fight";
import type { FightEvent, FightId, FightOf } from "../enemies/fights";
import type { PlayerInput } from "../player/PlayerController";
import type { CombatEvent, CombatInput, CombatOptions, Station } from "./events";
import { HeroMoves } from "./HeroMoves";
import { inShape } from "./Hits";
import { Shots, type Shot } from "./Shots";
import type { Target } from "./Target";

export type * from "./events";
export type { Shot } from "./Shots";

const { dodge: DODGE, guard: GUARD, hurt: HURT, freeze: FREEZE } = COMBAT;
const IDLE: PlayerInput = { x: 0, y: 0, jumpHeld: false, takeJumpPress: () => false };

/** Ghép người chơi, đội, địch, đạn, trận trùm và trạm; giữ thứ tự mỗi bước luật. Chạy trong onStep, không đụng DOM hay hình ảnh. Đòn của người chơi ở HeroMoves, sát thương lên địch ở Wounds. */
export class Combat extends HeroMoves {
  readonly stations: readonly Station[];
  /** Trạm ghé gần nhất: gục cả đội thì về đây. */
  station: Station;
  private readonly enemyShots = new Shots();
  /** Đạn của địch, cho phần vẽ. */
  get shots(): readonly Shot[] { return this.enemyShots.list; }
  /** Đứng ở trạm và đang được hồi máu. */
  resting = false;
  /** Số bình máu đang mang. */
  flasks: number = COMBAT.flask.most;

  private wipeTime = 0;
  private visiting: Station | null = null;
  private hold = 0;
  private wantSwap = -1;
  private wantSwapLeft = 0;
  private side = 0;
  private falls = 0;
  /** Bao lâu nữa mới coi là đã yên sau lần trúng đòn cuối. */
  private calm = 0;

  constructor(options: CombatOptions) {
    super(options);
    this.falls = options.player.respawns;
    this.stations = options.stations ?? [options.station];
    this.station = options.station;
  }

  /** Thêm và bớt trại lúc đang chơi (phòng thử nghiệm, vùng mới). */
  addCamp(camp: Camp) { this.camps.push(camp); this.recount(); }
  removeCamp(camp: Camp) {
    const at = this.camps.indexOf(camp);
    if (at < 0) return;
    this.camps.splice(at, 1);
    this.recount();
    if ((camp.foes as Target[]).includes(this.targeting.target!)) this.targeting.target = null;
  }

  /** Trạm đang đứng cạnh. */
  get visitingId() { return this.visiting?.id; }
  /** Cú né hiện tại là lùi lại, không phải lao tới. */
  get steppingBack() { return this.stepBack; }
  get frozen() { return this.freeze > 0; }
  /** Một trận theo id, null là bản đồ này không có. */
  fightOf<Id extends FightId>(id: Id) { return (this.fights.find(each => each.id === id) ?? null) as FightOf<Id> | null; }
  get duel() { return this.fightOf("duel"); }
  get bull() { return this.fightOf("bull"); }
  get fighting() { return !!this.fight || this.camps.some(camp => camp.near && camp.fighting); }
  /** Vì sao lúc này không đổi được đội hình, null là đổi được. */
  get teamLock(): "duel" | "fighting" | "hurt" | "down" | null {
    if (this.party.wiped || this.wipeTime > 0) return "down";
    return this.fight ? "duel" : this.fighting ? "fighting" : this.calm > 0 ? "hurt" : null;
  }

  /** Đổi đội hình, chỉ khi không giao chiến. Đổi người đang ra sân thì giữ nguyên chỗ đứng như bấm phím 1, 2, 3. */
  setTeam(ids: readonly string[]): boolean {
    const { active } = this.party;
    if (this.teamLock || !this.party.choose(ids)) return false;
    if (this.party.active !== active) this.enterField();
    this.wantSwap = -1;
    return true;
  }

  /** Màn hình tối dần khi cả đội gục, 0 tới 1. */
  get dark() { return this.wipeTime > 0 ? THREE.MathUtils.clamp((this.wipeTime - COMBAT.wipe.wait) / COMBAT.wipe.dark, 0, 1) : 0; }

  /** Lấy và xóa mọi việc đã xảy ra từ khung hình trước. */
  drain(): CombatEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  /** Vẩy chuột sang phải (1) hoặc trái (-1) khi đang khóa. Có tác dụng ở bước luật kế tiếp. */
  flick(side: number) { this.side = side; }

  /** Về trạm nghỉ: đầy máu, đầy bình, trại địch đặt lại, bỏ mọi thứ đang dở. */
  rest() {
    this.party.restore();
    for (const camp of this.camps) camp.reset();
    for (const fight of this.fights) fight.reset();
    this.enemyShots.clear();
    this.zones.length = 0;
    this.arrows.clear();
    this.wall.clear();
    this.ward.left = 0;
    this.targeting.target = null;
    this.fighter.reset(this.party.active.spec);
    this.player.drive = null;
    this.freeze = this.wipeTime = 0;
    this.flasks = COMBAT.flask.most;
  }

  /** Dịch chuyển tới một trạm: bỏ mọi thứ đang dở, không hồi máu, không đặt lại trại. */
  settleAt(station: Station) {
    this.zones.length = 0;
    this.arrows.clear();
    this.wall.clear();
    this.targeting.target = null;
    this.fighter.reset(this.party.active.spec);
    this.player.drive = null;
    this.player.stamina.refill();
    this.station = station;
  }

  step(dt: number, input: CombatInput, view: number) {
    const { player, party, fighter } = this;
    if (this.freeze > 0) {
      // Đứng hình: phím vẫn được nhớ trong input, mọi thứ khác ngừng một nhịp.
      this.freeze = Math.max(0, this.freeze - dt);
      if (this.freeze === 0) this.freezeRest = FREEZE.gap;
      this.settle();
      return;
    }
    this.freezeRest = Math.max(0, this.freezeRest - dt);
    if (this.wipeTime > 0) { this.stepWipe(dt, view); return; }

    this.near = this.camps.flatMap((camp): Target[] => (camp.near ? camp.foes : []));
    const { fight } = this;
    if (fight) this.near.push(fight.boss);
    player.pace = fight?.pace ?? 1;
    this.readSwap(dt, input);
    if (input.takePress("lock")) this.targeting.toggle(this.near, player.position, view);
    if (this.side) { this.targeting.flick(this.near, player.position, this.side); this.side = 0; }
    this.targeting.step(this.near, player.position);

    // Đi: hướng muốn đi, tính như PlayerController.
    this.hold = Math.max(0, this.hold - dt);
    const held = this.hold > 0, x = held ? 0 : input.x, y = held ? 0 : input.y;
    const sin = Math.sin(view), cos = Math.cos(view), wx = x * cos - y * sin, wz = -x * sin - y * cos, moving = Math.hypot(wx, wz) > 0.3;
    const free = player.state === "ground" || player.state === "air";
    if (!free) fighter.stop();
    const serial = fighter.serial;
    const landed = fighter.step(dt, {
      attack: input.takePress("attack"), attackHeld: input.held("attack"), dodge: input.takePress("dodge"),
      skill: input.takePress("skill"), ultimate: input.takePress("ultimate"), drink: input.takePress("flask"),
    }, {
      grounded: player.state === "ground" && !held, moving,
      hold: () => { if (player.stamina.exhausted) return false; player.stamina.drain(GUARD.drain * dt); return true; },
      pay: what => (what === "dodge" ? player.stamina.spend(DODGE.stamina) : what === "drink" ? this.canDrink() : party.pay(what)),
      drunk: () => { this.flasks -= 1; this.mend(COMBAT.flask.share); this.events.push({ type: "flask", what: "drunk" }); },
    });
    const beatMove = fighter.move, beatName = fighter.action;
    if (fighter.serial !== serial) this.begin(moving, wx, wz);
    this.steer(wx, wz, view);

    const before = player.state;
    player.step(dt, held ? IDLE : input, view);
    if (player.respawns !== this.falls) { this.falls = player.respawns; fighter.reset(); this.targeting.target = null; player.drive = null; }
    // Nhảy cắt đoạn thu đòn.
    if (before === "ground" && player.state === "air" && player.velocity.y > 1 && fighter.action !== "hurt") fighter.stop();

    if (landed && beatMove && beatName) for (let i = 0; i < landed; i += 1) this.land(beatMove, beatName, fighter.beats - landed + i);
    this.stepArrows(dt);
    this.stepZones(dt);
    this.stepBurns(dt);
    // Bơi ra giữa hồ thì địch chịu, quay về chỗ.
    const foeView = { player: player.position.clone(), open: !party.wiped && player.state !== "swim", water: this.options.water, strike: (foe: Enemy) => this.foeStrikes(foe) };
    for (const camp of this.camps) camp.step(dt, foeView);
    for (const each of this.fights) this.stepFight(each, dt, foeView.player, foeView.open);
    this.keepApart();
    this.enemyShots.step(dt, this.options.world, player.position, {
      hit: ({ damage, way }) => this.hurt(damage, way.x, way.z), safe: () => fighter.invulnerable, gone: ({ at }) => { this.events.push({ type: "burst", at: at.clone() }); },
    });
    if (this.wall.step(dt)) this.events.push({ type: "wall", what: "sink" });
    this.ward.left = Math.max(0, this.ward.left - dt);
    party.step(dt);
    this.calm = Math.max(0, this.calm - dt);
    this.mendRest = Math.max(0, this.mendRest - dt);
    this.stepStation(dt);
  }

  // --- Người chơi ---

  /** Còn bình và có người cần hồi. Không uống được thì báo vì sao. */
  private canDrink() {
    const hurt = this.party.members.some(({ hp, maxHp }) => hp > 0 && hp < maxHp);
    if (this.flasks > 0 && hurt) return true;
    this.events.push({ type: "flask", what: this.flasks > 0 ? "full" : "empty" });
    return false;
  }

  private readSwap(dt: number, input: CombatInput) {
    HERO_ACTIONS.forEach((action, index) => { if (input.takePress(action)) { this.wantSwap = index; this.wantSwapLeft = COMBAT.swapWait + 0.1; } });
    this.wantSwapLeft -= dt;
    if (this.wantSwap < 0) return;
    if (this.wantSwapLeft <= 0) { this.wantSwap = -1; return; }
    if (this.fighter.action === "ultimate" && this.fighter.busy) return;
    if (this.party.index === this.wantSwap) { this.wantSwap = -1; return; }
    if (this.party.swap(this.wantSwap)) { this.wantSwap = -1; this.enterField(); }
  }

  /** Người mới ra sân: giữ nguyên chỗ đứng, vận tốc, trạng thái leo và lượn. */
  private enterField() {
    const { safe } = this.fighter;
    this.fighter.reset(this.party.active.spec);
    this.fighter.safe = safe;
    this.player.drive = null;
    this.events.push({ type: "swap" });
  }

  /** Người chơi trúng đòn. (x, z) là hướng bị đẩy. sure: đang né vẫn trúng. */
  private hurt(damage: number, x: number, z: number, { sure = false, by }: { sure?: boolean; by?: Target } = {}): boolean {
    const { fighter, party, player } = this, at = player.position.clone();
    const rolling = fighter.action === "dodge" && fighter.safe <= 0;
    if ((fighter.invulnerable && !(sure && rolling)) || party.wiped) {
      if (fighter.action === "dodge") this.events.push({ type: "dodged", at });
      return false;
    }
    const guarded = sure ? 0 : this.block(x, z, by);
    if (guarded === 1) return false;
    damage = Math.max(1, Math.round(damage * (1 - guarded) * (this.ward.left > 0 ? 1 - this.ward.share : 1)));
    this.events.push({ type: "hurt", at, damage }, { type: "shake", power: COMBAT.shake.hurt });
    this.stop(FREEZE.hurt);
    this.calm = COMBAT.teamCalm;
    if (party.hurt(damage)) {
      this.events.push({ type: "down", name: party.active.spec.name });
      const next = party.nextAlive();
      if (next < 0) {
        fighter.start("down");
        this.targeting.target = null;
        this.wipeTime = 1e-3;
        this.events.push({ type: "wipe" });
        return true;
      }
      party.swap(next, true);
      this.enterField();
      fighter.safe = 1;
      return true;
    }
    // Đang leo hay lượn thì chỉ mất máu, không bị buông tay. Đang tung kỹ năng cũng vậy: đã trả hồi chiêu thì chiêu phải ra.
    if (guarded) fighter.safe = GUARD.rest;
    else if ((player.state === "ground" || player.state === "air") && fighter.action !== "skill") {
      this.way = { x, z };
      fighter.hurt();
      this.events.push({ type: "action", name: "hurt" });
    } else fighter.safe = HURT.safeAfter;
    return true;
  }

  /** Đang thủ thế: phần sát thương đỡ được. 1 là đỡ đúng lúc, không mất gì và địch khựng lại. (x, z) là hướng bị đẩy. */
  private block(x: number, z: number, by?: Target): number {
    const { fighter, player, party } = this, { guard } = party.active.spec;
    if (fighter.action !== "guard" || !guard) return 0;
    if (Math.abs(angleDelta(this.facing, Math.atan2(-x, -z))) > GUARD.angle) return 0;
    const at = player.position.clone(), perfect = fighter.time <= guard.parry;
    if (!perfect && !player.stamina.spend(guard.cost)) return 0;
    this.events.push({ type: "blocked", at, facing: this.facing, perfect });
    if (!perfect) return guard.cut;
    fighter.safe = GUARD.rest;
    party.charge(guard.energy);
    this.stop(FREEZE.reaction);
    this.events.push({ type: "shake", power: COMBAT.shake.hurt });
    if (by?.alive) by.hit(0, -x, -z, 2.5, { stagger: true, stun: guard.stun, daze: guard.stun });
    return 1;
  }

  private stepWipe(dt: number, view: number) {
    const { player, options } = this;
    this.wipeTime += dt;
    this.fighter.time += dt;
    this.way = { x: 0, z: 0 };
    this.steer();
    player.step(dt, IDLE, view);
    const foeView = { player: player.position.clone(), open: false, water: options.water, strike: () => {} };
    for (const camp of this.camps) camp.step(dt, foeView);
    for (const each of this.fights) this.stepFight(each, dt, foeView.player, false);
    this.enemyShots.clear();
    if (this.wipeTime < COMBAT.wipe.wait + COMBAT.wipe.dark) return;
    player.teleport(this.station.point, this.station.facing);
    player.stamina.refill();
    this.rest();
    this.hold = PLAYER.respawn.holdTime;
    options.onRevive?.();
  }

  private stepStation(dt: number) {
    const { position } = this.player, { roster } = this.party;
    const here = this.stations.find(({ point }) => Math.hypot(position.x - point.x, position.z - point.z) < COMBAT.station.radius && Math.abs(position.y - point.y) < 2) ?? null;
    if (here && here !== this.visiting) { this.station = here; this.events.push({ type: "station", station: here }); }
    this.visiting = here;
    if (here && !this.fight && this.flasks < COMBAT.flask.most) { this.flasks = COMBAT.flask.most; this.events.push({ type: "flask", what: "filled" }); }
    // Đang đánh trùm thì trạm không chữa, không cấp bình: chạy ra hồi máu rồi quay vào là mất hết ý nghĩa trận đánh.
    this.resting = here !== null && !this.fight && roster.some(member => member.hp < member.maxHp);
    if (this.resting) this.party.heal(COMBAT.station.heal * dt, true);
  }

  private foeStrikes(foe: Enemy) {
    const { spec, position, facing } = foe, { player } = this;
    this.events.push({ type: "strike", foe });
    if (spec.arc && inShape({ kind: "arc", ...spec.arc }, position, facing, player.position, PLAYER.body.radius)) {
      const dx = player.position.x - position.x, dz = player.position.z - position.z, far = Math.hypot(dx, dz) || 1;
      if (!this.wall.between(position, player.position)) this.hurt(spec.damage, dx / far, dz / far, { by: foe });
    }
    this.enemyShots.fire(foe, player.position);
  }

  // --- Trùm ---

  private stepFight(fight: Fight, dt: number, player: THREE.Vector3, open: boolean) {
    const { wall } = this, { boss } = fight;
    let smashed = false;
    fight.step(dt, {
      player, open,
      hurt: (damage, x, z, sure, from) => {
        // Tường gốm cản sóng lan, trừ sóng không né được. Đòn tay thì đập vỡ tường, tường đỡ thay người đứng sau. Cú húc thì tông vỡ rồi chạy tiếp.
        if (!sure && (from || fight.strikes) && wall.between(from ?? boss.position, player)) { if (!from) smashed = true; return false; }
        return this.hurt(damage, x, z, { sure, by: boss });
      },
      news: what => {
        if (what === "strike" && wall.live && fight.strikes?.(wall.at, 0.8)) smashed = true;
        this.events.push({ type: fight.id, what } as FightEvent);
        if (what === "wake") this.station = this.stations.find(({ id }) => id === fight.station) ?? this.station;
        if (fight.jolts.includes(what)) this.events.push({ type: "shake", power: COMBAT.shake.boss });
        if (what === "break" || what === "down") {
          this.enemyShots.clear();
          this.events.push({ type: "shake", power: COMBAT.shake.reaction });
        }
        if (what === "down") this.options.onFightWon?.(fight.id as FightId);
        if (what === "down" || what === "reset") this.targeting.target = null;
      },
    });
    if (wall.live && (smashed || (boss.active && wall.touches(boss.position, boss.spec.radius)))) { this.events.push({ type: "wall", what: "break" }); wall.clear(); }
  }

  /** Người chơi và địch không đứng chồng lên nhau: địch nhường chỗ, còn trùm thì người chơi phải nhường. */
  private keepApart() {
    const { position } = this.player, room = PLAYER.body.radius + 0.4;
    for (const { boss } of this.fights) {
      if (!boss.solid) continue;
      const dx = position.x - boss.position.x, dz = position.z - boss.position.z, far = Math.hypot(dx, dz) || 0.01, space = PLAYER.body.radius + boss.spec.radius;
      if (far < space && position.y - boss.position.y < boss.spec.height) this.player.nudge((dx / far) * (space - far), (dz / far) * (space - far));
    }
    for (const foe of this.near) {
      if (!foe.alive || foe.heavy || foe.airborne || Math.abs(foe.position.y - position.y) > 1.5) continue;
      const dx = foe.position.x - position.x, dz = foe.position.z - position.z, far = Math.hypot(dx, dz) || 0.01;
      if (far < room) foe.nudge((dx / far) * (room - far) * 0.5, (dz / far) * (room - far) * 0.5);
    }
  }

  // --- Dùng chung ---

  private settle() {
    this.player.settle();
    for (const camp of this.camps) if (camp.near) camp.settle();
    for (const fight of this.fights) fight.settle();
    this.arrows.settle();
    this.enemyShots.settle();
  }
}
