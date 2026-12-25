import * as THREE from "three";
import { angleDelta, seeded } from "../core/random";
import type { Move, Shape, Zone } from "../data/characters";
import { ARROWS_MOST, COMBAT, type Element, type ReactionSpec } from "../data/combat";
import { HERO_ACTIONS, type CombatAction } from "../data/controls";
import { CAMPS, type CampSpec } from "../data/enemies";
import { PLAYER } from "../data/player";
import { Camp } from "../enemies/Camp";
import { BullDuel, type BullDuelNews } from "../enemies/BullDuel";
import { Duel, type DuelNews } from "../enemies/Duel";
import type { Fight } from "../enemies/Fight";
import type { Enemy } from "../enemies/Enemy";
import type { Drive, PlayerController, PlayerInput, WaterSource } from "../player/PlayerController";
import type { CollisionWorld } from "../world/Collision";
import { Arrows, middle, type Arrow } from "./Arrows";
import { ClayWall } from "./ClayWall";
import { Fighter, type ActionName } from "./Fighter";
import { inShape } from "./Hits";
import { Party } from "./Party";
import type { Target } from "./Target";
import { angleTo, Targeting } from "./Targeting";

export interface CombatInput extends PlayerInput {
  held(action: CombatAction): boolean;
  /** true đúng một lần cho mỗi lần bấm. */
  takePress(action: CombatAction): boolean;
}

export interface LiveZone { spec: Zone; at: THREE.Vector3; left: number; next: number; blinded: Set<Target> }
export interface Shot { live: boolean; at: THREE.Vector3; before: THREE.Vector3; way: THREE.Vector3; speed: number; radius: number; left: number; damage: number; dodged: boolean }

/** Việc vừa xảy ra, để hình ảnh và HUD đọc mỗi khung hình. */
export type CombatEvent =
  | { type: "action"; name: ActionName }
  | { type: "beat"; name: ActionName; beat: number; facing: number }
  /** dull: đòn vướng mai, chỉ lọt một phần. */
  | { type: "hit"; foe: Target; at: THREE.Vector3; damage: number; element: Element; heavy: boolean; quiet: boolean; dull?: boolean }
  /** Mai cua vừa vỡ. */
  | { type: "shell"; foe: Target; at: THREE.Vector3 }
  | { type: "reaction"; spec: ReactionSpec; at: THREE.Vector3 }
  /** Cháy Loang vừa lan từ con này sang con kia. */
  | { type: "spread"; from: THREE.Vector3; to: THREE.Vector3 }
  /** Tên rời dây cung; tên dừng lại; tên nổ sáng. */
  | { type: "loose"; at: THREE.Vector3; way: THREE.Vector3; power: number }
  | { type: "thud"; at: THREE.Vector3 }
  | { type: "flare"; at: THREE.Vector3; radius: number }
  /** Một nhát của Đêm Loang lên một con. */
  | { type: "cut"; at: THREE.Vector3; facing: number; beat: number }
  | { type: "blink"; from: THREE.Vector3; to: THREE.Vector3 }
  | { type: "blind"; foe: Target; at: THREE.Vector3 }
  /** Đỡ được một phần, hoặc đỡ đúng lúc nên không mất gì. */
  | { type: "blocked"; at: THREE.Vector3; facing: number; perfect: boolean }
  | { type: "wall"; what: "rise" | "sink" | "break" }
  | { type: "ward"; time: number }
  | { type: "slain"; foe: Target; at: THREE.Vector3 }
  | { type: "strike"; foe: Enemy }
  | { type: "burst"; at: THREE.Vector3 }
  | { type: "hurt"; at: THREE.Vector3; damage: number }
  | { type: "dodged"; at: THREE.Vector3 }
  | { type: "zone"; zone: LiveZone }
  | { type: "heal"; at: THREE.Vector3; amount: number }
  /** Bình máu: vừa uống xong, vừa được cấp đầy, hết bình, hoặc cả đội còn đầy máu nên không uống. */
  | { type: "flask"; what: "drunk" | "filled" | "empty" | "full" }
  | { type: "swap" }
  | { type: "down"; name: string }
  | { type: "wipe" }
  /** Vừa bước vào vùng của một trạm. */
  | { type: "station"; station: Station }
  /** Việc của trận trùm. */
  | { type: "duel"; what: DuelNews }
  /** Việc của trận Trâu Bùn. */
  | { type: "bull"; what: BullDuelNews }
  | { type: "shake"; power: number };

/** Trạm đèn lồng: đứng gần thì hồi máu, gục thì về đây. */
export interface Station { id?: string; point: THREE.Vector3; facing: number }

