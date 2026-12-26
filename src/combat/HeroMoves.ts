import * as THREE from "three";
import type { Move } from "../data/characters";
import { ARROWS_MOST, COMBAT } from "../data/combat";
import type { Drive } from "../player/PlayerController";
import { Arrows, middle, type Arrow } from "./Arrows";
import { ClayWall } from "./ClayWall";
import type { LiveZone } from "./events";
import { Fighter, type ActionName } from "./Fighter";
import { inShape } from "./Hits";
import type { Target } from "./Target";
import { angleTo, Targeting } from "./Targeting";
import { Wounds } from "./Wounds";

const DOWN = new THREE.Vector3(0, -1, 0);
const origin = new THREE.Vector3(), segment = new THREE.Line3(), nearest = new THREE.Vector3(), sightRay = new THREE.Ray();
const { dodge: DODGE, guard: GUARD, aim: AIM, hurt: HURT } = COMBAT;

/** Lớp giữa của Combat: người chơi ra đòn thế nào. Chốt hướng, lao tới, dịch chuyển, bắn tên, đặt vùng phép và tường. */
export abstract class HeroMoves extends Wounds {
  readonly fighter = new Fighter(this.party.active.spec);
  readonly targeting = new Targeting();
  readonly arrows = new Arrows(ARROWS_MOST);
  readonly wall = new ClayWall(this.options.world);
  /** Cả đội đang nhận ít đi share phần sát thương. */
  readonly ward = { left: 0, share: 0 };
  /** Tia nhìn của camera, để tên bay đúng chỗ tâm chỉ. main.ts ghi mỗi khung hình. Trống thì bắn thẳng theo hướng nhìn. */
  sight: { from: THREE.Vector3; way: THREE.Vector3 } | null = null;
  /** Lần vung đòn nặng gần nhất, và những con đã bị nó làm nứt giáp. */
  protected readonly cracked = { serial: -1, foes: new Set<Target>() };
  protected readonly drive: Drive = { x: 0, z: 0, facing: null, holdJump: false };
  protected way = { x: 0, z: 1 };
  protected facing = 0;
  protected stepBack = false;

  /** Vừa bắt đầu một động tác: chốt hướng. */
  protected begin(moving: boolean, wx: number, wz: number) {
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
  protected steer(wx = 0, wz = 0, view = 0) {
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
  protected holdStance(wx: number, wz: number, view: number) {
    const { player, drive, targeting: { target } } = this, { position } = player, aiming = this.fighter.action === "aim", pace = aiming ? AIM.pace : GUARD.pace, far = Math.hypot(wx, wz);
    if (aiming) this.facing = target ? angleTo(position, target.position) : view + Math.PI;
    else { const foe = this.targeting.aim(this.near, position, this.facing, GUARD.assist); if (foe) this.facing = angleTo(position, foe.position); }
    this.way = far > 0.01 ? { x: wx / far, z: wz / far } : { x: 0, z: 0 };
    const speed = far > 0.01 && this.groundAhead() ? pace * Math.min(1, far) : 0;
    Object.assign(drive, { x: this.way.x * speed, z: this.way.z * speed, facing: this.facing, holdJump: true });
    player.drive = drive;
  }

  protected groundAhead() {
    const { position } = this.player, { ahead, down } = COMBAT.edge;
    origin.set(position.x + this.way.x * ahead, position.y + 0.7, position.z + this.way.z * ahead);
    return this.options.world.solidRay(origin, DOWN, down + 0.7) >= 0;
  }

  /** Một nhịp của đòn đánh chạm tới. */
  protected land(move: Move, name: ActionName, beat: number) {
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
  protected chip(foe: Target) {
    const { cracked, fighter: { serial } } = this;
    if (cracked.serial !== serial) { cracked.serial = serial; cracked.foes.clear(); }
    if (cracked.foes.has(foe)) return;
    cracked.foes.add(foe);
    this.crack(foe, COMBAT.heavyCrack);
  }

  protected landed({ energy, freeze, shake }: Move) {
    this.party.charge(energy);
    this.stop(freeze);
    this.events.push({ type: "shake", power: shake });
  }

  /** Dịch chuyển: ra sau lưng địch đang nhắm, không có ai thì lướt thẳng tới trước. */
  protected leap(reach: number) {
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
  protected flurry(move: Move, from: THREE.Vector3, beat: number) {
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
  protected loose(move: Move, name: ActionName) {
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
  protected sightPoint(out: THREE.Vector3) {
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

  protected stepArrows(dt: number) {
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

  protected pierce({ move, name, element, power }: Arrow, foe: Target, x: number, z: number, first = true) {
    if (move.weaken) this.weaken(foe, move.weaken, element);
    this.wound(foe, move.damage * power, element, x, z, move);
    if (name === "heavy" && power > 0.999) this.crack(foe, COMBAT.heavyCrack);
    if (first) this.landed(move);
  }

  protected cast(move: Move, from: THREE.Vector3) {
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
}
