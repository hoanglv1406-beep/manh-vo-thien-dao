import * as THREE from "three";
import type { CombatVfx } from "../combat/CombatVfx";
import { CRANK, LAKE, LAKES, RAFT, TIERS, WHEELS } from "../data/terraces";
import { COLORS } from "../data/world";
import type { Part } from "../player/HeroRig";
import { PLAYER } from "../data/player";
import type { PlayerController } from "../player/PlayerController";
import { edgeAt, outward, rad, spot, terraceGround, tierY } from "../world/terraces/shape";
import type { Adventure, AdventureEvent } from "./Adventure";
import type { Progress } from "./Progress";
import { PropRig } from "./propRig";
import { GOLD } from "./props";

const HIDDEN = 1e-4, HINT_REACH = 26, rand = (low: number, high: number) => low + Math.random() * (high - low);
const FOAM = "#f4fffb";

/** Phần động của Ruộng Bậc Thang: tay quay, thước nước, bè, đồ nhặt, bọt nước. Một SkinnedMesh. */
export class FieldsView {
  readonly group = new THREE.Group();
  private readonly cranks: { wheel: THREE.Bone; float: THREE.Bone; base: number }[];
  private readonly raft: THREE.Bone;
  private readonly stone: THREE.Bone;
  private readonly timber: THREE.Bone;
  private readonly sift: (eye: THREE.Vector3) => void;
  private readonly at = new THREE.Vector3();
  private time = 0;
  private emit = 0;
  private wasSwimming = false;

  constructor(private readonly adventure: Adventure, private readonly progress: Progress, private readonly vfx: CombatVfx) {
    this.group.name = "đồ ở ruộng";
    const { fields } = adventure, rig = new PropRig(this.group), { joint, attach } = rig, { cranks, raft } = fields;
    const crankTurns = [0, 1, 2].map(i => { const { x, z } = cranks[i]; return Math.atan2(x, z - 188); });

    this.cranks = cranks.map((at, i) => {
      const frame = joint(this.group, at.x, at.y, at.z, crankTurns[i]), wheel = joint(frame, 0, CRANK.height - 0.12, 0.2), float = joint(frame, 0.95, 0, 0);
      attach(wheel, [
        [new THREE.TorusGeometry(0.4, 0.045, 5, 14), COLORS.woodLight], [new THREE.CylinderGeometry(0.07, 0.07, 0.3, 7).rotateX(Math.PI / 2).translate(0, 0, -0.05), COLORS.woodDark],
        ...[0, 1, 2].map(k => [new THREE.BoxGeometry(1, 0.05, 0.05).rotateZ((k * Math.PI) / 3), COLORS.wood] as Part),
        ...[0, 1, 2, 3, 4, 5].map(k => [new THREE.CylinderGeometry(0.03, 0.03, 0.16, 5).rotateX(Math.PI / 2).translate(Math.cos((k * Math.PI) / 3) * 0.47, Math.sin((k * Math.PI) / 3) * 0.47, 0.03), COLORS.cloth[1]] as Part),
      ]);
      attach(float, [[new THREE.TorusGeometry(0.1, 0.06, 5, 10).rotateX(Math.PI / 2), "#3f9fc4"], [new THREE.BoxGeometry(0.3, 0.05, 0.12), "#3f9fc4"]]);
      return { wheel, float, base: at.y };
    });

    // Bè: thân tre bó dây, cọc cắm cờ lụa
    this.raft = joint(this.group, raft.at.x, raft.at.y, raft.at.z, raft.turn);
    const { long, wide } = RAFT, logs = 8, parts: Part[] = [];
    for (let i = 0; i < logs; i += 1) parts.push([new THREE.CylinderGeometry(0.125, 0.125, long + (i % 2) * 0.14, 7).rotateZ(Math.PI / 2).translate(0, -0.13, -wide / 2 + (wide * (i + 0.5)) / logs), i % 3 ? COLORS.bamboo : "#a3c45c"]);
    for (const x of [-0.85, 0, 0.85]) parts.push([new THREE.BoxGeometry(0.12, 0.1, wide + 0.06).translate(x, -0.27, 0), COLORS.woodDark], [new THREE.BoxGeometry(0.09, 0.03, wide + 0.02).translate(x, 0.005, 0), COLORS.rope]);
    parts.push([new THREE.CylinderGeometry(0.035, 0.035, 1.7, 5).translate(-long / 2 + 0.2, 0.75, -wide / 2 + 0.2), COLORS.woodDark], [new THREE.BoxGeometry(0.42, 0.26, 0.02).translate(-long / 2 + 0.42, 1.42, -wide / 2 + 0.2), COLORS.cloth[0]]);
    attach(this.raft, parts);

    const { stoneAt, timberAt } = fields;
    this.stone = joint(this.group, stoneAt.x, stoneAt.y + 0.27, stoneAt.z, outward(-33));
    attach(this.stone, [
      [new THREE.BoxGeometry(0.5, 0.34, 0.42).rotateY(0.12).translate(-0.28, 0.17, -0.26), COLORS.rock[2]], [new THREE.BoxGeometry(0.48, 0.32, 0.4).rotateY(-0.15).translate(0.28, 0.16, -0.24), COLORS.rock[0]],
      [new THREE.BoxGeometry(0.5, 0.3, 0.4).rotateY(0.3).translate(0, 0.48, -0.25), COLORS.rock[2]], [new THREE.BoxGeometry(0.54, 0.05, 0.44).rotateY(0.3).translate(0, 0.48, -0.25), GOLD],
    ]);
    this.timber = joint(this.group, timberAt.x, timberAt.y, timberAt.z, outward(46));
    attach(this.timber, [
      ...[-0.22, 0.22].map(z => [new THREE.CylinderGeometry(0.2, 0.21, 1.6, 9).rotateZ(Math.PI / 2).translate(0, 0.2, z), "#7a4630"] as Part), [new THREE.CylinderGeometry(0.19, 0.2, 1.5, 9).rotateZ(Math.PI / 2).translate(0, 0.54, 0), "#8d5338"],
      ...[-0.5, 0.5].map(x => [new THREE.TorusGeometry(0.42, 0.035, 5, 12).scale(1, 0.82, 1).rotateY(Math.PI / 2).translate(x, 0.32, 0), GOLD] as Part),
    ]);
    this.sift = rig.finish();
  }