export interface Blow { element: Element; shape: Shape; from: THREE.Vector3; facing: number }

export interface CombatOptions {
  world: CollisionWorld;
  player: PlayerController;
  ground: (x: number, z: number) => number;
  station: Station;
  /** Mọi trạm trên bản đồ. Trống thì chỉ có station. */
  stations?: readonly Station[];
  camps?: readonly CampSpec[];
  /** Mỗi nhịp đòn chạm tới, dù có trúng địch hay không. Dùng cho đồ vật phản ứng với đòn đánh. */
  onBlow?: (blow: Blow) => void;
  /** Hồ sâu, để địch không bước xuống. */
  water?: WaterSource;
  /** Có trận trùm ở sân đền không. */
  boss?: boolean;
  /** Có trận Trâu Bùn ở Đầm Trâu Ngủ không. */
  bull?: boolean;
  /** Vừa hạ một con địch thường. */
  onSlain?: (foe: Enemy) => void;
  /** Vừa hạ trùm ở sân đền. */
  onBossDown?: () => void;
  /** Vừa thanh tẩy xong Trâu Bùn. */
  onBullDown?: () => void;
  /** Gục cả đội rồi hồi sinh xong ở trạm. */
  onRevive?: () => void;
}

const DOWN = new THREE.Vector3(0, -1, 0), CHEST = 0.95;
const origin = new THREE.Vector3(), segment = new THREE.Line3(), nearest = new THREE.Vector3(), sightRay = new THREE.Ray();
const { dodge: DODGE, guard: GUARD, aim: AIM, hurt: HURT, freeze: FREEZE, pull: PULL } = COMBAT;
const IDLE: PlayerInput = { x: 0, y: 0, jumpHeld: false, takeJumpPress: () => false };

/** Ghép người chơi, đội, địch, đạn và vùng phép. Chạy trong onStep, không đụng DOM hay hình ảnh. */
export class Combat {
  readonly party = new Party();
  readonly fighter = new Fighter(this.party.active.spec);
  readonly targeting = new Targeting();
  readonly stations: readonly Station[];
  /** Trạm ghé gần nhất: gục cả đội thì về đây. */
  station: Station;
  readonly camps: Camp[];
  /** Địch của mọi trại, theo thứ tự trại. */
  foes: Enemy[] = [];
  /** Trận trùm ở sân đền, và trận ở Đầm Trâu Ngủ. */
  readonly duel: Duel | null;
  readonly bull: BullDuel | null;
  readonly zones: LiveZone[] = [];
  readonly shots: Shot[] = Array.from({ length: 8 }, () => ({ live: false, at: new THREE.Vector3(), before: new THREE.Vector3(), way: new THREE.Vector3(), speed: 0, radius: 0, left: 0, damage: 0, dodged: false }));
  readonly arrows = new Arrows(ARROWS_MOST);
  readonly wall: ClayWall;
  /** Cả đội đang nhận ít đi share phần sát thương. */
  readonly ward = { left: 0, share: 0 };
  /** Tia nhìn của camera, để tên bay đúng chỗ tâm chỉ. main.ts ghi mỗi khung hình. Trống thì bắn thẳng theo hướng nhìn. */
  sight: { from: THREE.Vector3; way: THREE.Vector3 } | null = null;
  /** Còn đang khựng hình bao nhiêu giây. */
  freeze = 0;
  /** Đứng ở trạm và đang được hồi máu. */
  resting = false;
  /** Số bình máu đang mang. */
  flasks: number = COMBAT.flask.most;

  private events: CombatEvent[] = [];
  private freezeRest = 0;
  private near: Target[] = [];
  /** Lần vung đòn nặng gần nhất, và những con đã bị nó làm nứt giáp. */
  private readonly cracked = { serial: -1, foes: new Set<Target>() };
  private readonly drive: Drive = { x: 0, z: 0, facing: null, holdJump: false };
  private way = { x: 0, z: 1 };
  private facing = 0;
  private stepBack = false;
  private wipeTime = 0;
  private visiting: Station | null = null;
  private hold = 0;
  private wantSwap = -1;
  private wantSwapLeft = 0;
  private side = 0;
  private falls = 0;
  private readonly random = seeded(91);
  /** Bao lâu nữa mới coi là đã yên sau lần trúng đòn cuối. */
  private calm = 0;
  /** Còn bao lâu phản ứng hồi máu mới có tác dụng lại. */
  private mendRest = 0;

