import * as THREE from "three";
import type { HeroId } from "../data/characters";
import { ELEMENT_COLORS } from "../data/combat";
import type { Combat, CombatEvent } from "./Combat";
import type { ActionName } from "./Fighter";
import { DECAL, Decals, Puffs, Slashes, vfxTime } from "./vfxPools";

const WARN = "#ff4326", WARN_HOT = "#ff8a2a", STEAM = "#ffffff";
const EMBERS = ["#ff7a35", "#ffb347", "#ffd98a", "#e8452a"], MISTS = ["#f4fbff", "#cfeaff", "#a9dcff"], ASH = ["#5b4b4d", "#3d3234", "#7a6664"];
const TWO_PI = Math.PI * 2;
const rand = (low: number, high: number) => low + Math.random() * (high - low);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

interface Ring { at: THREE.Vector3; radius: number; born: number; life: number; color: string }

/** Hiệu ứng chiến đấu. Mọi mesh dựng sẵn, lúc đánh chỉ ghi số vào các ô có sẵn. */
export class CombatVfx {
  readonly group = new THREE.Group();
  private readonly slashes = new Slashes(32);
  /** Dùng chung cho cả hiệu ứng khám phá. */
  readonly puffs = new Puffs(260);
  private readonly decals: Decals;
  private readonly balls: THREE.InstancedMesh;
  private rings: Ring[] = [];
  private readonly at = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private emit = 0;

  constructor(private readonly combat: Combat, ground: (x: number, z: number) => number) {
    this.decals = new Decals(24, ground);
    this.balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#ffbe73" }), combat.shots.length);
    this.balls.frustumCulled = false;
    this.balls.name = "cầu tro";
    this.group.name = "hiệu ứng chiến đấu";
    this.group.add(this.slashes.mesh, this.puffs.mesh, this.decals.mesh, this.balls);
  }

  /** feet: chỗ vẽ người chơi trong khung hình này. dt = 0 khi tạm dừng. */
  update(dt: number, alpha: number, feet: THREE.Vector3) {
    const { combat, decals, at } = this;
    vfxTime.value += dt;
    const now = vfxTime.value;
    this.emit += dt;
    const ticks = Math.min(3, Math.floor(this.emit / 0.045));
    this.emit -= ticks * 0.045;

    decals.begin();
    for (const { spec, at: center, left } of combat.zones) {
      const fire = spec.look === "fire", grown = Math.min(1, (spec.time - left) / 0.25), fade = Math.min(1, left / 0.5);
      decals.add(fire ? DECAL.fire : DECAL.mist, center, 0, spec.radius * grown, spec.radius * grown, fire ? "#ff5a22" : "#bfe6ff", { alpha: fade });
      for (let i = 0; i < ticks; i += 1) this.fillZone(center, spec.radius, fire);
    }
    for (const camp of combat.camps) {
      if (!camp.near) continue;
      for (const foe of camp.foes) {
        if (!foe.alive) continue;
        if (foe.state === "windup") {
          foe.renderPosition(alpha, at);
          const { arc, shot, windup } = foe.spec, share = foe.time / windup, color = foe.aimLocked ? WARN : WARN_HOT;
          if (arc) decals.add(DECAL.sector, at, foe.facing, arc.reach, arc.reach, color, { half: arc.angle / 2, share });
          if (shot) {
            const long = 6;
            this.spot.set(at.x + Math.sin(foe.facing) * long, at.y, at.z + Math.cos(foe.facing) * long);
            decals.add(DECAL.line, this.spot, foe.facing, shot.radius + 0.12, long, color, { share });
          }
        }
        if (combat.targeting.target === foe) decals.add(DECAL.target, foe.renderPosition(alpha, at), 0, 0.95, 0.95, "#fff3c9");
      }
    }
    this.rings = this.rings.filter(ring => now - ring.born < ring.life);
    for (const ring of this.rings) decals.add(DECAL.ring, ring.at, 0, ring.radius, ring.radius, ring.color, { share: 1 - (1 - (now - ring.born) / ring.life) ** 2 });
    decals.end();

    let balls = 0;
    for (const shot of combat.shots) {
      if (!shot.live) continue;
      at.lerpVectors(shot.before, shot.at, alpha);
      const size = shot.radius * (0.92 + Math.sin(now * 30) * 0.08);
      this.balls.setMatrixAt(balls, this.matrix.makeScale(size, size, size).setPosition(at));
      balls += 1;
      for (let i = 0; i < ticks; i += 1) this.puffs.add(at.x + rand(-0.12, 0.12), at.y + rand(-0.12, 0.12), at.z + rand(-0.12, 0.12), rand(-0.3, 0.3), rand(0, 0.6), rand(-0.3, 0.3), { size: rand(0.14, 0.26), life: 0.45, color: pick(i % 2 ? EMBERS : ASH) });
    }
    this.balls.count = balls;
    this.balls.visible = balls > 0;
    if (balls) this.balls.instanceMatrix.needsUpdate = true;

    if (combat.resting) for (let i = 0; i < ticks; i += 1) this.puffs.add(feet.x + rand(-0.7, 0.7), feet.y + rand(0, 0.5), feet.z + rand(-0.7, 0.7), 0, rand(0.8, 1.6), 0, { size: 0.07, life: 0.9, kind: "spark", color: "#ffd76a", drag: 0.4 });
    this.slashes.update();
    this.puffs.update();
  }

