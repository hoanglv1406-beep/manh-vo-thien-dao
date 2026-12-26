import * as THREE from "three";
import type { HeroId, Zone } from "../data/characters";
import { ELEMENT_COLORS } from "../data/combat";
import type { Combat, CombatEvent } from "./Combat";
import type { Target } from "./Target";
import type { ActionName } from "./Fighter";
import { BOSS, SLAM, SWEEP, WAVE } from "../data/boss";
import type { DuelNews } from "../enemies/Duel";
import { EMBERS, INKS, MISTS, REACTION_VFX, type Stamp } from "./reactionVfx";
import { BullVfx } from "./BullVfx";
import { HeroVfx, type HeroKit } from "./HeroVfx";
import { DECAL, Decals } from "./Decals";
import { Puffs, Slashes, vfxTime, WaveWalls } from "./vfxPools";
import { pick, rand } from "../core/random";

const WARN = "#ff4326", WARN_HOT = "#ff8a2a";
const ASH = ["#5b4b4d", "#3d3234", "#7a6664"];
const BELL = "#ffb347", SHARDS = ["#8fb9a8", "#b4d3c4", "#5f8a7c"], CLAYS = ["#9c5138", "#74382a", "#c9a98a"];
/** Hình quạt khép kín thành hình tròn. */
const FULL = 4;
const TWO_PI = Math.PI * 2;

/** Hình trên đất của từng loại vùng. thick: vùng rộng thì gấp mấy lần hạt. */
const ZONES: Record<Zone["look"], { kind: number; color: string; thick: number }> = {
  fire: { kind: DECAL.fire, color: "#ff5a22", thick: 1 }, mist: { kind: DECAL.mist, color: "#bfe6ff", thick: 1 },
  ink: { kind: DECAL.ink, color: "#1c1430", thick: 2 }, stars: { kind: DECAL.sun, color: "#ffd966", thick: 1 },
};

interface Mark extends Stamp { at: THREE.Vector3; radius: number; born: number }

/** Hiệu ứng chiến đấu. Mọi mesh dựng sẵn, lúc đánh chỉ ghi số vào các ô có sẵn. */
export class CombatVfx implements HeroKit {
  readonly group = new THREE.Group();
  private readonly slashes = new Slashes(40);
  /** Dùng chung cho cả hiệu ứng khám phá. */
  readonly puffs = new Puffs(460);
  readonly decals: Decals;
  private readonly balls: THREE.InstancedMesh;
  private readonly walls = new WaveWalls(4);
  private readonly heroes: HeroVfx;
  private readonly bull: BullVfx | null;
  private stamps: Mark[] = [];
  private readonly at = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private emit = 0;

