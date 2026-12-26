import * as THREE from "three";
import type { HeroId } from "../data/characters";
import { ELEMENT_COLORS, WALL } from "../data/combat";
import type { Combat, CombatEvent } from "./Combat";
import type { ActionName } from "./Fighter";
import { EMBERS, INKS, POTS, type VfxKit } from "./reactionVfx";
import { ClayBlocks, LightBolts } from "./solidFx";
import { DECAL } from "./Decals";
import { type Slashes, vfxTime } from "./vfxPools";
import { pick, rand } from "../core/random";

const TWO_PI = Math.PI * 2;
const { clay: CLAY, light: LIGHT, ink: INK } = ELEMENT_COLORS, GLOW = ["#fff6c9", "#ffe27a", "#ffc94a"];

type Cut = Parameters<Slashes["add"]>[2];
export interface HeroKit extends VfxKit { slash(at: THREE.Vector3, facing: number, options: Cut): void }

/** Một khối gốm trồi lên, đứng hold giây, rồi lún xuống. */
interface Block { x: number; y: number; z: number; facing: number; wide: number; high: number; deep: number; lean: number; born: number; ends: number }
interface Falling { from: THREE.Vector3; to: THREE.Vector3; born: number; life: number }
interface Beat { name: ActionName; beat: number; facing: number; feet: THREE.Vector3 }

const RISE = 0.24, SINK = 0.4;
/** Trồi quá một chút rồi lún về chỗ. */
const spring = (t: number) => (t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);

/** Hiệu ứng riêng của Thạch, Vy, Dạ. CombatVfx gọi vào, luật chơi không biết tới. */
export class HeroVfx {
  readonly group = new THREE.Group();
  private readonly clay = new ClayBlocks(40);
  private readonly bolts = new LightBolts(40);
  private pillars: Block[] = [];
  private wall: Block[] = [];
  private rain: Falling[] = [];
  private readonly at = new THREE.Vector3();
  private readonly way = new THREE.Vector3();
  private drawn = false;

  constructor(private readonly kit: HeroKit, private readonly combat: Combat, private readonly ground: (x: number, z: number) => number) {
    this.group.add(this.clay.group, this.bolts.group);
  }

  update(alpha: number, feet: THREE.Vector3, ticks: number) {
    const { combat, clay, bolts, at, way, kit: { puffs } } = this, now = vfxTime.value;
    clay.begin();
    // Tường biến mất vì lý do gì thì khối cũng lún theo, kể cả khi về trạm.
    if (!combat.wall.live) for (const block of this.wall) block.ends = Math.min(block.ends, now);
    this.wall = this.standing(this.wall, now);
    this.pillars = this.standing(this.pillars, now);
    const { left } = combat.ward;
    if (left > 0) for (let i = 0; i < 4; i += 1) {
      const a = now * 1.5 + (i / 4) * TWO_PI, size = Math.min(1, left * 1.5);
      clay.put(feet.x + Math.sin(a) * 0.95, feet.y + 0.65 + Math.sin(now * 2.4 + i * 1.7) * 0.1, feet.z + Math.cos(a) * 0.95, a, 0.36 * size, 0.5 * size, 0.09, 0.1);
    }
    clay.end();

    bolts.begin();
    for (const { live, before, at: here, way: aim, power, move } of combat.arrows.list) {
      if (!live) continue;
      at.lerpVectors(before, here, alpha);
      bolts.put(at, aim, move.arrow!.burst ? 1.9 : 0.9 + power * 0.4);
      for (let i = 0; i < ticks; i += 1) puffs.add(at.x - aim.x * i * 0.5, at.y - aim.y * i * 0.5, at.z - aim.z * i * 0.5, rand(-0.4, 0.4), rand(-0.3, 0.5), rand(-0.4, 0.4), { size: rand(0.05, 0.1), life: 0.35, kind: "spark", color: pick(GLOW), drag: 2 });
    }
    this.rain = this.rain.filter(({ from, to, born, life }) => {
      const t = (now - born) / life;
      if (t < 1) { if (t >= 0) bolts.put(at.lerpVectors(from, to, t), way.subVectors(to, from).normalize(), 1.3); return true; }
      if (to.y < from.y) { this.sparks(to, 3, 2.6); puffs.add(to.x, to.y + 0.1, to.z, 0, 0, 0, { size: 0.42, life: 0.14, kind: "spark", color: LIGHT }); }
      return false;
    });
    bolts.end();
    this.drawing(feet, ticks);
  }

