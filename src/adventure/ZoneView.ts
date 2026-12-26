import * as THREE from "three";
import type { CombatVfx } from "../combat/CombatVfx";
import type { PlayerController } from "../player/PlayerController";
import type { Adventure } from "./Adventure";
import type { AdventureEvent } from "./events";
import { buildFolk, moveFolk, type Actor } from "./folk";
import type { Progress } from "./Progress";
import { moveLid, PropRig } from "./propRig";
import { GOLD } from "./props";
import type { ZoneRules } from "./ZoneRules";
import { HIDDEN } from "../player/skeleton";
import { rand } from "../core/random";

/** Ai cũng lội được: địch chỉ cần chừng này. */
export interface Wader { readonly alive: boolean; readonly spec: { radius: number }; renderPosition(alpha: number, target: THREE.Vector3): THREE.Vector3 }

/** Một khung hình. dt = 0 khi tạm dừng. feet: chỗ vẽ người chơi. eye: camera. */
export interface ZoneFrame { dt: number; alpha: number; player: PlayerController; feet: THREE.Vector3; eye: THREE.Vector3; foes: readonly Wader[] }

/**
 * Phần hình động chung của một vùng: nắp rương, người, mảnh lõi, hạt sáng. Tất cả là một SkinnedMesh, nên bao nhiêu món cũng chỉ ba lệnh vẽ (thân, viền, bóng).
 * Vùng có món riêng thì kế thừa, gắn thêm vào rig rồi gọi finish.
 */
export class ZoneView {
  readonly group = new THREE.Group();
  protected readonly rig = new PropRig(this.group);
  protected time = 0;
  /** Nhịp sinh hạt: đúng ở khoảng mười khung mỗi giây. */
  protected tick = false;
  protected feet = new THREE.Vector3();
  private readonly lids: { bone: THREE.Bone; box: THREE.Object3D; open: number; size: number }[];
  /** size: cỡ người, Bé Nếp nhỏ hơn người lớn. */
  private readonly folk: (Actor & { size: number })[];
  private readonly shard: THREE.Bone;
  /** Mỗi người lệch nhịp thở với người khác. */
  private readonly offbeat: number;
  private sift: ((eye: THREE.Vector3) => void) | null = null;
  private emit = 0;

  constructor(protected readonly rules: ZoneRules, protected readonly adventure: Adventure, protected readonly progress: Progress, protected readonly vfx: CombatVfx) {
    const { rig, group } = this;
    group.name = `đồ ở vùng ${rules.content.id}`;
    this.offbeat = adventure.zones.indexOf(rules) * 3;
    this.lids = rules.chests.map(chest => { const bone = rig.chest(chest); return { bone, box: bone.parent!, open: 0, size: 1 }; });
    this.folk = rules.folk.map(({ id, at, turn }) => { const bones = buildFolk(id, rig.joint, rig.attach, group, at, turn); return { ...bones, turn, look: 0, size: bones.root.scale.x }; });
    this.shard = rig.shard(rules.shardAt);
  }

  /** Gộp mọi món đã gắn thành một mesh. Gọi đúng một lần, sau khi gắn xong. */
  finish(...args: Parameters<PropRig["finish"]>) { this.sift = this.rig.finish(...args); return this; }

  protected near(at: THREE.Vector3, reach = 26) { return at.distanceToSquared(this.feet) < reach * reach; }

  /** Hạt sáng lấp lánh quanh một món nhặt được. */
  protected glint({ x, y, z }: THREE.Vector3, wide: number, low: number, high: number, deep: number, size: number, life: number, rise: number) {
    this.vfx.puffs.add(x + rand(-wide, wide), y + rand(low, high), z + rand(-deep, deep), 0, rand(0.4, rise), 0, { size, life, kind: "spark", color: "#ffe08a", drag: 0.5 });
  }