  constructor(private readonly combat: Combat, ground: (x: number, z: number) => number) {
    // Sân ngập thì hình trên đất nằm trên mặt bùn.
    this.decals = new Decals(40, (x, z) => ground(x, z) + (combat.bull?.mud(x, z) ?? 0));
    this.balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: "#ffbe73" }), combat.shots.length);
    this.balls.frustumCulled = false;
    this.balls.name = "cầu tro";
    this.group.name = "hiệu ứng chiến đấu";
    this.heroes = new HeroVfx(this, combat, ground);
    this.bull = combat.bull && new BullVfx(this, combat.bull);
    if (this.bull) this.group.add(this.bull.mesh);
    this.group.add(this.slashes.mesh, this.puffs.mesh, this.decals.mesh, this.balls, this.walls.mesh, this.heroes.group);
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
      const { look, radius } = spec, { kind, color, thick } = ZONES[look], grown = Math.min(1, (spec.time - left) / 0.25), fade = Math.min(1, left / 0.5);
      decals.add(kind, center, 0, radius * grown, radius * grown, color, { alpha: fade });
      // Vùng rộng thì nhiều hạt hơn, để không trông thưa.
      for (let i = 0; i < ticks * (radius > 4 ? thick : 1); i += 1) if (look === "ink" || look === "stars") this.heroes.fillZone(look, center, radius); else this.fillZone(center, radius, look === "fire");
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
        this.afflicted(foe.renderPosition(alpha, at), foe, ticks);
        if (combat.targeting.target === foe) decals.add(DECAL.target, foe.renderPosition(alpha, at), 0, 0.95, 0.95, "#fff3c9");
      }
    }
    this.drawDuel(alpha, ticks);
    this.bull?.update(alpha, ticks, combat.targeting.target);
    this.stamps = this.stamps.filter(({ born, life }) => now - born < life);
    for (const { kind, at: center, facing = 0, radius, color, born, life, inward } of this.stamps) {
      const age = (now - born) / life;
      if (age < 0) continue;
      const share = inward ? (1 - age) ** 1.5 : 1 - (1 - age) ** 2;
      // Vòng tự tan theo tiến độ; các hình khác nở nhanh rồi mờ dần ở cuối.
      if (kind === DECAL.ring) decals.add(kind, center, facing, radius, radius, color, inward ? { share, half: 1 } : { share });
      else { const size = radius * Math.min(1, 0.35 + age * 5); decals.add(kind, center, facing, size, size, color, { share: Math.min(1, age * 6), alpha: Math.min(1, (1 - age) * 2.5) }); }
    }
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
    this.heroes.update(alpha, feet, ticks);
    this.slashes.update();
    this.puffs.update();
  }

  handle(event: CombatEvent, feet: THREE.Vector3) {
    this.heroes.handle(event, feet);
    switch (event.type) {
      case "beat": this.beat(this.combat.party.active.spec.id, event.name, event.beat, event.facing, feet); break;
      case "action": if (event.name === "dodge") this.dust(feet, 6); break;
      case "shell":
        for (let i = 0; i < 18; i += 1) { const a = rand(0, TWO_PI), v = rand(1.4, 4); this.puffs.add(event.at.x, event.at.y + rand(0.3, 1), event.at.z, Math.sin(a) * v, rand(1.4, 4), Math.cos(a) * v, { size: rand(0.1, 0.26), life: rand(0.5, 0.95), color: i % 3 ? "#8a6a4a" : "#c2a074", gravity: 9, drag: 0.8 }); }
        break;
      case "hit": if (event.dull) { this.spark(event.at, "#d9cdb8", 4); break; } this.spark(event.at, ELEMENT_COLORS[event.element], event.quiet ? 2 : event.heavy ? 9 : 5); break;
      case "reaction": REACTION_VFX[event.spec.id](this, event.at, event.spec); break;
      case "spread":
        // Vệt lửa mực bò từ con này sang con kia
        for (let i = 0; i < 14; i += 1) { const t = i / 13; this.puffs.add(event.from.x + (event.to.x - event.from.x) * t, event.from.y + 0.15 + (event.to.y - event.from.y) * t, event.from.z + (event.to.z - event.from.z) * t, rand(-0.3, 0.3), rand(0.6, 1.8), rand(-0.3, 0.3), { size: rand(0.18, 0.36), life: rand(0.4, 0.7), color: i % 2 ? pick(INKS) : pick(EMBERS), delay: t * 0.22 }); }
        break;
      case "slain":
        for (let i = 0; i < 16; i += 1) { const a = rand(0, TWO_PI), v = rand(0.4, 2.2); this.puffs.add(event.at.x, event.at.y + rand(0.2, 1.3), event.at.z, Math.sin(a) * v, rand(0.6, 2.4), Math.cos(a) * v, { size: rand(0.18, 0.42), life: rand(0.6, 1.1), color: i % 4 ? pick(ASH) : pick(EMBERS), delay: rand(0.1, 0.45) }); }
        break;
      case "strike":
        if (event.foe.spec.arc) {
          this.at.copy(event.foe.position).y += 0.85;
          this.slashes.add(this.at, event.foe.facing, { outer: event.foe.spec.arc.reach, inner: 1.2, half: event.foe.spec.arc.angle / 2, color: "#ff6a3a", roll: 0.12, life: 0.24 });
        }
        break;
      case "duel": this.duelNews(event.what); break;
      case "bull": this.bull?.handle(event.what); break;
      case "burst": for (let i = 0; i < 9; i += 1) this.puffs.add(event.at.x, event.at.y, event.at.z, rand(-2.6, 2.6), rand(-1, 2.8), rand(-2.6, 2.6), { size: rand(0.12, 0.3), life: rand(0.3, 0.55), drag: 4, color: i % 2 ? pick(EMBERS) : pick(ASH) }); break;
      case "hurt": this.spark(event.at, "#ff4a32", 7); break;
      case "zone": this.ring(event.zone.at, event.zone.spec.radius * 1.15, 0.45, ELEMENT_COLORS[event.zone.spec.element]); break;
      case "heal": for (let i = 0; i < 9; i += 1) this.puffs.add(feet.x + rand(-0.5, 0.5), feet.y + rand(0.1, 0.9), feet.z + rand(-0.5, 0.5), 0, rand(0.9, 1.8), 0, { size: rand(0.05, 0.09), life: rand(0.6, 1), kind: "spark", color: "#9cf0b4", drag: 0.6 }); break;
      case "swap": {
        const color = ELEMENT_COLORS[this.combat.party.active.spec.element];
        this.ring(feet, 1.5, 0.32, color);
        for (let i = 0; i < 12; i += 1) { const a = (i / 12) * TWO_PI; this.puffs.add(feet.x + Math.sin(a) * 0.4, feet.y + rand(0.2, 1.5), feet.z + Math.cos(a) * 0.4, Math.sin(a) * 1.8, rand(0.4, 1.6), Math.cos(a) * 1.8, { size: 0.08, life: 0.4, kind: "spark", color, drag: 4 }); }
        break;
      }
    }
  }

  /** Báo hiệu của trùm và sóng chuông trên mặt sân. */
  private drawDuel(alpha: number, ticks: number) {
    const { combat: { duel, targeting }, decals, at, spot } = this;
    let walls = 0;
    if (duel?.active) {
      const { boss } = duel;
      boss.renderPosition(alpha, at);
      this.afflicted(at, boss, ticks);
      if (targeting.target === boss) decals.add(DECAL.target, at, 0, BOSS.radius + 0.75, BOSS.radius + 0.75, "#fff3c9");
      if (boss.state === "windup") {
        const share = boss.time / boss.windup, color = boss.aimLocked && boss.move !== "wave" ? WARN : WARN_HOT;
        if (boss.move === "slam") decals.add(DECAL.sector, spot.set(at.x + Math.sin(boss.facing) * boss.ahead, at.y, at.z + Math.cos(boss.facing) * boss.ahead), 0, SLAM.reach, SLAM.reach, color, { half: FULL, share });
        if (boss.move === "sweep") decals.add(DECAL.sector, at, boss.facing, SWEEP.reach, SWEEP.reach, color, { half: SWEEP.angle / 2, share });
        if (boss.move === "wave") {
          decals.add(DECAL.sector, at, 0, 2.6, 2.6, BELL, { half: FULL, share });
          // Ánh đồng bị hút về phía chuông
          for (let i = 0; i < ticks * 2; i += 1) { const a = rand(0, TWO_PI), far = rand(2.4, 4.5); this.puffs.add(at.x + Math.sin(a) * far, at.y + rand(0.4, 3.4), at.z + Math.cos(a) * far, -Math.sin(a) * far * 2, rand(-0.5, 1), -Math.cos(a) * far * 2, { size: rand(0.07, 0.13), life: 0.4, kind: "spark", color: BELL, drag: 0.6 }); }
        }
      }
      for (const wave of duel.waves) {
        if (!wave.live || wave.wait > 0) continue;
        const radius = wave.before + (wave.radius - wave.before) * alpha, fade = Math.min(1, (WAVE.to - radius) / 1.5);
        decals.add(DECAL.wave, wave.at, 0, radius, radius, BELL, { half: WAVE.thick / radius, alpha: fade });
        this.walls.set(walls, wave.at, radius - 0.05, WAVE.clear * 1.15 * fade);
        walls += 1;
      }
      if (boss.state === "stunned") for (let i = 0; i < ticks; i += 1) { const a = this.emit * 9 + rand(0, TWO_PI); this.puffs.add(at.x + Math.sin(a) * 0.9, at.y + 3.5, at.z + Math.cos(a) * 0.9 + 0.5, Math.cos(a) * 1.6, 0.2, -Math.sin(a) * 1.6, { size: 0.12, life: 0.5, kind: "spark", color: "#fff3a0", drag: 1 }); }
      if (boss.second && ticks && Math.random() < 0.7) this.puffs.add(at.x + rand(-0.9, 0.9), at.y + rand(1, 3.4), at.z + rand(-0.7, 0.7), rand(-0.3, 0.3), rand(0.8, 1.8), rand(-0.3, 0.3), { size: rand(0.06, 0.12), life: rand(0.6, 1.1), kind: "spark", color: pick(EMBERS), drag: 0.5 });
    }
    this.walls.end(walls);
  }

  /** Mảnh văng ra từ thân tượng. */
  private chips(at: THREE.Vector3, count: number, colors: readonly string[], force: number, high = 2.4) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(0.35, 1) * force; this.puffs.add(at.x + Math.sin(a) * 0.9, at.y + rand(0.8, high + 1), at.z + Math.cos(a) * 0.9, Math.sin(a) * v, rand(1, 6), Math.cos(a) * v, { size: rand(0.12, 0.34), life: rand(0.7, 1.3), color: pick(colors), gravity: 13, drag: 0.6 }); }
  }

  private duelNews(what: DuelNews) {
    const { duel } = this.combat;
    if (!duel) return;
    const { boss, guards } = duel, at = boss.position, spot = this.spot;
    if (what === "wake") { this.dust(at, 18, 1.4); this.ring(at, 5, 0.9, BELL); this.chips(at, 10, CLAYS, 2); }
    else if (what === "strike") {
      if (boss.move === "slam") {
        spot.set(at.x + Math.sin(boss.facing) * boss.ahead, at.y, at.z + Math.cos(boss.facing) * boss.ahead);
        this.ring(spot, SLAM.reach * 1.2, 0.45, "#ffd9a0");
        this.dust(spot, 20, 1);
        for (let i = 0; i < 16; i += 1) { const a = rand(0, TWO_PI), v = rand(3, 7); this.puffs.add(spot.x, spot.y + 0.2, spot.z, Math.sin(a) * v, rand(2, 6), Math.cos(a) * v, { size: rand(0.14, 0.4), life: rand(0.4, 0.8), color: pick(CLAYS), gravity: 11, drag: 1.4 }); }
      } else if (boss.move === "sweep") {
        for (const [high, inner] of [[0.7, 2.6], [1.3, 3.2]]) this.slashes.add(spot.set(at.x, at.y + high, at.z), boss.facing, { outer: SWEEP.reach, inner, half: SWEEP.angle / 2, color: "#ffc48a", life: 0.34, way: 1 });
        for (let i = 0; i < 14; i += 1) { const a = boss.facing + rand(-1, 1) * SWEEP.angle / 2, far = rand(2.5, 5); this.puffs.add(at.x + Math.sin(a) * far, at.y + 0.15, at.z + Math.cos(a) * far, Math.cos(a) * 3, rand(0.4, 1.4), -Math.sin(a) * 3, { size: rand(0.2, 0.42), life: rand(0.35, 0.65), color: "#d9cdb8", drag: 3 }); }
      } else {
        this.puffs.add(at.x + Math.sin(boss.facing) * 1.1, at.y + 2.6, at.z + Math.cos(boss.facing) * 1.1, 0, 0, 0, { size: 1.5, life: 0.18, kind: "spark", color: "#ffe9b0" });
        this.dust(at, 16, 1.3);
      }
    } else if (what === "chip") { this.chips(at, 6, SHARDS, 3); this.ring(at, 1.9, 0.25, "#fff0b0"); }
    else if (what === "crack") { this.chips(at, 14, SHARDS, 5); this.ring(at, 2.6, 0.4, "#fff0b0"); }
    else if (what === "stun") { this.chips(at, 26, SHARDS, 7); this.dust(at, 16, 1.4); this.ring(at, 4.5, 0.6, "#fff0b0"); }
    else if (what === "mend") this.ring(at, 2.4, 0.5, SHARDS[1]);
    else if (what === "break") this.ring(at, 3, 1, BELL);
    else if (what === "second") { this.chips(at, 24, CLAYS, 4); this.ring(at, 7, 0.8, "#ff8a2a"); }
    else if (what === "summon") for (const foe of guards.foes) { this.ring(foe.position, 1.6, 0.6, "#ff8a2a"); for (let i = 0; i < 12; i += 1) this.puffs.add(foe.position.x + rand(-0.4, 0.4), foe.position.y + rand(0, 0.5), foe.position.z + rand(-0.4, 0.4), rand(-0.6, 0.6), rand(1.5, 4), rand(-0.6, 0.6), { size: rand(0.25, 0.55), life: rand(0.5, 1), color: i % 3 ? pick(ASH) : pick(EMBERS), drag: 1.6 }); }
    else if (what === "down") {
      this.chips(at, 40, CLAYS, 6);
      this.ring(at, 8, 1.2, "#7ff0dc");
      for (let i = 0; i < 40; i += 1) { const a = rand(0, TWO_PI), far = rand(0.4, 1.8); this.puffs.add(at.x + Math.sin(a) * far, at.y + rand(0.2, 1), at.z + Math.cos(a) * far, Math.sin(a) * rand(0.6, 2.4), rand(0.4, 2), Math.cos(a) * rand(0.6, 2.4), { size: rand(0.4, 1), life: rand(1, 1.9), color: pick(CLAYS), drag: 1.5, delay: rand(0.8, 2.6) }); }
    }
  }

  // Hàm mũi tên: các hiệu ứng trong reactionVfx lấy riêng ring, stamp ra dùng nên phải giữ được this.
  readonly ring = (at: THREE.Vector3, radius: number, life: number, color: string) => { this.stamp(at, radius, { kind: DECAL.ring, life, color }); };
  readonly stamp = (at: THREE.Vector3, radius: number, stamp: Stamp) => { this.stamps.push({ ...stamp, at: at.clone(), radius, born: vfxTime.value + (stamp.delay ?? 0) }); };

  /** Dấu hiệu kéo dài trên địch: vết nứt dưới chân khi đang yếu, lửa viền mực khi lửa còn lan được. */
  readonly afflicted = (at: THREE.Vector3, { weak, burn, blind, spec: { radius, height } }: Target, ticks: number) => {
    if (blind > 0) this.heroes.blinded(at, height, radius, ticks);
    if (weak.left > 0 && weak.by === "light") {
      this.decals.add(DECAL.sun, at, 0, radius + 0.75, radius + 0.75, "#ffd966", { alpha: Math.min(1, weak.left * 2) });
      if (ticks && Math.random() < 0.5) this.puffs.add(at.x + rand(-radius, radius), at.y + rand(0.2, height), at.z + rand(-radius, radius), 0, rand(0.4, 1.2), 0, { size: 0.08, life: 0.6, kind: "spark", color: "#ffe27a", drag: 0.5 });
    } else if (weak.left > 0) this.decals.add(DECAL.crack, at, 1.3, radius + 0.7, radius + 0.7, "#4a2418", { alpha: Math.min(1, weak.left * 2) });
    if (burn.left <= 0) return;
    const ink = burn.spread > 0;
    if (ink) this.decals.add(DECAL.inkfire, at, 0, radius + 0.6, radius + 0.6, "#ff5a22", { alpha: Math.min(1, burn.left * 2) });
    for (let i = 0; i < ticks; i += 1) if (Math.random() < 0.6) this.puffs.add(at.x + rand(-radius, radius), at.y + rand(0.1, height * 0.7), at.z + rand(-radius, radius), rand(-0.2, 0.2), rand(1, 2.4), rand(-0.2, 0.2), { size: rand(0.12, 0.3), life: rand(0.35, 0.6), color: ink && i % 2 ? pick(INKS) : pick(EMBERS), drag: 1.2 });
  };

  readonly slash = (at: THREE.Vector3, facing: number, options: Parameters<Slashes["add"]>[2]) => { this.slashes.add(at, facing, options); };

  private dust(at: THREE.Vector3, count: number, reach = 0.3) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI); this.puffs.add(at.x + Math.sin(a) * reach, at.y + 0.12, at.z + Math.cos(a) * reach, Math.sin(a) * rand(0.6, 1.8), rand(0.3, 0.9), Math.cos(a) * rand(0.6, 1.8), { size: rand(0.14, 0.3), life: rand(0.3, 0.55), color: "#efe0bd", drag: 4 }); }
  }

  /** Tia bắn ra từ chỗ trúng đòn. */
  private spark(at: THREE.Vector3, color: string, count: number) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(2, 5.5); this.puffs.add(at.x, at.y + rand(0.7, 1.2), at.z, Math.sin(a) * v, rand(0.5, 4), Math.cos(a) * v, { size: rand(0.06, 0.13), life: rand(0.22, 0.42), kind: "spark", color, drag: 3, gravity: 9 }); }
    if (count > 4) this.puffs.add(at.x, at.y + 0.95, at.z, 0, 0, 0, { size: count > 6 ? 0.62 : 0.42, life: 0.13, kind: "spark", color });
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
    if (this.heroes.beat(hero, { name, beat, facing, feet })) return;
    const color = ELEMENT_COLORS[this.combat.party.active.spec.element], sin = Math.sin(facing), cos = Math.cos(facing);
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