  /** Ánh sáng tụ về mũi tên khi kéo cung, lóe một cái khi căng hết. */
  private drawing(feet: THREE.Vector3, ticks: number) {
    const { fighter, player: { facing } } = this.combat, { draw } = fighter, { puffs } = this.kit;
    if (fighter.action !== "aim") { this.drawn = false; return; }
    const x = feet.x + Math.sin(facing) * 0.75, y = feet.y + 1.28, z = feet.z + Math.cos(facing) * 0.75;
    if (draw >= 1 && !this.drawn) { this.drawn = true; puffs.add(x, y, z, 0, 0, 0, { size: 0.42, life: 0.2, kind: "spark", color: LIGHT }); }
    for (let i = 0; i < ticks; i += 1) { const a = rand(0, TWO_PI), b = rand(-1, 1), far = 0.55; puffs.add(x + Math.sin(a) * far, y + b * far, z + Math.cos(a) * far, -Math.sin(a) * 2.4, -b * 2.4, -Math.cos(a) * 2.4, { size: 0.03 + draw * 0.045, life: 0.22, kind: "spark", color: pick(GLOW), drag: 0.5 }); }
  }

  private standing(blocks: Block[], now: number) {
    return blocks.filter(({ x, y, z, facing, wide, high, deep, lean, born, ends }) => {
      if (now > ends + SINK) return false;
      const up = now < born ? 0 : Math.min(spring((now - born) / RISE), 1 - Math.max(0, (now - ends) / SINK) ** 2);
      if (up > 0) this.clay.put(x, y - (1 - up) * high, z, facing, wide, high, deep, lean);
      return true;
    });
  }

  /** Vùng mực và vùng sao trên đất. Trả về hình vẽ trên đất. */
  fillZone(look: "ink" | "stars", center: THREE.Vector3, radius: number) {
    const a = rand(0, TWO_PI), far = Math.sqrt(Math.random()) * radius * 0.9, x = center.x + Math.sin(a) * far, z = center.z + Math.cos(a) * far, { puffs } = this.kit;
    if (look === "ink") {
      if (Math.random() < 0.55) puffs.add(x, center.y + 0.1, z, rand(-0.3, 0.3), rand(0.5, 1.5), rand(-0.3, 0.3), { size: rand(0.2, 0.5), life: rand(0.5, 0.9), color: pick(INKS), drag: 1.4 });
      else if (Math.random() < 0.4) puffs.add(x, center.y + 0.15, z, 0, rand(1, 2.4), 0, { size: 0.07, life: 0.7, kind: "spark", color: INK, drag: 0.8 });
    } else if (this.rain.length < 22 && Math.random() < 0.62) {
      const to = new THREE.Vector3(x, center.y + 0.05, z);
      this.rain.push({ from: to.clone().add(new THREE.Vector3(-1.8, 9, -1.2)), to, born: vfxTime.value, life: 0.3 });
    }
  }

  /** Địch bị mù: mực cuộn quanh đầu. */
  blinded(at: THREE.Vector3, high: number, radius: number, ticks: number) {
    for (let i = 0; i < ticks; i += 1) { const a = vfxTime.value * 5 + rand(0, 2.4); this.kit.puffs.add(at.x + Math.sin(a) * (radius + 0.05), at.y + high - 0.25 + rand(-0.1, 0.1), at.z + Math.cos(a) * (radius + 0.05), Math.cos(a) * 1.2, 0.1, -Math.sin(a) * 1.2, { size: rand(0.13, 0.24), life: 0.4, color: pick(INKS), drag: 1 }); }
  }