  handle(event: AdventureEvent) {
    const { vfx, vfx: { puffs }, rules } = this;
    if (!("zone" in event) || event.zone !== rules.content.id) return;
    if (event.type === "chest") {
      const { at } = event;
      vfx.ring(at, 1.6, 0.6, GOLD);
      for (let i = 0; i < 26; i += 1) { const a = rand(0, Math.PI * 2), v = rand(0.4, 1.8); puffs.add(at.x, at.y + 0.5, at.z, Math.sin(a) * v, rand(2.2, 5), Math.cos(a) * v, { size: rand(0.06, 0.14), life: rand(0.7, 1.4), kind: "spark", color: i % 3 ? "#ffd76a" : "#fff6d8", gravity: 5, drag: 1.2, delay: rand(0.1, 0.4) }); }
    } else if (event.type === "shard") {
      const { at } = event;
      vfx.ring(at, 5, 1.1, "#7ff0dc");
      for (let i = 0; i < 44; i += 1) { const a = rand(0, Math.PI * 2), v = rand(0.5, 3.4); puffs.add(at.x, at.y + 1.3, at.z, Math.sin(a) * v, rand(0.5, 5), Math.cos(a) * v, { size: rand(0.07, 0.17), life: rand(0.9, 1.9), kind: "spark", color: i % 3 ? "#9ff7e6" : "#ffffff", drag: 1.1 }); }
    } else if (event.type === "solved") for (const at of rules.glowOf(event.puzzle)) {
      vfx.ring(at, 2.4, 0.9, "#c9fff2");
      for (let i = 0; i < 16; i += 1) puffs.add(at.x + rand(-0.8, 0.8), at.y + rand(0.2, 1.6), at.z + rand(-0.8, 0.8), 0, rand(1, 2.8), 0, { size: rand(0.06, 0.12), life: rand(0.8, 1.6), kind: "spark", color: i % 2 ? "#ffd76a" : "#c9fff2", drag: 0.6 });
    }
  }

  update({ dt, feet, eye }: ZoneFrame) {
    this.sift?.(eye);
    this.feet.copy(feet);
    const { rules, progress, adventure: { talk }, vfx: { puffs }, shard } = this, { shardAt } = rules, time = this.time += dt;
    this.emit += dt;
    const tick = this.tick = this.emit > 0.1;
    if (tick) this.emit = 0;

    rules.chests.forEach(({ spec, at }, index) => {
      const lid = this.lids[index], opened = progress.chests.has(spec.id), shown = rules.chestShown(index);
      moveLid(lid, opened, dt);
      lid.size = spec.after ? THREE.MathUtils.clamp(lid.size + (shown ? dt * 1.6 : -1), 0, 1) : 1;
      lid.box.scale.setScalar(Math.max(HIDDEN, lid.size));
      if (tick && shown && !opened && Math.random() < 0.4 && this.near(at, 18)) this.glint(at, 0.5, 0.3, 0.8, 0.4, 0.06, 1.1, 0.9);
    });

    this.folk.forEach((person, i) => {
      const { at, id } = rules.folk[i];
      moveFolk(person, id, this.offbeat + i, { at, feet, speaking: talk?.npc === id, beside: this.near(at, 5.5), time, dt });
      person.root.scale.setScalar(rules.here(i) ? person.size : HIDDEN);
    });

    const ripe = rules.shardReady;
    shard.scale.setScalar(ripe ? Math.min(1, shard.scale.x + dt * 1.5) : HIDDEN);
    shard.position.y = shardAt.y + 1.3 + Math.sin(time * 1.6) * 0.12;
    shard.rotation.y = time * 0.9;
    if (tick && ripe && this.near(shardAt, 40)) puffs.add(shardAt.x + rand(-0.7, 0.7), shardAt.y + rand(0.2, 1.8), shardAt.z + rand(-0.7, 0.7), 0, rand(0.6, 1.5), 0, { size: rand(0.05, 0.1), life: 1.3, kind: "spark", color: "#9ff7e6", drag: 0.4 });
  }
}