  handle(event: CombatEvent, feet: THREE.Vector3) {
    switch (event.type) {
      case "beat": this.beat(this.combat.party.active.spec.id, event.name, event.beat, event.facing, feet); break;
      case "action": if (event.name === "dodge") this.dust(feet, 6); break;
      case "hit": this.spark(event.at, ELEMENT_COLORS[event.element], event.quiet ? 2 : event.heavy ? 9 : 5); break;
      case "reaction": this.steam(event.at, event.spec.radius); break;
      case "slain":
        for (let i = 0; i < 16; i += 1) { const a = rand(0, TWO_PI), v = rand(0.4, 2.2); this.puffs.add(event.at.x, event.at.y + rand(0.2, 1.3), event.at.z, Math.sin(a) * v, rand(0.6, 2.4), Math.cos(a) * v, { size: rand(0.18, 0.42), life: rand(0.6, 1.1), color: i % 4 ? pick(ASH) : pick(EMBERS), delay: rand(0.1, 0.45) }); }
        break;
      case "strike":
        if (event.foe.spec.arc) {
          this.at.copy(event.foe.position).y += 0.85;
          this.slashes.add(this.at, event.foe.facing, { outer: event.foe.spec.arc.reach, inner: 1.2, half: event.foe.spec.arc.angle / 2, color: "#ff6a3a", roll: 0.12, life: 0.24 });
        }
        break;
      case "burst": for (let i = 0; i < 9; i += 1) this.puffs.add(event.at.x, event.at.y, event.at.z, rand(-2.6, 2.6), rand(-1, 2.8), rand(-2.6, 2.6), { size: rand(0.12, 0.3), life: rand(0.3, 0.55), drag: 4, color: i % 2 ? pick(EMBERS) : pick(ASH) }); break;
      case "hurt": this.spark(event.at, "#ff4a32", 7); break;
      case "zone": this.ring(event.zone.at, event.zone.spec.radius * 1.15, 0.45, event.zone.spec.look === "fire" ? "#ffb347" : "#e4f6ff"); break;
      case "heal": for (let i = 0; i < 9; i += 1) this.puffs.add(feet.x + rand(-0.5, 0.5), feet.y + rand(0.1, 0.9), feet.z + rand(-0.5, 0.5), 0, rand(0.9, 1.8), 0, { size: rand(0.05, 0.09), life: rand(0.6, 1), kind: "spark", color: "#9cf0b4", drag: 0.6 }); break;
      case "swap": {
        const color = ELEMENT_COLORS[this.combat.party.active.spec.element];
        this.ring(feet, 1.5, 0.32, color);
        for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TWO_PI; this.puffs.add(feet.x + Math.sin(a) * 0.4, feet.y + rand(0.2, 1.5), feet.z + Math.cos(a) * 0.4, Math.sin(a) * 1.8, rand(0.4, 1.6), Math.cos(a) * 1.8, { size: 0.08, life: 0.4, kind: "spark", color, drag: 4 }); }
        break;
      }
    }
  }

  ring(at: THREE.Vector3, radius: number, life: number, color: string) { this.rings.push({ at: at.clone(), radius, life, color, born: vfxTime.value }); }

  private dust(at: THREE.Vector3, count: number, reach = 0.3) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI); this.puffs.add(at.x + Math.sin(a) * reach, at.y + 0.12, at.z + Math.cos(a) * reach, Math.sin(a) * rand(0.6, 1.8), rand(0.3, 0.9), Math.cos(a) * rand(0.6, 1.8), { size: rand(0.14, 0.3), life: rand(0.3, 0.55), color: "#efe0bd", drag: 4 }); }
  }

  /** Tia bắn ra từ chỗ trúng đòn. */
  private spark(at: THREE.Vector3, color: string, count: number) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(2, 5.5); this.puffs.add(at.x, at.y + rand(0.7, 1.2), at.z, Math.sin(a) * v, rand(0.5, 4), Math.cos(a) * v, { size: rand(0.06, 0.13), life: rand(0.22, 0.42), kind: "spark", color, drag: 3, gravity: 9 }); }
    if (count > 4) this.puffs.add(at.x, at.y + 0.95, at.z, 0, 0, 0, { size: count > 6 ? 0.62 : 0.42, life: 0.13, kind: "spark", color });
  }

  /** Nổ Hơi: vòng hơi bung ra, cột hơi bốc lên, tàn than văng theo. */
  private steam(at: THREE.Vector3, radius: number) {
    this.ring(at, radius * 1.25, 0.55, STEAM);
    this.ring(at, radius * 0.8, 0.4, "#ffb347");
    this.puffs.add(at.x, at.y + 0.9, at.z, 0, 0, 0, { size: 2.3, life: 0.16, kind: "spark", color: "#fff1c9" });
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * TWO_PI + rand(-0.1, 0.1), v = rand(7, 11.5);
      this.puffs.add(at.x + Math.sin(a) * 0.4, at.y + rand(0.25, 0.7), at.z + Math.cos(a) * 0.4, Math.sin(a) * v, rand(0.2, 1.6), Math.cos(a) * v, { size: rand(0.45, 0.85), life: rand(0.55, 0.95), color: pick(MISTS), drag: 3.1 });
    }
    for (let i = 0; i < 16; i += 1) this.puffs.add(at.x + rand(-0.6, 0.6), at.y + rand(0.2, 0.8), at.z + rand(-0.6, 0.6), rand(-1, 1), rand(3.5, 8.5), rand(-1, 1), { size: rand(0.5, 0.95), life: rand(0.7, 1.2), color: pick(MISTS), drag: 2.2, delay: rand(0, 0.1) });
    for (let i = 0; i < 22; i += 1) { const a = rand(0, TWO_PI), v = rand(3, 9); this.puffs.add(at.x, at.y + 0.8, at.z, Math.sin(a) * v, rand(3, 9), Math.cos(a) * v, { size: rand(0.07, 0.15), life: rand(0.6, 1), kind: "spark", color: pick(EMBERS), gravity: 13, drag: 1 }); }
  }

  private fillZone(center: THREE.Vector3, radius: number, fire: boolean) {
    const a = rand(0, TWO_PI), far = Math.sqrt(Math.random()) * radius * 0.92, x = center.x + Math.sin(a) * far, z = center.z + Math.cos(a) * far;
    if (fire) {
      this.puffs.add(x, center.y + 0.1, z, 0, rand(1.4, 3), 0, { size: rand(0.16, 0.38), life: rand(0.35, 0.65), color: pick(EMBERS), drag: 1.2 });
      if (Math.random() < 0.5) this.puffs.add(x, center.y + 0.2, z, rand(-0.4, 0.4), rand(2, 4), rand(-0.4, 0.4), { size: 0.06, life: 0.9, kind: "spark", color: pick(EMBERS), drag: 0.6 });
    } else if (Math.random() < 0.6) {
      this.puffs.add(x, center.y + rand(0.15, 0.7), z, rand(-0.4, 0.4), rand(0.1, 0.4), rand(-0.4, 0.4), { size: rand(0.5, 1), life: rand(1, 1.7), color: pick(MISTS), alpha: 0.42, drag: 0.5 });
    }
  }

  /** Vệt chém và hạt cho từng nhịp đòn của từng người. */
  private beat(hero: HeroId, name: ActionName, beat: number, facing: number, feet: THREE.Vector3) {
    const color = ELEMENT_COLORS[hero === "lam" ? "sound" : hero === "nhien" ? "ember" : "mist"], sin = Math.sin(facing), cos = Math.cos(facing);
    const cut = (height: number, options: Parameters<Slashes["add"]>[2] = {}, ahead = 0) => {
      this.at.set(feet.x + sin * ahead, feet.y + height, feet.z + cos * ahead);
      this.slashes.add(this.at, facing, { color, ...options });
    };
    const flames = (reach: number, half: number, count: number, up = 0) => {
      for (let i = 0; i < count; i += 1) { const a = facing + rand(-half, half), v = reach * rand(2, 4.4); this.puffs.add(feet.x + Math.sin(a) * 0.8, feet.y + rand(0.6, 1.2), feet.z + Math.cos(a) * 0.8, Math.sin(a) * v, rand(0, 1.4) + up, Math.cos(a) * v, { size: rand(0.18, 0.44), life: rand(0.25, 0.5), color: pick(EMBERS), drag: 4.2 }); }
    };
    const slam = (ahead: number, radius: number, colors: readonly string[]) => {
      this.at.set(feet.x + sin * ahead, feet.y, feet.z + cos * ahead);
      this.ring(this.at, radius, 0.4, colors[0]);
      this.dust(this.at, 8, 0.7);
      for (let i = 0; i < 12; i += 1) { const a = rand(0, TWO_PI), v = rand(2.5, 6); this.puffs.add(this.at.x, this.at.y + 0.2, this.at.z, Math.sin(a) * v, rand(1, 4), Math.cos(a) * v, { size: rand(0.18, 0.4), life: rand(0.35, 0.6), color: pick(colors), drag: 3.6 }); }
    };

    if (hero === "lam") {
      if (name === "hit1") cut(1, { roll: 0.28, way: 1 });
      else if (name === "hit2") cut(1, { roll: -0.28, way: -1 });
      else if (name === "hit3") cut(1.05, { roll: beat ? -0.65 : 0.65, way: beat ? -1 : 1, outer: 2.45 });
      else if (name === "hit4") { cut(0.95, { roll: 1.4, half: 1.3, outer: 2.8, way: 1, life: 0.32 }); cut(0.95, { roll: 1.75, half: 1.3, outer: 2.8, way: 1, life: 0.32 }); this.dust(feet, 7, 1.2); }
      else if (name === "heavy") cut(1, { roll: beat ? -0.8 : 0.8, half: 1.5, inner: 0.7, outer: 3.1, way: beat ? -1 : 1, life: 0.34 }, 0.3);
      else if (name === "skill") {
        // Sóng âm nối nhau chạy ra trước như dây diều rung
        for (let i = 0; i < 3; i += 1) cut(0.95, { inner: 0.75, outer: 1.5, half: 0.85, roll: i % 2 ? 0.4 : -0.4, way: beat % 2 ? 1 : -1, life: 0.32, delay: i * 0.05 }, beat * 0.8 + i * 2.3);
        for (let i = 0; i < 5; i += 1) { const far = rand(1, 7.5); this.puffs.add(feet.x + sin * far, feet.y + rand(0.6, 1.4), feet.z + cos * far, sin * 4 + rand(-1, 1), rand(-0.5, 1.5), cos * 4 + rand(-1, 1), { size: 0.08, life: 0.4, kind: "spark", color, drag: 2 }); }
      } else if (name === "ultimate") {
        const turn = facing + beat * 2.2;
        this.at.set(feet.x, feet.y + 0.7 + (beat % 3) * 0.35, feet.z);
        this.slashes.add(this.at, turn, { inner: 2, outer: 4.3, half: 2.6, roll: (beat % 2 ? 1 : -1) * 0.2, way: beat % 2 ? 1 : -1, life: 0.34, color });
        this.slashes.add(this.at, turn + Math.PI, { inner: 1, outer: 2.6, half: 2.2, roll: (beat % 2 ? -1 : 1) * 0.35, way: beat % 2 ? -1 : 1, life: 0.3, color: "#c9fff2" });
        if (beat === 0) this.ring(feet, 4.6, 0.5, color);
        this.dust(feet, 3, 2);
      }
    } else if (hero === "nhien") {
      if (name === "hit1") { cut(1, { half: 1.45, inner: 0.8, outer: 2.75, roll: 0.12, way: 1 }); flames(1.4, 1.1, 4); }
      else if (name === "hit2") { cut(1, { half: 1.45, inner: 0.8, outer: 2.75, roll: -0.12, way: -1 }); flames(1.4, 1.1, 4); }
      else if (name === "hit3") { cut(1.1, { half: 1.6, inner: 0.8, outer: 2.9, roll: 0.75, way: -1 }); flames(1.5, 1.2, 6, 1.5); }
      else if (name === "hit4") { slam(0.5, 3.3, EMBERS); flames(1.8, Math.PI, 14, 0.6); }
      else if (name === "heavy") { cut(0.95, { half: Math.PI * 0.98, inner: 1.3, outer: 3.35, way: 1, life: 0.3, roll: beat % 2 ? 0.1 : -0.1 }); flames(1.7, Math.PI, 9); }
      else if (name === "skill") {
        for (let i = 0; i < 3; i += 1) cut(0.9, { half: 0.95, inner: 1 + i * 1.3, outer: 2.2 + i * 1.6, way: 1, life: 0.36, delay: i * 0.06, color: EMBERS[i] });
        flames(4.4, 0.95, 38, 0.5);
      } else if (name === "ultimate") { slam(0, 5.8, EMBERS); flames(3.6, Math.PI, 42, 2.5); }
    } else {
      if (name === "hit1") cut(1, { half: 1, inner: 1.7, outer: 3.1, roll: 0.15, way: 1 });
      else if (name === "hit2") cut(1, { half: 1, inner: 1.7, outer: 3.1, roll: -0.15, way: -1 });
      else if (name === "hit3") {
        cut(1.05, { half: 0.35, inner: 0.6, outer: 3.7, life: 0.2 });
        cut(1.05, { half: 0.35, inner: 0.6, outer: 3.7, life: 0.2, roll: Math.PI / 2 });
      } else if (name === "hit4") { cut(1, { roll: 1.57, half: 1.2, inner: 1.4, outer: 3, life: 0.3 }); slam(1.8, 2.9, MISTS); }
      else if (name === "heavy") { cut(1, { roll: 1.57, half: 1.3, inner: 1.4, outer: 3.4, life: 0.34 }); slam(2.1, 3.6, MISTS); slam(2.1, 2.4, MISTS); }
      else if (name === "skill" || name === "ultimate") {
        const wide = name === "ultimate" ? 5 : 2;
        for (let i = 0; i < 22; i += 1) { const a = rand(0, TWO_PI), far = rand(0, wide); this.puffs.add(feet.x + Math.sin(a) * far, feet.y + (name === "ultimate" ? rand(3, 5) : 1.6), feet.z + Math.cos(a) * far, sin * 1.5, name === "ultimate" ? -rand(1, 3) : rand(0.5, 2), cos * 1.5, { size: rand(0.06, 0.12), life: rand(0.7, 1.2), kind: "spark", color: pick(MISTS), gravity: 4 }); }
      }
    }
  }
}
