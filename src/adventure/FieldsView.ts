import * as THREE from "three";
import type { CombatVfx } from "../combat/CombatVfx";
import { DAM, FIELD_CHESTS, FLOCK, FLOCKS } from "../data/fieldQuest";
import { CRANK, LAKE, LAKES, RAFT, TIERS, WHEELS } from "../data/terraces";
import { COLORS } from "../data/world";
import type { Part } from "../player/HeroRig";
import { PLAYER } from "../data/player";
import type { PlayerController } from "../player/PlayerController";
import { WAKES } from "../data/scenery";
import { edgeAt, groundInfo, outward, rad, spot, steps, terraceGround, tierY } from "../world/terraces/shape";
import { Wading, Wakes } from "../world/terraces/Wakes";
import { viewInfo } from "../world/toon";
import { Wildlife } from "./wildlife";
import type { Adventure, AdventureEvent } from "./Adventure";
import type { Progress } from "./Progress";
import { buildFolk, moveFolk, type Actor } from "./folk";
import { moveLid, PropRig } from "./propRig";
import { GOLD } from "./props";

const HIDDEN = 1e-4, HINT_REACH = 26, rand = (low: number, high: number) => low + Math.random() * (high - low);
const FOAM = "#f4fffb", LIM = "#7a4630", CLAY = "#b9603c";

interface Duck { bone: THREE.Bone; at: THREE.Vector3; flock: number; /** Chỗ quanh tâm đàn. */ x: number; z: number; beat: number }
/** Vịt cỏ: thân nâu nhạt, đầu xanh hoặc nâu. */
const duckParts = (drake: boolean): Part[] => [
  [new THREE.SphereGeometry(0.17, 8, 6).scale(0.85, 0.74, 1.3).translate(0, 0.15, 0), drake ? "#efe6d2" : "#c79a63"],
  [new THREE.ConeGeometry(0.09, 0.2, 5).rotateX(-Math.PI / 2 - 0.5).translate(0, 0.22, -0.23), drake ? "#4a3a34" : "#9c7244"],
  ...[-1, 1].map(side => [new THREE.SphereGeometry(0.11, 6, 4).scale(0.35, 0.62, 1.25).translate(side * 0.13, 0.18, -0.03), drake ? "#b9a88a" : "#a87d4c"] as Part),
  [new THREE.CylinderGeometry(0.05, 0.065, 0.2, 6).rotateX(0.25).translate(0, 0.3, 0.17), drake ? "#2f7d5c" : "#c79a63"],
  [new THREE.SphereGeometry(0.085, 7, 5).translate(0, 0.41, 0.21), drake ? "#2f7d5c" : "#b0824d"],
  [new THREE.BoxGeometry(0.075, 0.03, 0.12).translate(0, 0.39, 0.32), "#f2a33a"],
];

/** Ai cũng lội được: địch chỉ cần chừng này. */
export interface Wader { readonly alive: boolean; readonly spec: { radius: number }; renderPosition(alpha: number, target: THREE.Vector3): THREE.Vector3 }

/** Phần động của Ruộng Bậc Thang: tay quay, thước nước, bè, đồ nhặt, cò, bọt nước. Một SkinnedMesh, cộng một nhóm vòng gợn chỉ vẽ khi có người lội. */
export class FieldsView {
  readonly group = new THREE.Group();
  private readonly cranks: { wheel: THREE.Bone; float: THREE.Bone; base: number }[];
  private readonly raft: THREE.Bone;
  private readonly stone: THREE.Bone;
  private readonly timber: THREE.Bone;
  private readonly sift: (eye: THREE.Vector3) => void;
  private readonly at = new THREE.Vector3();
  private readonly wild: Wildlife;
  private readonly wakes = new Wakes();
  private readonly wading = new Wading();
  private drip = 0;
  private time = 0;
  private emit = 0;
  private wasSwimming = false;
  private readonly lids: { bone: THREE.Bone; box: THREE.Object3D; open: number; size: number }[];
  private readonly folk: Actor[];
  private readonly ducks: Duck[] = [];
  /** Mỗi đàn vịt đang chạy về được bao lâu rồi; vô cùng là đã về. */
  private readonly running = FLOCKS.map(() => Infinity);
  private readonly rubble: THREE.Bone;
  private readonly mended: THREE.Bone;
  private readonly shard: THREE.Bone;
  /** 0 còn đổ, 1 đã kè xong. */
  private repaired: number;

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

