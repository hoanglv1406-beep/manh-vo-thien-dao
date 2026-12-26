import * as THREE from "three";
import { seeded } from "../core/random";
import type { Element, ReactionSpec } from "../data/combat";
import { COMBAT } from "../data/combat";
import { CAMPS } from "../data/enemies";
import { Camp } from "../enemies/Camp";
import type { Enemy } from "../enemies/Enemy";
import type { Fight } from "../enemies/Fight";
import { FIGHTS } from "../enemies/fights";
import type { CombatEvent, CombatOptions, LiveZone } from "./events";
import { Party } from "./Party";
import type { Target } from "./Target";

const { freeze: FREEZE, pull: PULL } = COMBAT;

/** Lớp dưới cùng của Combat: ai đang có mặt, và mọi thứ xảy ra với địch khi trúng đòn: sát thương, phản ứng, vùng phép, cháy, nứt giáp. */
export abstract class Wounds {
  readonly party = new Party();
  readonly camps: Camp[];
  /** Địch của mọi trại, theo thứ tự trại. */
  foes: Enemy[] = [];
  /** Mọi trận trùm trên bản đồ. */
  readonly fights: readonly Fight[];
  readonly zones: LiveZone[] = [];
  /** Còn đang khựng hình bao nhiêu giây. */
  freeze = 0;
  protected events: CombatEvent[] = [];
  protected freezeRest = 0;
  protected near: Target[] = [];
  protected readonly random = seeded(91);
  /** Còn bao lâu phản ứng hồi máu mới có tác dụng lại. */
  protected mendRest = 0;

  constructor(protected readonly options: CombatOptions) {
    this.camps = (options.camps ?? CAMPS).map((spec, index) => new Camp(spec, options.world, options.ground, 7 + index));
    this.fights = (options.fights ?? []).map(id => FIGHTS[id](options.world, options.ground));
    for (const { guards } of this.fights) if (guards) this.camps.push(guards);
    this.recount();
  }

  get player() { return this.options.player; }
  /** Trận đang diễn ra. */
  get fight(): Fight | null { return this.fights.find(({ active }) => active) ?? null; }

  protected recount() { this.foes = this.camps.flatMap(camp => camp.foes); }

  protected crack(foe: Target, count: number) {
    if (foe.crack?.(count)) this.events.push({ type: "shell", foe, at: foe.position.clone() });
  }

  protected stop(seconds: number) {
    if (this.freezeRest <= 0) this.freeze = Math.min(FREEZE.max, Math.max(this.freeze, seconds));
  }

  protected mend(share: number) {
    const { active } = this.party, before = active.hp;
    this.party.heal(share);
    const amount = Math.round(active.hp - before);
    if (amount > 0) this.events.push({ type: "heal", at: this.player.position.clone(), amount });
  }

  protected wound(foe: Target, damage: number, element: Element, x: number, z: number, { push = 0, lift = 0, stagger = false, mark = false, quiet = false }: { push?: number; lift?: number; stagger?: boolean; mark?: boolean; quiet?: boolean }) {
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

  protected slain(foe: Target, at: THREE.Vector3) {
    this.events.push({ type: "slain", foe, at });
    // Địch do trùm gọi ra không tính, nếu không cứ kéo dài trận là cày được.
    const camp = this.camps.find(({ foes }) => (foes as Target[]).includes(foe));
    if (camp && !this.fights.some(({ guards }) => guards === camp)) this.options.onSlain?.(foe as Enemy);
  }

  /** Chỗ hiện tia lửa và số sát thương: thân to thì lấy phía mặt gần người chơi, nếu không sẽ chìm vào trong. */
  protected surface(foe: Target) {
    const at = foe.position.clone(), out = foe.spec.radius - 0.45;
    if (out <= 0) return at;
    const { position } = this.player, dx = position.x - at.x, dz = position.z - at.z, far = Math.hypot(dx, dz) || 1;
    at.x += (dx / far) * out;
    at.z += (dz / far) * out;
    return at;
  }

  /** Phản ứng nổ ra từ một con địch, cuốn theo mọi con đứng gần. */
  protected react(spec: ReactionSpec, source: Target) {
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

  protected stepZones(dt: number) {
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
  protected ignite(foe: Target, { damage, time, spread, hops }: { damage: number; time: number; spread: number; hops: number }) {
    const { burn } = foe;
    if (burn.left > 0 && burn.left * burn.damage > damage * time) return;
    Object.assign(burn, { left: time, time, damage, next: 0.5, spread, hops });
  }

  protected weaken(foe: Target, { more, time }: { more: number; time: number }, by: Element) {
    if (foe.weak.left <= 0 || more >= foe.weak.more) Object.assign(foe.weak, { left: time, more, by });
  }

  protected stepBurns(dt: number) {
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
}