  private sparks(at: THREE.Vector3, count: number, force: number, color: string | null = null) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(0.4, 1) * force; this.kit.puffs.add(at.x, at.y, at.z, Math.sin(a) * v, rand(-0.2, 1) * force, Math.cos(a) * v, { size: rand(0.05, 0.12), life: rand(0.25, 0.5), kind: "spark", color: color ?? pick(GLOW), drag: 2.4, gravity: 6 }); }
  }
  private shards(at: THREE.Vector3, count: number, force: number, spread = 0.4) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(0.3, 1) * force; this.kit.puffs.add(at.x + Math.sin(a) * spread, at.y + rand(0.1, 0.6), at.z + Math.cos(a) * spread, Math.sin(a) * v, rand(1.5, 5.5), Math.cos(a) * v, { size: rand(0.09, 0.24), life: rand(0.5, 0.95), kind: "shard", color: pick(POTS), gravity: 15, drag: 0.6 }); }
  }
  private dust(at: THREE.Vector3, count: number, reach: number) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(1, 3.4); this.kit.puffs.add(at.x + Math.sin(a) * reach, at.y + 0.15, at.z + Math.cos(a) * reach, Math.sin(a) * v, rand(0.2, 1), Math.cos(a) * v, { size: rand(0.22, 0.46), life: rand(0.35, 0.7), color: "#e6cfae", drag: 3.4 }); }
  }
  private blot(at: THREE.Vector3, count: number, force: number, high = 0.9) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(0.2, 1) * force; this.kit.puffs.add(at.x, at.y + high + rand(-0.5, 0.5), at.z, Math.sin(a) * v, rand(-0.4, 1) * force * 0.6, Math.cos(a) * v, { size: rand(0.16, 0.42), life: rand(0.35, 0.7), color: i % 5 ? pick(INKS) : INK, drag: 3 }); }
  }
  private floor(at: THREE.Vector3) { const here = this.ground(at.x, at.z); return new THREE.Vector3(at.x, at.y - here < 3 ? here : at.y - 1, at.z); }

  handle(event: CombatEvent, feet: THREE.Vector3) {
    const { kit, at, way, combat } = this, { puffs } = kit, now = vfxTime.value;
    switch (event.type) {
      case "action":
        // Nháy trên đầu búa đúng lúc đỡ được trọn đòn
        if (event.name === "guard") { const { facing } = combat.player; puffs.add(feet.x + Math.sin(facing) * 0.6, feet.y + 1.75, feet.z + Math.cos(facing) * 0.6, 0, 0, 0, { size: 0.5, life: 0.25, kind: "spark", color: CLAY }); }
        break;
      case "loose":
        at.copy(event.at).addScaledVector(event.way, 0.7);
        puffs.add(at.x, at.y, at.z, 0, 0, 0, { size: 0.24 + event.power * 0.26, life: 0.13, kind: "spark", color: LIGHT });
        for (let i = 0; i < 5; i += 1) puffs.add(at.x, at.y, at.z, event.way.x * rand(2, 6) + rand(-1.4, 1.4), event.way.y * 4 + rand(-1.4, 1.4), event.way.z * rand(2, 6) + rand(-1.4, 1.4), { size: 0.07, life: 0.28, kind: "spark", color: pick(GLOW), drag: 3 });
        break;
      case "thud": this.sparks(event.at, 6, 3); break;
      case "flare": {
        const floor = this.floor(event.at), { radius } = event;
        kit.stamp(floor, radius, { kind: DECAL.sun, life: 0.9, color: LIGHT });
        kit.ring(floor, radius * 1.15, 0.4, "#fffbe0");
        puffs.add(event.at.x, event.at.y, event.at.z, 0, 0, 0, { size: 2.1, life: 0.2, kind: "spark", color: LIGHT });
        this.sparks(event.at, 26, 8);
        for (let i = 0; i < 12; i += 1) puffs.add(floor.x + rand(-1, 1) * radius * 0.7, floor.y + rand(0.2, 1), floor.z + rand(-1, 1) * radius * 0.7, 0, rand(0.6, 1.6), 0, { size: 0.08, life: rand(0.8, 1.3), kind: "spark", color: pick(GLOW), drag: 0.4, delay: 0.1 });
        break;
      }
      case "cut":
        at.copy(event.at).y += 0.95;
        for (const side of [-1, 1]) kit.slash(at, event.facing, { inner: 0.5, outer: 1.9, half: 1.5, roll: side * 0.9, way: side, life: 0.24, color: INK, delay: side > 0 ? 0.03 : 0 });
        this.blot(event.at, 6, 4);
        break;
      case "blink": {
        way.subVectors(event.to, event.from);
        const far = way.length(), turn = Math.atan2(way.x, way.z);
        this.blot(event.from, 14, 4);
        this.blot(event.to, 12, 3.4);
        for (const high of [0.6, 1.15]) kit.slash(at.copy(event.from).setY(event.from.y + high), turn, { inner: 0.2, outer: far, half: 0.7 / Math.max(1, far), life: 0.3, color: INK });
        for (let i = 0; i < 20; i += 1) { const t = i / 19; puffs.add(event.from.x + way.x * t, event.from.y + way.y * t + rand(0.3, 1.4), event.from.z + way.z * t, rand(-0.4, 0.4), rand(-0.2, 0.8), rand(-0.4, 0.4), { size: rand(0.16, 0.36), life: rand(0.3, 0.6), color: pick(INKS), drag: 1.6, delay: t * 0.06 }); }
        break;
      }
      case "blind": this.blot(at.copy(event.at).setY(event.at.y + event.foe.spec.height * 0.5), 7, 1.8, event.foe.spec.height * 0.3); break;
      case "blocked": {
        const sin = Math.sin(event.facing), cos = Math.cos(event.facing);
        at.set(event.at.x + sin * 0.75, event.at.y + 1.15, event.at.z + cos * 0.75);
        this.sparks(at, event.perfect ? 20 : 7, event.perfect ? 7 : 4, event.perfect ? "#fff1c9" : CLAY);
        puffs.add(at.x, at.y, at.z, 0, 0, 0, { size: event.perfect ? 1.5 : 0.6, life: event.perfect ? 0.2 : 0.12, kind: "spark", color: event.perfect ? "#fff1c9" : CLAY });
        for (const high of event.perfect ? [0.5, 1, 1.5] : [1]) kit.slash(at.set(event.at.x, event.at.y + high, event.at.z), event.facing, { inner: 0.85, outer: 1.35, half: 1, life: 0.22, color: event.perfect ? "#fff1c9" : CLAY });
        if (event.perfect) { this.shards(event.at, 8, 3, 0.7); kit.ring(event.at, 2.6, 0.35, "#fff1c9"); }
        break;
      }
      case "wall": this.wallNews(event.what, now); break;
      case "ward": kit.ring(feet, 3, 0.6, CLAY); break;
    }
  }

  private wallNews(what: "rise" | "sink" | "break", now: number) {
    const { combat: { wall }, at } = this, sin = Math.sin(wall.facing), cos = Math.cos(wall.facing), count = 6, step = wall.width / count;
    /** Chân tường, từ đầu này sang đầu kia. */
    const along = (i: number) => { const aside = (i - (count - 1) / 2) * step; return at.set(wall.at.x + cos * aside, wall.at.y, wall.at.z - sin * aside); };
    if (what === "rise") {
      this.wall = Array.from({ length: count }, (_, i) => {
        const { x, y, z } = along(i);
        return { x, y: y - WALL.sink, z, facing: wall.facing + rand(-0.05, 0.05), wide: step * 1.04, high: WALL.sink + WALL.height * [0.94, 1.03, 0.98, 1.06, 0.96, 1][i], deep: WALL.thick * rand(0.95, 1.15), lean: rand(-0.02, 0.02), born: now + Math.abs(i - 2.5) * 0.025, ends: Infinity };
      });
    }
    if (what === "break") this.wall = [];
    for (let i = 0; i < count; i += 1) {
      along(i);
      if (what === "break") { this.shards(at, 9, 5, 0.3); this.dust(at, 3, 0.2); at.y += 1.1; this.shards(at, 5, 4, 0.2); } else this.dust(at, what === "rise" ? 3 : 2, 0.3);
    }
  }

  /** Vệt đòn và hạt cho từng nhịp. Trả về false nếu người này không thuộc phần ở đây. */
  beat(hero: HeroId, { name, beat, facing, feet }: Beat): boolean {
    const { kit, at } = this, { puffs } = kit, sin = Math.sin(facing), cos = Math.cos(facing);
    const cut = (color: string, high: number, options: Cut, ahead = 0) => kit.slash(at.set(feet.x + sin * ahead, feet.y + high, feet.z + cos * ahead), facing, { color, ...options });
    const flip = beat % 2 ? -1 : 1;
    if (hero === "thach") {
      const pound = (ahead: number, radius: number, crack: number) => {
        at.set(feet.x + sin * ahead, feet.y, feet.z + cos * ahead);
        kit.ring(at, radius, 0.35, "#ffe2bd");
        kit.stamp(at, crack, { kind: DECAL.crack, life: 1.1, color: "#4a2418", facing: rand(0, TWO_PI) });
        this.shards(at, 14, 4.5, 0.5);
        this.dust(at, 9, 0.6);
      };
      if (name === "hit1") cut(CLAY, 1, { inner: 1.2, outer: 2.9, half: 1.2, roll: 0.1, way: 1, life: 0.3 });
      else if (name === "hit2") cut(CLAY, 1, { inner: 1.2, outer: 2.9, half: 1.2, roll: -0.1, way: -1, life: 0.3 });
      else if (name === "hit3") { cut(CLAY, 1.1, { inner: 1.2, outer: 3, half: 1.2, roll: 1.45, way: -1, life: 0.32 }); this.shards(at.set(feet.x + sin, feet.y, feet.z + cos), 5, 2.4); }
      else if (name === "hit4") { cut(CLAY, 1, { inner: 1.2, outer: 3, half: 1.2, roll: 1.57, way: 1, life: 0.28 }); pound(1.5, 3.2, 2.2); }
      else if (name === "heavy") pound(1.6, 3.4, 2.4);
      else if (name === "skill") pound(1.2, 2.4, 1.4);
      else if (name === "ultimate") {
        pound(0, 5.8, 5);
        const born = vfxTime.value;
        for (let i = 0; i < 14; i += 1) {
          const outer = i > 4, a = outer ? ((i - 5) / 9) * TWO_PI + 0.2 : (i / 5) * TWO_PI, far = outer ? rand(3.7, 4.4) : rand(1.7, 2.1), x = feet.x + Math.sin(a) * far, z = feet.z + Math.cos(a) * far, here = this.ground(x, z), y = Math.abs(here - feet.y) < 1.5 ? here : feet.y;
          const start = born + far * 0.045 + rand(0, 0.04);
          this.pillars.push({ x, y: y - 0.3, z, facing: a, wide: rand(0.5, 0.66), high: (outer ? rand(1, 1.5) : rand(0.6, 0.9)) + 0.3, deep: rand(0.5, 0.62), lean: rand(-0.1, 0.1), born: start, ends: start + rand(0.9, 1.15) });
          this.dust(at.set(x, y, z), 2, 0.3);
          for (let j = 0; j < 2; j += 1) puffs.add(x, y + 0.3, z, rand(-0.6, 0.6), rand(2, 5), rand(-0.6, 0.6), { size: rand(0.2, 0.42), life: rand(0.4, 0.8), color: pick(EMBERS), drag: 1.6, delay: far * 0.045 });
        }
      }
      return true;
    }
    if (hero === "vy") {
      if (name === "ultimate" && beat === 0) {
        const from = new THREE.Vector3(feet.x + sin * 0.4, feet.y + 1.9, feet.z + cos * 0.4);
        for (let i = 0; i < 5; i += 1) this.rain.push({ from: from.clone(), to: from.clone().add(new THREE.Vector3(sin * 3 + (i - 2) * 0.9 * cos, 12, cos * 3 - (i - 2) * 0.9 * sin)), born: vfxTime.value + i * 0.035, life: 0.4 });
        puffs.add(from.x, from.y, from.z, 0, 0, 0, { size: 1.1, life: 0.2, kind: "spark", color: LIGHT });
        this.sparks(from, 14, 5);
      }
      return true;
    }
    if (hero !== "da") return false;
    if (name === "hit1") cut(INK, 1, { inner: 0.7, outer: 2, half: 1.05, roll: 0.45, way: 1, life: 0.18 });
    else if (name === "hit2") cut(INK, 1, { inner: 0.7, outer: 2, half: 1.05, roll: -0.45, way: -1, life: 0.18 });
    else if (name === "hit3") cut(INK, 1, { inner: 0.7, outer: 2.1, half: 1.15, roll: flip * 1.1, way: flip, life: 0.18 });
    else if (name === "hit4") { for (const side of [-1, 1]) cut(INK, 1, { inner: 0.7, outer: 2.5, half: 1.35, roll: side * 0.7, way: side, life: 0.24 }); this.blot(at.set(feet.x + sin * 1.4, feet.y, feet.z + cos * 1.4), 8, 4); }
    else if (name === "heavy") { cut(INK, 1, { inner: 0.6, outer: 2.6, half: 1.5, roll: flip * 0.6, way: flip, life: 0.22 }, 0.5); this.blot(feet, 5, 3); }
    else if (name === "skill") { for (const side of [-1, 1]) cut(INK, 1, { inner: 0.6, outer: 2.5, half: 1.5, roll: side * 0.8, way: side, life: 0.28 }); this.blot(feet, 10, 5); }
    else if (name === "ultimate" && beat === 0) {
      kit.stamp(feet, 6, { kind: DECAL.ring, life: 0.5, color: INK, inward: true });
      this.blot(feet, 26, 9, 0.5);
      for (const side of [-1, 1]) cut(INK, 0.5, { inner: 3.6, outer: 5.8, half: 2.9, way: side, life: 0.5 });
    }
    return true;
  }
}