    this.lids = fields.chests.map(chest => { const bone = rig.chest(chest); return { bone, box: bone.parent!, open: 0, size: 1 }; });
    this.folk = fields.folk.map(({ id, at, turn }) => ({ ...buildFolk(id, joint, attach, this.group, at, turn), turn, look: 0 }));

    const roving = new Map<THREE.Bone, THREE.Vector3>();
    FLOCKS.forEach((_, flock) => {
      for (let i = 0; i < FLOCK.ducks; i += 1) {
        const a = i * 2.4 + flock, far = i === 0 ? 0 : 0.62 + (i % 2) * 0.3, bone = joint(this.group, 0, 0, 0, a), at = new THREE.Vector3();
        attach(bone, duckParts(i % 3 === 0));
        this.ducks.push({ bone, at, flock, x: Math.sin(a) * far, z: Math.cos(a) * far, beat: i * 1.3 + flock });
        roving.set(bone, at);
      }
    });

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
    this.shard = rig.shard(fields.shardAt);
    this.repaired = progress.flags.has("damFixed") ? 1 : 0;
    this.sift = rig.finish([this.rubble, this.mended], roving);
    this.group.add(this.wakes.mesh);
  }

  /** Mặt nước tại một điểm, null là chỗ khô. */
  private surface(x: number, z: number) {
    const pool = this.adventure.fields.water.surface(x, z);
    if (pool !== null) return pool;
    const { wet, tier } = groundInfo(x, z);
    return wet > 0.3 ? tierY(tier) + TIERS.water : null;
  }

  /** Người chơi và địch lội nước: vòng gợn theo bước chân, chạy thì bắn nước. */
  private wade(dt: number, alpha: number, player: PlayerController, feet: THREE.Vector3, eye: THREE.Vector3, foes: readonly Wader[]) {
    const { at, wading, wakes } = this;
    this.drip += dt;
    const drops = this.drip > 0.07 ? Math.min(3, Math.floor(this.drip / 0.07)) : 0;
    this.drip -= drops * 0.07;
    const one = (who: object, { x, y, z }: THREE.Vector3, size: number, swimming: boolean) => {
      const top = this.surface(x, z), news = wading.step(who, x, z, top !== null && (swimming || (y < top - 0.02 && y > top - 1.4)), dt);
      if (!news || top === null) return;
      if (news.ring) wakes.add(x, top, z, news.ring * size);
      if (swimming) return;
      if (news.entered) this.splash(x, top, z, viewInfo.scenery.value ? 9 : 4, 0.8);
      else if (news.pace > WAKES.splash) for (let i = 0; i < drops * (viewInfo.scenery.value ? 2 : 1); i += 1) {
        const a = rand(0, Math.PI * 2), v = rand(0.3, 1.1);
        this.vfx.puffs.add(x + Math.sin(a) * 0.22, top + 0.03, z + Math.cos(a) * 0.22, Math.sin(a) * v, rand(1.3, 2.9), Math.cos(a) * v, { size: rand(0.04, 0.1), life: rand(0.35, 0.6), color: i % 3 ? FOAM : "#bfe8ea", gravity: 9, drag: 0.6 });
      }
    };
    one(player, feet, 1, player.state === "swim");
    for (const foe of foes) {
      if (!foe.alive) continue;
      foe.renderPosition(alpha, at);
      if (at.distanceToSquared(eye) < WAKES.reach * WAKES.reach) one(foe, at, 0.75 + foe.spec.radius * 0.7, false);
    }
    wading.forget(who => who === player || foes.includes(who as Wader));
    wakes.update(dt);
  }

  /** Chỗ một con vịt đứng hoặc nổi. */
  private float(x: number, z: number) {
    const { y, wet, tier } = groundInfo(x, z), pool = this.adventure.fields.water.surface(x, z);
    return Math.max(y, (wet > 0.3 ? tierY(tier) + TIERS.water : pool ?? -1000) - 0.07);
  }

  handle(event: AdventureEvent) {
    const { puffs } = this.vfx, { fields } = this.adventure;
    if (event.type === "raft") { const { at } = fields.raft; this.splash(at.x, at.y - 0.2, at.z, 14, 1.4); }
    if (event.type === "flock") this.running[event.index] = 0;
    if (event.type === "damFixed") {
      const { x, y, z } = fields.damAt;
      for (let i = 0; i < 46; i += 1) puffs.add(x + rand(-2, 2), y + rand(0, 3), z + rand(-0.5, 3.6), rand(-1.6, 1.6), rand(0.4, 2), rand(-1, 1), { size: rand(0.5, 1.1), life: rand(0.9, 1.8), color: i % 3 ? "#d9cdb8" : "#b98f6d", drag: 1.6, delay: DAM.time * rand(0, 0.85) });
      this.vfx.ring(fields.damAt, 4, 1.2, GOLD);
    }
    if (event.type === "shard2") {
      this.vfx.ring(event.at, 5, 1.1, "#7ff0dc");
      for (let i = 0; i < 44; i += 1) { const a = rand(0, Math.PI * 2), v = rand(0.5, 3.4); puffs.add(event.at.x, event.at.y + 1.3, event.at.z, Math.sin(a) * v, rand(0.5, 5), Math.cos(a) * v, { size: rand(0.07, 0.17), life: rand(0.9, 1.9), kind: "spark", color: i % 3 ? "#9ff7e6" : "#ffffff", drag: 1.1 }); }
    }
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
  update(dt: number, alpha: number, player: PlayerController, feet: THREE.Vector3, eye: THREE.Vector3, foes: readonly Wader[] = []) {
    this.moveDucks(dt, feet);
    this.wild.update(dt, feet, viewInfo.scenery.value > 0);
    this.wade(dt, alpha, player, feet, eye, foes);
    this.sift(eye);
    const { adventure: { fields, talk }, progress, vfx: { puffs }, at } = this, { water, raft } = fields, time = this.time += dt;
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

    fields.chests.forEach(({ spec, at }, index) => {
      const lid = this.lids[index], opened = progress.chests.has(spec.id), shown = fields.chestShown(index);
      moveLid(lid, opened, dt);
      lid.size = FIELD_CHESTS[index].after ? THREE.MathUtils.clamp(lid.size + (shown ? dt * 1.6 : -1), 0, 1) : 1;
      lid.box.scale.setScalar(Math.max(HIDDEN, lid.size));
      if (tick && shown && !opened && Math.random() < 0.4 && near(at, 18)) puffs.add(at.x + rand(-0.5, 0.5), at.y + rand(0.3, 0.8), at.z + rand(-0.4, 0.4), 0, rand(0.4, 0.9), 0, { size: 0.06, life: 1.1, kind: "spark", color: "#ffe08a", drag: 0.5 });
    });
    this.folk.forEach((person, i) => {
      const { at, id } = fields.folk[i];
      moveFolk(person, id, i + 3, { at, feet, speaking: talk?.npc === id, beside: near(at, 5.5), time, dt });
      if (id === "potter") person.root.scale.setScalar(fields.potterHere ? 1.08 : HIDDEN);
    });
    this.repaired = THREE.MathUtils.clamp(this.repaired + (progress.flags.has("damFixed") ? dt / DAM.time : -1), 0, 1);
    this.rubble.scale.set(1, Math.max(HIDDEN, 1 - this.repaired * 1.25), 1);
    const rise = THREE.MathUtils.smoothstep(this.repaired, 0.35, 1);
    this.mended.scale.set(1, Math.max(HIDDEN, rise), 1);

    const ripe = this.adventure.shard2Ready, { shardAt } = fields;
    this.shard.scale.setScalar(ripe ? Math.min(1, this.shard.scale.x + dt * 1.5) : HIDDEN);
    this.shard.position.y = shardAt.y + 1.3 + Math.sin(time * 1.6) * 0.12;
    this.shard.rotation.y = time * 0.9;
    if (tick && ripe && near(shardAt, 40)) puffs.add(shardAt.x + rand(-0.7, 0.7), shardAt.y + rand(0.2, 1.8), shardAt.z + rand(-0.7, 0.7), 0, rand(0.6, 1.5), 0, { size: rand(0.05, 0.1), life: 1.3, kind: "spark", color: "#9ff7e6", drag: 0.4 });

    const swimming = player.state === "swim";
    if (swimming !== this.wasSwimming) { if (dt > 0) this.splash(feet.x, feet.y + (swimming ? PLAYER.swim.float : 0.3), feet.z, swimming ? 16 : 7, 1); this.wasSwimming = swimming; }
    if (swimming && tick) {
      const pace = Math.hypot(player.velocity.x, player.velocity.z), y = feet.y + PLAYER.swim.float + 0.02;
      for (const side of [-1, 1]) puffs.add(feet.x + Math.cos(player.facing) * 0.3 * side, y, feet.z - Math.sin(player.facing) * 0.3 * side, Math.cos(player.facing) * side * 0.6, 0.05, -Math.sin(player.facing) * side * 0.6, { size: 0.1 + pace * 0.03, life: 0.7, color: FOAM, alpha: 0.75, drag: 1.4 });
    }
  }

  /** Đàn còn lạc thì quanh quẩn tại chỗ; gọi rồi thì chạy một đoạn, sau đó bơi trong thửa ruộng cạnh Bé Nếp. */
  private moveDucks(dt: number, feet: THREE.Vector3) {
    const { fields } = this.adventure, home = spot(FLOCK.home.angle, FLOCK.home.out);
    FLOCKS.forEach(({ id }, i) => { if (!this.progress.flocks.has(id)) this.running[i] = Infinity; else if (this.running[i] < FLOCK.time) this.running[i] += dt; });
    for (const duck of this.ducks) {
      const { bone, at, flock, x, z, beat } = duck, lost = fields.flocks[flock], back = this.progress.flocks.has(FLOCKS[flock].id), run = this.running[flock], running = back && run < FLOCK.time;
      let px: number, pz: number, y = 0, turn = bone.rotation.y, size = 1;
      if (running) {
        const dx = home.x - lost.x, dz = home.z - lost.z, far = Math.hypot(dx, dz), gone = Math.max(0, run - (beat % 0.5)) * 3.6;
        px = lost.x + x + (dx / far) * gone; pz = lost.z + z + (dz / far) * gone;
        turn = Math.atan2(dx, dz) + Math.sin(this.time * 9 + beat) * 0.2;
        y = Math.abs(Math.sin(this.time * 13 + beat)) * 0.1;
        size = 1 - THREE.MathUtils.smoothstep(run, FLOCK.time - 0.4, FLOCK.time);
      } else {
        // Bơi vòng quanh chậm rãi, mỗi đàn ở nhà một góc
        const drift = this.time * 0.22 + beat, cx = back ? home.x + (flock - 1) * 1.5 : lost.x, cz = back ? home.z + (flock === 1 ? 0.9 : -0.3) : lost.z;
        px = cx + x + Math.sin(drift) * 0.4; pz = cz + z + Math.cos(drift * 0.8) * 0.4;
        turn = Math.atan2(Math.cos(drift), -Math.sin(drift * 0.8));
        // Có người tới gần thì nhìn theo, đầu gật gù
        if (!back && Math.hypot(feet.x - px, feet.z - pz) < 7) turn = Math.atan2(feet.x - px, feet.z - pz);
        y = Math.sin(this.time * 2.2 + beat) * 0.012;
      }
      at.set(px, this.float(px, pz) + y, pz);
      bone.position.copy(at);
      bone.rotation.set(running ? 0.12 : Math.max(0, Math.sin(this.time * 0.9 + beat * 2) - 0.86) * 2.4, turn, running ? Math.sin(this.time * 13 + beat) * 0.18 : 0, "YXZ");
      bone.scale.setScalar(Math.max(HIDDEN, size));
    }
  }
}