  constructor(private readonly options: CombatOptions) {
    this.camps = (options.camps ?? CAMPS).map((spec, index) => new Camp(spec, options.world, options.ground, 7 + index));
    this.wall = new ClayWall(options.world);
    this.duel = options.boss ? new Duel(options.world, options.ground) : null;
    this.bull = options.bull ? new BullDuel(options.world) : null;
    if (this.duel) this.camps.push(this.duel.guards);
    this.recount();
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
  private recount() { this.foes = this.camps.flatMap(camp => camp.foes); }

  /** Trạm đang đứng cạnh. */
  get visitingId() { return this.visiting?.id; }
  get player() { return this.options.player; }
  /** Cú né hiện tại là lùi lại, không phải lao tới. */
  get steppingBack() { return this.stepBack; }
  get frozen() { return this.freeze > 0; }
  /** Mọi trận trùm, và trận đang diễn ra. */
  get fights(): Fight[] { return [this.duel, this.bull].filter(each => each !== null); }
  get fight(): Fight | null { return this.duel?.active ? this.duel : this.bull?.active ? this.bull : null; }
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
    for (const shot of this.shots) shot.live = false;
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
    player.pace = this.bull?.pace ?? 1;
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
    this.stepDuel(dt, foeView.player, foeView.open);
    this.stepBull(dt, foeView.player, foeView.open);
    this.keepApart();
    this.stepShots(dt);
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

  /** Vừa bắt đầu một động tác: chốt hướng. */
  private begin(moving: boolean, wx: number, wz: number) {
    const { fighter, player } = this, { action } = fighter;
    if (!action) return;
    this.events.push({ type: "action", name: action });
    if (action === "dodge") {
      // Không bấm hướng thì lùi lại.
      this.stepBack = !moving;
      this.facing = moving ? Math.atan2(wx, wz) : player.facing;
      const back = moving ? 1 : -1;
      this.way = { x: Math.sin(this.facing) * back, z: Math.cos(this.facing) * back };
      return;
    }
    // Nhả tên thì bay theo tâm ngắm: hướng đã đặt từ lúc còn giương cung.
    if (!fighter.move || (action === "heavy" && this.party.active.spec.aim)) return;
    const wish = moving ? Math.atan2(wx, wz) : player.facing;
    const aim = this.targeting.aim(this.near, player.position, wish, this.party.active.spec.reach);
    this.facing = aim ? angleTo(player.position, aim.position) : wish;
  }

  /** Đặt vận tốc cho động tác đang làm. */
  private steer(wx = 0, wz = 0, view = 0) {
    const { fighter, player, drive } = this, { action, time, move } = fighter;
    if (!action || (player.state !== "ground" && player.state !== "air")) { player.drive = null; return; }
    let speed = 0;
    drive.facing = null;
    drive.holdJump = fighter.busy;
    if (fighter.holding) { this.holdStance(wx, wz, view); return; }
    if (move) {
      drive.facing = this.facing;
      this.way.x = Math.sin(this.facing);
      this.way.z = Math.cos(this.facing);
      if (time < move.windup + move.active) speed = move.lunge / (move.windup + move.active);
      // Giật lùi khi nhả tên mạnh: dò đất ở phía sau.
      if (speed < 0) { this.way.x *= -1; this.way.z *= -1; speed = -speed; }
      // Không lao xuyên qua địch đang đứng trước mặt.
      const { position } = player;
      if (speed > 0 && this.near.some(foe => foe.alive && inShape({ kind: "line", reach: 0.75, width: 0.5 }, position, this.facing, foe.position, foe.spec.radius))) speed = 0;
    } else if (action === "dodge") {
      speed = DODGE.speed * Math.max(0, 1 - (time / DODGE.time) ** 2);
      if (!this.stepBack) drive.facing = this.facing;
    } else if (action === "hurt") {
      speed = HURT.push * Math.max(0, 1 - time / HURT.time);
    }
    if (speed > 0 && player.state === "ground" && !this.groundAhead()) speed = 0;
    drive.x = this.way.x * speed;
    drive.z = this.way.z * speed;
    player.drive = drive;
  }

  /** Đang thủ hoặc giương cung: đi chậm, mặt vẫn hướng về địch hay tâm ngắm. */
  private holdStance(wx: number, wz: number, view: number) {
    const { player, drive, targeting: { target } } = this, { position } = player, aiming = this.fighter.action === "aim", pace = aiming ? AIM.pace : GUARD.pace, far = Math.hypot(wx, wz);
    if (aiming) this.facing = target ? angleTo(position, target.position) : view + Math.PI;
    else { const foe = this.targeting.aim(this.near, position, this.facing, GUARD.assist); if (foe) this.facing = angleTo(position, foe.position); }
    this.way = far > 0.01 ? { x: wx / far, z: wz / far } : { x: 0, z: 0 };
    const speed = far > 0.01 && this.groundAhead() ? pace * Math.min(1, far) : 0;
    Object.assign(drive, { x: this.way.x * speed, z: this.way.z * speed, facing: this.facing, holdJump: true });
    player.drive = drive;
  }

  private groundAhead() {
    const { position } = this.player, { ahead, down } = COMBAT.edge;
    origin.set(position.x + this.way.x * ahead, position.y + 0.7, position.z + this.way.z * ahead);
    return this.options.world.solidRay(origin, DOWN, down + 0.7) >= 0;
  }

  /** Một nhịp của đòn đánh chạm tới. */
  private land(move: Move, name: ActionName, beat: number) {
    const { player, party } = this, { spec } = party.active, start = player.position.clone();
    if (beat === 0 && move.blink) this.leap(move.blink);
    const from = player.position.clone();
    this.events.push({ type: "beat", name, beat, facing: this.facing });
    if (beat === 0) this.cast(move, move.blink ? start : from);
    if (move.arrow) { this.loose(move, name); return; }
    if (move.flurry) { this.flurry(move, from, beat); return; }
    if (move.damage > 0) this.options.onBlow?.({ element: spec.element, shape: move.shape, from, facing: this.facing });
    let struck = 0;
    for (const foe of this.near) {
      if (!foe.alive || move.damage <= 0 || !inShape(move.shape, from, this.facing, foe.position, foe.spec.radius)) continue;
      const dx = foe.position.x - from.x, dz = foe.position.z - from.z, far = Math.hypot(dx, dz) || 1;
      struck += 1;
      if (move.burn) this.ignite(foe, { ...move.burn, spread: 0, hops: 0 });
      this.wound(foe, move.damage, spec.element, dx / far, dz / far, move);
      if (name === "heavy") this.chip(foe);
    }
    if (struck) {
      this.landed(move);
    }
  }

  /** Đòn nặng làm nứt giáp, mỗi cú vung chỉ tính một lần cho mỗi con. */
  private chip(foe: Target) {
    const { cracked, fighter: { serial } } = this;
    if (cracked.serial !== serial) { cracked.serial = serial; cracked.foes.clear(); }
    if (cracked.foes.has(foe)) return;
    cracked.foes.add(foe);
    this.crack(foe, COMBAT.heavyCrack);
  }
  private crack(foe: Target, count: number) {
    if (foe.crack?.(count)) this.events.push({ type: "shell", foe, at: foe.position.clone() });
  }

  private landed({ energy, freeze, shake }: Move) {
    this.party.charge(energy);
    this.stop(freeze);
    this.events.push({ type: "shake", power: shake });
  }

  /** Dịch chuyển: ra sau lưng địch đang nhắm, không có ai thì lướt thẳng tới trước. */
  private leap(reach: number) {
    const { player } = this, from = player.position.clone(), foe = this.targeting.aim(this.near, from, this.facing, reach), to = from.clone();
    const away = foe ? Math.hypot(foe.position.x - from.x, foe.position.z - from.z) : 0, fence = this.fight?.fence;
    const inside = (at: { x: number; z: number }) => !fence || Math.hypot(at.x - fence.x, at.z - fence.z) <= fence.radius, held = inside(from);
    const go = (at: { x: number; z: number }, turn: number, far: number) => { to.x = at.x + Math.sin(turn) * far; to.z = at.z + Math.cos(turn) * far; return !held || inside(to); };
    if (foe && away < reach + foe.spec.radius) {
      // Sau lưng nó là ngoài sân thì vòng dần sang hai bên sườn, tới chỗ đầu tiên còn trong sân.
      const turn = angleTo(from, foe.position), far = foe.spec.radius + 1;
      for (let i = 0; i <= 24 && !go(foe.position, turn + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * (Math.PI / 12), far); i += 1);
    } else for (let far = reach; far > 0 && !go(from, this.facing, far); far -= 0.25);
    player.blink(to);
    if (foe) this.facing = angleTo(player.position, foe.position);
    player.facing = this.facing;
    player.settle();
    this.events.push({ type: "blink", from, to: player.position.clone() });
  }

  /** Mỗi nhịp một con, lần lượt từ gần ra xa. */
  private flurry(move: Move, from: THREE.Vector3, beat: number) {
    const far = (foe: Target) => foe.position.distanceToSquared(from);
    const foes = this.near.filter(foe => foe.alive && inShape(move.shape, from, 0, foe.position, foe.spec.radius)).sort((a, b) => far(a) - far(b)), foe = foes[beat % foes.length];
    if (!foe) return;
    const turn = angleTo(from, foe.position) + beat * 2.4;
    this.events.push({ type: "cut", at: foe.position.clone(), facing: turn, beat });
    this.wound(foe, move.damage, this.party.active.spec.element, Math.sin(turn), Math.cos(turn), move);
    this.landed(move);
  }

  // --- Tên ---

  /** Bắn: phát ngắm thì theo tâm chỉ, phát thường thì tự nhắm. */
  private loose(move: Move, name: ActionName) {
    const { player: { position }, party: { active: { spec } }, fighter, targeting } = this, from = position.clone().setY(position.y + AIM.height), to = new THREE.Vector3();
    const foe = name === "heavy" ? targeting.target : targeting.aim(this.near, position, this.facing, spec.reach);
    if (foe) middle(foe, to);
    else if (name === "heavy" && this.sight) this.sightPoint(to);
    else to.set(from.x + Math.sin(this.facing) * 20, from.y, from.z + Math.cos(this.facing) * 20);
    const weak = name === "heavy" && spec.aim ? spec.aim.weak : 1, power = weak + (1 - weak) * fighter.charge;
    // Chưa căng hết thì tên không đủ sức để lại dấu.
    this.arrows.fire(from, to, { move: fighter.charge < 1 ? { ...move, mark: false, stagger: false } : move, name, element: spec.element, power });
    this.events.push({ type: "loose", at: from, way: to.sub(from).normalize(), power });
  }

  /** Điểm mà tâm ngắm đang chỉ vào: con địch hoặc mặt cứng gần nhất, tính từ chỗ người chơi trở ra. */
  private sightPoint(out: THREE.Vector3) {
    const { from, way } = this.sight!, skip = Math.max(0, origin.copy(this.player.position).setY(this.player.position.y + AIM.height).sub(from).dot(way));
    sightRay.origin.copy(from).addScaledVector(way, skip);
    sightRay.direction.copy(way);
    const solid = this.wall.ignore(() => this.options.world.solidRay(sightRay.origin, way, AIM.reach));
    let far = solid < 0 ? AIM.reach : solid;
    for (const foe of this.near) {
      if (!foe.alive) continue;
      segment.start.copy(foe.position).y += 0.2;
      segment.end.copy(foe.position).y += foe.spec.height;
      const off = Math.sqrt(sightRay.distanceSqToSegment(segment.start, segment.end, nearest)), along = nearest.distanceTo(sightRay.origin);
      if (off < foe.spec.radius + 0.12 && along < far) far = along;
    }
    return out.copy(sightRay.origin).addScaledVector(way, far);
  }

  private stepArrows(dt: number) {
    this.wall.ignore(() => this.arrows.step(dt, this.options.world, this.near, {
      hit: (arrow, foe) => { if (!arrow.move.arrow!.burst) this.pierce(arrow, foe, arrow.way.x, arrow.way.z); },
      end: arrow => {
        const { burst } = arrow.move.arrow!;
        this.events.push(burst ? { type: "flare", at: arrow.at.clone(), radius: burst } : { type: "thud", at: arrow.at.clone() });
        if (!burst) return;
        let struck = 0;
        for (const foe of [...this.near]) {
          if (!foe.alive || middle(foe, nearest).distanceTo(arrow.at) > burst + foe.spec.radius) continue;
          const dx = foe.position.x - arrow.at.x, dz = foe.position.z - arrow.at.z, far = Math.hypot(dx, dz) || 1;
          struck += 1;
          this.pierce(arrow, foe, dx / far, dz / far, struck === 1);
        }
      },
    }));
  }

  private pierce({ move, name, element, power }: Arrow, foe: Target, x: number, z: number, first = true) {
    if (move.weaken) this.weaken(foe, move.weaken, element);
    this.wound(foe, move.damage * power, element, x, z, move);
    if (name === "heavy" && power > 0.999) this.crack(foe, COMBAT.heavyCrack);
    if (first) this.landed(move);
  }

  private cast(move: Move, from: THREE.Vector3) {
    const { party } = this;
    if (move.heal) this.mend(move.heal);
    if (move.ward) { Object.assign(this.ward, { left: move.ward.time, share: move.ward.share }); this.events.push({ type: "ward", time: move.ward.time }); }
    if (move.wall) {
      const at = from.clone().addScaledVector(origin.set(Math.sin(this.facing), 0, Math.cos(this.facing)), move.wall.ahead);
      this.wall.clear();
      const down = this.options.world.solidRay(origin.set(at.x, at.y + 1.6, at.z), DOWN, 3.4);
      if (down >= 0) at.y += 1.6 - down;
      this.wall.raise(at, this.facing, move.wall);
      this.events.push({ type: "wall", what: "rise" });
    }
    if (!move.zone) return;
    if (!move.damage) party.charge(move.energy);
    const at = from.clone(), ahead = move.zoneAhead ?? 0;
    if (ahead > 0) {
      const aim = this.targeting.aim(this.near, at, this.facing, party.active.spec.reach);
      if (aim && Math.hypot(aim.position.x - at.x, aim.position.z - at.z) < ahead + 4) at.copy(aim.position);
      else at.addScaledVector(origin.set(Math.sin(this.facing), 0, Math.cos(this.facing)), ahead);
    }
    const zone: LiveZone = { spec: move.zone, at, left: move.zone.time, next: 0, blinded: new Set() };
    this.zones.push(zone);
    this.events.push({ type: "zone", zone });
  }

  private mend(share: number) {
    const { active } = this.party, before = active.hp;
    this.party.heal(share);
    const amount = Math.round(active.hp - before);
    if (amount > 0) this.events.push({ type: "heal", at: this.player.position.clone(), amount });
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
    this.stepDuel(dt, foeView.player, false);
    this.stepBull(dt, foeView.player, false);
    for (const shot of this.shots) shot.live = false;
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

  // --- Địch ---

  private wound(foe: Target, damage: number, element: Element, x: number, z: number, { push = 0, lift = 0, stagger = false, mark = false, quiet = false }: { push?: number; lift?: number; stagger?: boolean; mark?: boolean; quiet?: boolean }) {
    const through = foe.through?.(x, z) ?? 1, armor = (foe.armor ?? 1) * through, dull = through < 1;
    if (armor <= 0) return;
    // Vướng mai thì không hất, không khựng được.
    if (dull) { push *= 0.3; lift = 0; stagger = false; }
    const amount = Math.round(damage * armor * (foe.weak.left > 0 ? 1 + foe.weak.more : 1) * (0.94 + this.random() * 0.12)), at = this.surface(foe);
    const slain = foe.hit(amount, x, z, push, { lift, stagger, quiet });
    this.events.push({ type: "hit", foe, at, damage: amount, element, heavy: stagger, quiet, dull });
    if (slain) this.slain(foe, at);
    const reaction = mark ? foe.marks.apply(element) : null;
    if (reaction) this.react(reaction, foe);
  }

  private slain(foe: Target, at: THREE.Vector3) {
    this.events.push({ type: "slain", foe, at });
    // Địch do trùm gọi ra không tính, nếu không cứ kéo dài trận là cày được.
    const camp = this.camps.find(({ foes }) => (foes as Target[]).includes(foe));
    if (camp && camp !== this.duel?.guards) this.options.onSlain?.(foe as Enemy);
  }

  /** Chỗ hiện tia lửa và số sát thương: thân to thì lấy phía mặt gần người chơi, nếu không sẽ chìm vào trong. */
  private surface(foe: Target) {
    const at = foe.position.clone(), out = foe.spec.radius - 0.45;
    if (out <= 0) return at;
    const { position } = this.player, dx = position.x - at.x, dz = position.z - at.z, far = Math.hypot(dx, dz) || 1;
    at.x += (dx / far) * out;
    at.z += (dz / far) * out;
    return at;
  }

  /** Phản ứng nổ ra từ một con địch, cuốn theo mọi con đứng gần. */
  private react(spec: ReactionSpec, source: Target) {
    const at = source.position.clone(), { position } = this.player;
    this.events.push({ type: "reaction", spec, at }, { type: "shake", power: COMBAT.shake.reaction });
    this.stop(FREEZE.reaction);
    this.party.charge(spec.energy);
    if (spec.heal && this.mendRest <= 0) { this.mendRest = spec.heal.every; this.mend(spec.heal.share); }
    for (const foe of this.near) {
      const from = foe === source ? position : at;
      if (foe !== source && (!foe.alive || foe.position.distanceTo(at) > spec.radius + foe.spec.radius)) continue;
      foe.marks.clear(spec.rest);
      if (!foe.alive) continue;
      const dx = foe.position.x - from.x, dz = foe.position.z - from.z, far = Math.hypot(dx, dz) || 1;
      // Giáp trùm tính theo lúc trước vết nứt này; mai cua thì vỡ rồi mới tới sát thương.
      const worn = foe.armor ?? 1;
      if (spec.crack && worn > 0) this.crack(foe, spec.crack);
      const armor = worn * (foe.through?.(dx / far, dz / far) ?? 1), amount = Math.round(spec.damage * this.party.power * armor * (foe.weak.left > 0 ? 1 + foe.weak.more : 1));
      if (armor <= 0) continue;

      if (spec.weaken) this.weaken(foe, spec.weaken, spec.element);
      if (spec.burn) this.ignite(foe, { ...spec.burn, damage: spec.burn.damage * this.party.power });
      // Kéo: đà vừa đủ để trượt tới sát tâm rồi dừng. Con ở tâm thì đứng nguyên.
      const push = spec.pull ? (foe === source ? 0 : -Math.max(0, far - PULL.near) * PULL.speed) : spec.push;
      const slain = foe.hit(amount, dx / far, dz / far, push, { lift: spec.lift, stagger: true, stun: spec.stun, daze: spec.daze });
      this.events.push({ type: "hit", foe, at: this.surface(foe), damage: amount, element: spec.element, heavy: true, quiet: false });
      if (slain) this.slain(foe, foe.position.clone());
    }
  }

  private stepZones(dt: number) {
    for (const foe of this.near) foe.slow = 0;
    for (let i = this.zones.length - 1; i >= 0; i -= 1) {
      const zone = this.zones[i], { spec, at } = zone, inside = (spot: THREE.Vector3) => Math.hypot(spot.x - at.x, spot.z - at.z) < spec.radius && Math.abs(spot.y - at.y) < 2.4;
      zone.left -= dt;
      zone.next -= dt;
      const tick = zone.next <= 0;
      if (tick) zone.next += spec.every;
      for (const foe of [...this.near]) {
        if (!foe.alive || !inside(foe.position)) continue;
        if (spec.blind && !zone.blinded.has(foe)) {
          zone.blinded.add(foe);
          foe.blind = Math.max(foe.blind, spec.blind);
          this.events.push({ type: "blind", foe, at: foe.position.clone() });
        }
        foe.slow = Math.max(foe.slow, spec.slow);
        if (tick) this.wound(foe, spec.damage, spec.element, 0, 0, { mark: true, quiet: true });
      }
      if (tick && spec.heal && inside(this.player.position)) this.mend(spec.heal);
      if (zone.left <= 0) this.zones.splice(i, 1);
    }
  }

  /** Đang cháy mạnh hơn thì giữ ngọn lửa cũ. */
  private ignite(foe: Target, { damage, time, spread, hops }: { damage: number; time: number; spread: number; hops: number }) {
    const { burn } = foe;
    if (burn.left > 0 && burn.left * burn.damage > damage * time) return;
    Object.assign(burn, { left: time, time, damage, next: 0.5, spread, hops });
  }

  private weaken(foe: Target, { more, time }: { more: number; time: number }, by: Element) {
    if (foe.weak.left <= 0 || more >= foe.weak.more) Object.assign(foe.weak, { left: time, more, by });
  }

  private stepBurns(dt: number) {
    for (const foe of this.near) foe.weak.left = Math.max(0, foe.weak.left - dt);
    for (const foe of this.near) {
      const { burn } = foe;
      if (!foe.alive || burn.left <= 0) continue;
      burn.left -= dt;
      burn.next -= dt;
      if (burn.next > 0) continue;
      burn.next += 0.5;
      // Lửa bò sang con đứng gần. Mỗi ngọn chỉ lan một lần, con nhận được lan tiếp ít hơn một lượt.
      const { hops } = burn;
      if (hops > 0) {
        for (const other of this.near) {
          if (other === foe || !other.alive || (other.burn.left > 0 && other.burn.spread > 0) || other.position.distanceTo(foe.position) > burn.spread + other.spec.radius) continue;
          this.ignite(other, { damage: burn.damage, time: burn.time, spread: burn.spread, hops: hops - 1 });
          this.events.push({ type: "spread", from: foe.position.clone(), to: other.position.clone() });
          burn.hops = 0;
        }
      }
      this.wound(foe, burn.damage / 2, "ember", 0, 0, { quiet: true });
    }
  }

  private foeStrikes(foe: Enemy) {
    const { spec, position, facing } = foe, { player } = this;
    this.events.push({ type: "strike", foe });
    if (spec.arc && inShape({ kind: "arc", ...spec.arc }, position, facing, player.position, PLAYER.body.radius)) {
      const dx = player.position.x - position.x, dz = player.position.z - position.z, far = Math.hypot(dx, dz) || 1;
      if (!this.wall.between(position, player.position)) this.hurt(spec.damage, dx / far, dz / far, { by: foe });
    }
    const shot = spec.shot && this.shots.find(each => !each.live);
    if (!shot || !spec.shot) return;
    const target = player.position, flat = Math.hypot(target.x - position.x, target.z - position.z);
    shot.live = true;
    shot.dodged = false;
    shot.at.set(position.x + Math.sin(facing) * 0.6, position.y + spec.shot.height, position.z + Math.cos(facing) * 0.6);
    shot.before.copy(shot.at);
    // Hướng ngang đã chốt từ lúc báo hiệu, chỉ độ cao là ngắm theo người chơi.
    shot.way.set(Math.sin(facing), (target.y + CHEST - shot.at.y) / Math.max(1, flat), Math.cos(facing)).normalize();
    Object.assign(shot, { speed: spec.shot.speed, radius: spec.shot.radius, left: spec.shot.life, damage: spec.damage });
  }

  private stepShots(dt: number) {
    const { position } = this.player, { body } = PLAYER;
    segment.start.set(position.x, position.y + 0.3, position.z);
    segment.end.set(position.x, position.y + body.height - 0.2, position.z);
    for (const shot of this.shots) {
      if (!shot.live) continue;
      shot.before.copy(shot.at);
      shot.left -= dt;
      const far = shot.speed * dt, wall = this.options.world.solidRay(shot.at, shot.way, far + shot.radius);
      shot.at.addScaledVector(shot.way, far);
      segment.closestPointToPoint(shot.at, true, nearest);
      let gone = shot.left <= 0 || wall >= 0;
      if (nearest.distanceTo(shot.at) < shot.radius + body.radius && !shot.dodged) {
        const dodging = this.fighter.invulnerable;
        if (this.hurt(shot.damage, shot.way.x, shot.way.z)) gone = true; else shot.dodged = dodging;
      }
      if (!gone) continue;
      shot.live = false;
      this.events.push({ type: "burst", at: shot.at.clone() });
    }
  }

  // --- Trùm ---

  private stepDuel(dt: number, player: THREE.Vector3, open: boolean) {
    const { duel, wall } = this;
    if (!duel) return;
    const { boss } = duel;
    /** Đòn tay của trùm đập vỡ tường gốm; tường đỡ thay người đứng sau. Sóng chuông thì chạy qua. */
    let smashed = false;
    duel.step(dt, {
      player, open,
      hurt: (damage, x, z, sure) => {
        if (!sure && wall.between(boss.position, player)) { smashed = true; return false; }
        return this.hurt(damage, x, z, { sure, by: boss });
      },
      news: what => {
        if (what === "strike" && boss.move !== "wave" && wall.live && boss.reaches(wall.at, 0.8)) smashed = true;
        this.events.push({ type: "duel", what });
        if (what === "wake") this.station = this.stations.find(({ id }) => id === duel.station) ?? this.station;
        if (what === "strike") this.events.push({ type: "shake", power: COMBAT.shake.boss });
        if (what === "break" || what === "down") {
          for (const shot of this.shots) shot.live = false;
          this.events.push({ type: "shake", power: COMBAT.shake.reaction });
        }
        if (what === "down") this.options.onBossDown?.();
        if (what === "reset") this.targeting.target = null;
      },
    });
    if (smashed || (boss.active && wall.touches(boss.position, boss.spec.radius))) {
      if (wall.live) this.events.push({ type: "wall", what: "break" });
      wall.clear();
    }
  }

  private stepBull(dt: number, player: THREE.Vector3, open: boolean) {
    const { bull, wall } = this;
    if (!bull) return;
    const { boss } = bull;
    bull.step(dt, {
      player, open,
      hurt: (damage, x, z, sure, from) => {
        // Tường gốm cản được sóng bùn, còn cú húc thì tông vỡ tường rồi chạy tiếp.
        if (from && wall.between(from, player)) return false;
        return this.hurt(damage, x, z, { sure, by: boss });
      },
      news: what => {
        this.events.push({ type: "bull", what });
        if (what === "wake") this.station = this.stations.find(({ id }) => id === bull.station) ?? this.station;
        if (what === "stomp" || what === "pillar") this.events.push({ type: "shake", power: COMBAT.shake.boss });
        if (what === "break" || what === "down") this.events.push({ type: "shake", power: COMBAT.shake.reaction });
        if (what === "down") this.options.onBullDown?.();
        if (what === "down" || what === "reset") this.targeting.target = null;
      },
    });
    if (boss.active && wall.live && wall.touches(boss.position, boss.spec.radius)) { this.events.push({ type: "wall", what: "break" }); wall.clear(); }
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

  private stop(seconds: number) {
    if (this.freezeRest <= 0) this.freeze = Math.min(FREEZE.max, Math.max(this.freeze, seconds));
  }

  private settle() {
    this.player.settle();
    for (const camp of this.camps) if (camp.near) camp.settle();
    for (const fight of this.fights) fight.settle();
    this.arrows.settle();
    for (const shot of this.shots) shot.before.copy(shot.at);
  }
}