  handle(event: AdventureEvent) {
    const { puffs } = this.vfx, { fields } = this.adventure;
    if (event.type === "raft") { const { at } = fields.raft; this.splash(at.x, at.y - 0.2, at.z, 14, 1.4); }
    if (event.type !== "solved") return;
    const spots = event.puzzle === "bac-nuoc" ? [fields.stoneAt] : event.puzzle === "be-tre" ? [fields.timberAt] : event.puzzle === "ba-guong" ? WHEELS.slice(0, 3).map(({ angle, out }) => { const { x, z } = spot(angle, out); return new THREE.Vector3(x, terraceGround(x, z) + 1, z); }) : [];
    for (const at of spots) {
      this.vfx.ring(at, 2.4, 0.9, "#c9fff2");
      for (let i = 0; i < 16; i += 1) puffs.add(at.x + rand(-0.8, 0.8), at.y + rand(0.2, 1.6), at.z + rand(-0.8, 0.8), 0, rand(1, 2.8), 0, { size: rand(0.06, 0.12), life: rand(0.8, 1.6), kind: "spark", color: i % 2 ? "#ffd76a" : "#c9fff2", drag: 0.6 });
    }
  }

  private splash(x: number, y: number, z: number, count: number, wide: number) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, Math.PI * 2), v = rand(0.4, 1.6) * wide; this.vfx.puffs.add(x + Math.sin(a) * 0.3, y, z + Math.cos(a) * 0.3, Math.sin(a) * v, rand(1, 3), Math.cos(a) * v, { size: rand(0.07, 0.16), life: rand(0.4, 0.8), color: FOAM, gravity: 8, drag: 0.8 }); }
  }

  /** dt = 0 khi tạm dừng. feet: chỗ vẽ người chơi. eye: camera. */
  update(dt: number, alpha: number, player: PlayerController, feet: THREE.Vector3, eye: THREE.Vector3) {
    this.sift(eye);
    const { adventure: { fields }, progress, vfx: { puffs }, at } = this, { water, raft } = fields, time = this.time += dt;
    this.emit += dt;
    const tick = this.emit > 0.1;
    if (tick) this.emit = 0;
    const near = (spot: THREE.Vector3, reach = HINT_REACH) => spot.distanceToSquared(feet) < reach * reach;

    this.cranks.forEach(({ wheel, float }, i) => {
      const share = (water.level(i) - LAKE.low) / (LAKE.high - LAKE.low);
      // Bánh xe quay theo mực nước, nên dâng thì quay xuôi, hạ thì quay ngược.
      wheel.rotation.z = share * Math.PI * 5;
      float.position.y = 0.35 + share * 1.25;
      if (!tick || water.still(i) || !near(fields.cranks[i], 60)) return;
      // Nước đang đổi: sủi bọt quanh mép hồ
      const { angle, out, wide, deep, tier } = LAKES[i], t = rand(0, Math.PI * 2), edge = 0.86, { x, z } = spot(angle + ((wide * edge) / out) * (180 / Math.PI) * Math.cos(t), out + deep * edge * Math.sin(t));
      puffs.add(x, tierY(tier) + water.level(i) + 0.05, z, 0, rand(0.2, 0.7), 0, { size: rand(0.16, 0.34), life: rand(0.6, 1.1), color: FOAM, alpha: 0.7, drag: 1 });
    });

    at.lerpVectors(raft.before, raft.at, alpha);
    const bob = raft.afloat ? 1 : 0;
    this.raft.position.set(at.x, at.y + Math.sin(time * 1.6) * 0.018 * bob, at.z);
    this.raft.rotation.set(Math.sin(time * 1.1) * 0.012 * bob, raft.turn, Math.sin(time * 1.4 + 1) * 0.014 * bob);
    if (tick && raft.before.distanceToSquared(raft.at) > 1e-5) this.splash(at.x, at.y - RAFT.above, at.z, 2, 0.9);

    for (const [bone, puzzle] of [[this.stone, "bac-nuoc"], [this.timber, "be-tre"]] as const) {
      const taken = progress.puzzles.has(puzzle);
      bone.scale.setScalar(taken ? Math.max(HIDDEN, bone.scale.x - dt * 3) : 1);
      const spot = puzzle === "bac-nuoc" ? fields.stoneAt : fields.timberAt;
      // Đồ còn trong hang ngập nước thì không lóe sáng lên trên mặt nước
      const seen = puzzle === "be-tre" || (water.surface(spot.x, spot.z) ?? 0) < spot.y + 1;
      if (tick && !taken && seen && Math.random() < 0.5 && near(spot, 34)) puffs.add(spot.x + rand(-0.7, 0.7), spot.y + rand(0.3, 1.1), spot.z + rand(-0.6, 0.6), 0, rand(0.4, 1), 0, { size: 0.07, life: 1.2, kind: "spark", color: "#ffe08a", drag: 0.5 });
    }
    // Nước cao mà có hang bên dưới: bọt khí lăn tăn trên cửa hang
    if (tick && !progress.puzzles.has("bac-nuoc") && water.level(0) > -0.6 && near(fields.stoneAt, 40)) {
      const { x, z } = spot(-33 + rand(-1.2, 1.2), edgeAt(3, rad(-33)) + TIERS.riser + 3.6);
      puffs.add(x, tierY(2) + water.level(0) + 0.04, z, 0, rand(0.1, 0.35), 0, { size: rand(0.06, 0.13), life: 0.8, color: FOAM, drag: 1 });
    }

    const swimming = player.state === "swim";
    if (swimming !== this.wasSwimming) { if (dt > 0) this.splash(feet.x, feet.y + (swimming ? PLAYER.swim.float : 0.3), feet.z, swimming ? 16 : 7, 1); this.wasSwimming = swimming; }
    if (swimming && tick) {
      const pace = Math.hypot(player.velocity.x, player.velocity.z), y = feet.y + PLAYER.swim.float + 0.02;
      for (const side of [-1, 1]) puffs.add(feet.x + Math.cos(player.facing) * 0.3 * side, y, feet.z - Math.sin(player.facing) * 0.3 * side, Math.cos(player.facing) * side * 0.6, 0.05, -Math.sin(player.facing) * side * 0.6, { size: 0.1 + pace * 0.03, life: 0.7, color: FOAM, alpha: 0.75, drag: 1.4 });
    }
  }
}
