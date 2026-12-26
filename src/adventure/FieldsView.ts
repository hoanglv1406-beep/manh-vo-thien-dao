import * as THREE from "three";
import type { CombatVfx } from "../combat/CombatVfx";
import { DAM } from "../data/fieldQuest";
import { CRANK, LAKE, LAKES, RAFT, TIERS } from "../data/terraces";
import { COLORS } from "../data/world";
import type { Part } from "../player/HeroRig";
import { edgeAt, outward, rad, spot, steps, tierY } from "../world/terraces/shape";
import { viewInfo } from "../world/toon";
import type { Adventure } from "./Adventure";
import { Ducks } from "./Ducks";
import type { AdventureEvent } from "./events";
import type { Progress } from "./Progress";
import { GOLD } from "./props";
import { FOAM, Splashes } from "./Splashes";
import { Wildlife } from "./wildlife";
import { ZoneView, type ZoneFrame } from "./ZoneView";
import { HIDDEN } from "../player/skeleton";
import { rand } from "../core/random";

const LIM = "#7a4630", CLAY = "#b9603c";

/** Phần động riêng của Ruộng Bậc Thang: tay quay, thước nước, bè, đồ nhặt, đập, vịt, cò. */
export class FieldsView extends ZoneView {
  private readonly cranks: { wheel: THREE.Bone; float: THREE.Bone; base: number }[];
  private readonly raft: THREE.Bone;
  private readonly stone: THREE.Bone;
  private readonly timber: THREE.Bone;
  private readonly rubble: THREE.Bone;
  private readonly mended: THREE.Bone;
  private readonly at = new THREE.Vector3();
  private readonly wild: Wildlife;
  private readonly ducks: Ducks;
  private readonly splashes: Splashes;
  /** 0 còn đổ, 1 đã kè xong. */
  private repaired: number;

  constructor(adventure: Adventure, progress: Progress, vfx: CombatVfx) {
    super(adventure.fields, adventure, progress, vfx);
    const { fields } = adventure, { rig } = this, { joint, attach } = rig, { cranks, raft } = fields;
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

    const roving = new Map<THREE.Bone, THREE.Vector3>();
    this.ducks = new Ducks(rig, this.group, fields, progress, roving);
    this.wild = new Wildlife(rig, this.group, roving);

    // Đập: đống đất đá lấp bậc, và phần kè mới gồm đá, cột gỗ lim, vữa đất sét
    const { angle, top } = steps[5], middle = spot(angle, top + DAM.long / 2 - 0.3), base = fields.damAt.y;
    this.rubble = joint(this.group, middle.x, base, middle.z, outward(angle));
    const pile: Part[] = [];
    for (let i = 0; i < 26; i += 1) {
      const deep = (i % 5) / 4 - 0.5, row = Math.floor(i / 5), wide = (((i * 7) % 5) / 4 - 0.5) * (DAM.width - 0.9), size = 0.62 + ((i * 13) % 7) * 0.05;
      // Phía đầm cao hơn phía chân bậc
      pile.push([new THREE.DodecahedronGeometry(size, 0).scale(1.1, 0.85, 1).rotateY(i * 1.9).translate(wide, 0.25 + row * 0.52 - Math.max(0, deep) * row * 0.35, deep * (DAM.long - 1.1)), i % 4 === 3 ? "#7d5f48" : COLORS.rock[i % 4]]);
    }
    for (const [x, y, z, rx, rz] of [[-0.8, 2.3, 0.9, 0.9, 0.35], [0.9, 1.9, 1.3, 1.2, -0.4], [0.1, 3, -0.6, 0.5, 1.1]]) pile.push([new THREE.CylinderGeometry(0.13, 0.15, 2.5, 7).rotateX(rx).rotateZ(rz).translate(x, y, z), LIM]);
    attach(this.rubble, pile);

    const head = spot(angle, top + 0.25);
    this.mended = joint(this.group, head.x, steps[5].y, head.z, outward(angle));
    attach(this.mended, [
      ...[-1, 1].flatMap(side => [
        [new THREE.CylinderGeometry(0.2, 0.23, 4.1, 9).translate(side * 1.36, 1.7, 0.62), LIM], [new THREE.CylinderGeometry(0.3, 0.33, 0.7, 8).translate(side * 1.36, -0.05, 0.62), COLORS.rock[2]],
        ...[0.7, 1.6, 2.5].map((y, i) => [new THREE.BoxGeometry(0.56, 0.62, 0.5).rotateY(side * (i - 1) * 0.06).translate(side * 1.42, y, 0.2), COLORS.rock[(i + (side > 0 ? 1 : 0)) % 3]] as Part),
        ...[1.15, 2.05].map(y => [new THREE.BoxGeometry(0.6, 0.12, 0.54).translate(side * 1.42, y, 0.2), CLAY] as Part),
      ] as Part[]),
      [new THREE.CylinderGeometry(0.19, 0.19, 3.9, 9).rotateZ(Math.PI / 2).translate(0, 3.5, 0.62), LIM], [new THREE.BoxGeometry(3.3, 0.34, 0.4).translate(0, 3.05, 0.5), "#8d5338"],
      // Tấm gốm men của Thạch gắn giữa xà
      [new THREE.CylinderGeometry(0.34, 0.34, 0.08, 14).rotateX(Math.PI / 2).translate(0, 3.12, 0.76), "#3c8f8a"], [new THREE.TorusGeometry(0.2, 0.035, 5, 12, Math.PI * 1.5).translate(0, 3.12, 0.81), "#f0c257"],
      ...[-1, 1].map(side => [new THREE.BoxGeometry(0.34, 0.5, 0.03).translate(side * 1.36, 2.75, 0.86), COLORS.cloth[side > 0 ? 0 : 1]] as Part),
    ]);
    this.repaired = progress.flags.has("damFixed") ? 1 : 0;
    this.finish([this.rubble, this.mended], roving);
    this.splashes = new Splashes(fields.water, vfx);
    this.group.add(this.splashes.mesh);
  }

  override handle(event: AdventureEvent) {
    super.handle(event);
    const { vfx, adventure: { fields } } = this;
    if (event.type === "raft") { const { at } = fields.raft; this.splashes.splash(at.x, at.y - 0.2, at.z, 14, 1.4); }
    if (event.type === "flock") this.ducks.call(event.index);
    if (event.type !== "damFixed") return;
    const { x, y, z } = fields.damAt;
    for (let i = 0; i < 46; i += 1) vfx.puffs.add(x + rand(-2, 2), y + rand(0, 3), z + rand(-0.5, 3.6), rand(-1.6, 1.6), rand(0.4, 2), rand(-1, 1), { size: rand(0.5, 1.1), life: rand(0.9, 1.8), color: i % 3 ? "#d9cdb8" : "#b98f6d", drag: 1.6, delay: DAM.time * rand(0, 0.85) });
    vfx.ring(fields.damAt, 4, 1.2, GOLD);
  }

  override update(frame: ZoneFrame) {
    const { dt, alpha, feet } = frame;
    this.ducks.update(dt, feet);
    this.wild.update(dt, feet, viewInfo.scenery.value > 0);
    this.splashes.wade(frame);
    super.update(frame);
    const { adventure: { fields }, progress, vfx: { puffs }, at, tick, time } = this, { water, raft } = fields;

    this.cranks.forEach(({ wheel, float }, i) => {
      const share = (water.level(i) - LAKE.low) / (LAKE.high - LAKE.low);
      // Bánh xe quay theo mực nước, nên dâng thì quay xuôi, hạ thì quay ngược.
      wheel.rotation.z = share * Math.PI * 5;
      float.position.y = 0.35 + share * 1.25;
      if (!tick || water.still(i) || !this.near(fields.cranks[i], 60)) return;
      // Nước đang đổi: sủi bọt quanh mép hồ
      const { angle, out, wide, deep, tier } = LAKES[i], t = rand(0, Math.PI * 2), edge = 0.86, { x, z } = spot(angle + ((wide * edge) / out) * (180 / Math.PI) * Math.cos(t), out + deep * edge * Math.sin(t));
      puffs.add(x, tierY(tier) + water.level(i) + 0.05, z, 0, rand(0.2, 0.7), 0, { size: rand(0.16, 0.34), life: rand(0.6, 1.1), color: FOAM, alpha: 0.7, drag: 1 });
    });

    at.lerpVectors(raft.before, raft.at, alpha);
    const bob = raft.afloat ? 1 : 0;
    this.raft.position.set(at.x, at.y + Math.sin(time * 1.6) * 0.018 * bob, at.z);
    this.raft.rotation.set(Math.sin(time * 1.1) * 0.012 * bob, raft.turn, Math.sin(time * 1.4 + 1) * 0.014 * bob);
    if (tick && raft.before.distanceToSquared(raft.at) > 1e-5) this.splashes.splash(at.x, at.y - RAFT.above, at.z, 2, 0.9);

    for (const [bone, puzzle] of [[this.stone, "bac-nuoc"], [this.timber, "be-tre"]] as const) {
      const taken = progress.puzzles.has(puzzle);
      bone.scale.setScalar(taken ? Math.max(HIDDEN, bone.scale.x - dt * 3) : 1);
      const spot = puzzle === "bac-nuoc" ? fields.stoneAt : fields.timberAt;
      // Đồ còn trong hang ngập nước thì không lóe sáng lên trên mặt nước
      const seen = puzzle === "be-tre" || (water.surface(spot.x, spot.z) ?? 0) < spot.y + 1;
      if (tick && !taken && seen && Math.random() < 0.5 && this.near(spot, 34)) this.glint(spot, 0.7, 0.3, 1.1, 0.6, 0.07, 1.2, 1);
    }
    // Nước cao mà có hang bên dưới: bọt khí lăn tăn trên cửa hang
    if (tick && !progress.puzzles.has("bac-nuoc") && water.level(0) > -0.6 && this.near(fields.stoneAt, 40)) {
      const { x, z } = spot(-33 + rand(-1.2, 1.2), edgeAt(3, rad(-33)) + TIERS.riser + 3.6);
      puffs.add(x, tierY(2) + water.level(0) + 0.04, z, 0, rand(0.1, 0.35), 0, { size: rand(0.06, 0.13), life: 0.8, color: FOAM, drag: 1 });
    }

    this.repaired = THREE.MathUtils.clamp(this.repaired + (progress.flags.has("damFixed") ? dt / DAM.time : -1), 0, 1);
    this.rubble.scale.set(1, Math.max(HIDDEN, 1 - this.repaired * 1.25), 1);
    const rise = THREE.MathUtils.smoothstep(this.repaired, 0.35, 1);
    this.mended.scale.set(1, Math.max(HIDDEN, rise), 1);
    this.splashes.swim(frame, tick);
  }
}
