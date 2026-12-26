import * as THREE from "three";
import { BULL, BULL_DUEL, CHARGE, FLOOD, MUD_WAVE, PILLAR } from "../data/bull";
import { COLORS } from "../data/world";
import type { BullDuel, BullDuelNews } from "../enemies/BullDuel";
import { EMBERS } from "./reactionVfx";
import type { Target } from "./Target";
import { DECAL, type Decals } from "./Decals";
import { WaveWalls, type Puffs } from "./vfxPools";
import { pick, rand } from "../core/random";

const WARN = "#ff4326", WARN_HOT = "#ff8a2a", MUD = ["#5b4031", "#8a6547", "#3f2b24"], CRUST = ["#94724e", "#77593d", "#b08f63"], FOAM = "#d9f5ee", TWO_PI = Math.PI * 2, FULL = 4;

export interface BullKit {
  readonly decals: Decals;
  readonly puffs: Puffs;
  ring(at: THREE.Vector3, radius: number, life: number, color: string): void;
  afflicted(at: THREE.Vector3, foe: Target, ticks: number): void;
}

/** Hiệu ứng của trận Trâu Bùn: vệt báo húc, sóng bùn, bùn bắn, cột vỡ, cửa nước chảy, bùn trôi đi. */
export class BullVfx {
  private readonly waves = new WaveWalls(4, "#6e4d37", "#c9a57a");
  readonly mesh = this.waves.mesh;
  private readonly at = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();

  constructor(private readonly kit: BullKit, private readonly duel: BullDuel) { this.mesh.name = "sóng bùn"; }

  update(alpha: number, ticks: number, target: Target | null) {
    const { duel, duel: { boss }, kit: { decals, puffs }, at, spot } = this;
    let walls = 0;
    boss.renderPosition(alpha, at);
    if (duel.active) {
      this.kit.afflicted(at, boss, ticks);
      if (target === boss) decals.add(DECAL.target, at, 0, BULL.radius + 0.8, BULL.radius + 0.8, "#fff3c9");
      if (boss.state === "windup") {
        const share = boss.time / boss.windup;
        if (boss.move === "charge") {
          // Vệt dài tới chỗ cú húc sẽ dừng: cột đá đầu tiên trên đường, hoặc mép đầm
          const long = this.path() / 2 + 0.8;
          spot.set(at.x + Math.sin(boss.facing) * long, at.y, at.z + Math.cos(boss.facing) * long);
          decals.add(DECAL.line, spot, boss.facing, CHARGE.reach + 0.15, long, boss.aimLocked ? WARN : WARN_HOT, { share });
          for (let i = 0; i < ticks; i += 1) this.mud(at.x - Math.sin(boss.facing) * -0.6 + rand(-0.6, 0.6), at.y + 0.1, at.z + Math.cos(boss.facing) * 0.6 + rand(-0.6, 0.6), 1, 1.6);
        } else decals.add(DECAL.sector, at, 0, 3, 3, WARN_HOT, { half: FULL, share });
      }
      if (boss.state === "charge") {
        for (let i = 0; i < ticks * 3; i += 1) { const side = rand(-1, 1); puffs.add(at.x + Math.cos(boss.facing) * side * 1.1, at.y + 0.15, at.z - Math.sin(boss.facing) * side * 1.1, Math.cos(boss.facing) * side * 3.5, rand(1.4, 4.2), -Math.sin(boss.facing) * side * 3.5, { size: rand(0.16, 0.42), life: rand(0.4, 0.75), color: pick(MUD), gravity: 9, drag: 1 }); }
      }
      for (const wave of duel.waves) {
        if (!wave.live || wave.wait > 0) continue;
        const radius = wave.before + (wave.radius - wave.before) * alpha, fade = Math.min(1, (MUD_WAVE.to - radius) / 1.5), floor = this.spot.copy(wave.at);
        floor.y += duel.flood * FLOOD.depth;
        decals.add(DECAL.wave, floor, 0, radius, radius, "#d9a25e", { half: MUD_WAVE.thick / radius, alpha: fade });
        this.waves.set(walls, floor, radius - 0.05, MUD_WAVE.clear * 1.25 * fade);
        walls += 1;
      }
      if (boss.state === "stunned") for (let i = 0; i < ticks; i += 1) { const a = rand(0, TWO_PI); puffs.add(at.x + Math.sin(boss.facing) * 1.7 + Math.sin(a) * 0.8, at.y + 2.9, at.z + Math.cos(boss.facing) * 1.7 + Math.cos(a) * 0.8, Math.cos(a) * 1.6, 0.2, -Math.sin(a) * 1.6, { size: 0.12, life: 0.5, kind: "spark", color: "#fff3a0", drag: 1 }); }
      if (boss.second && ticks && Math.random() < 0.6) puffs.add(at.x + rand(-1, 1), at.y + rand(1, 2.4), at.z + rand(-1, 1), rand(-0.3, 0.3), rand(0.8, 1.8), rand(-0.3, 0.3), { size: rand(0.06, 0.12), life: rand(0.6, 1.1), kind: "spark", color: pick(EMBERS), drag: 0.5 });
      // Bọt bùn nổi lên khắp sân khi ngập
      if (duel.flood > 0.3 && ticks) { const a = rand(0, TWO_PI), far = Math.sqrt(Math.random()) * 14; puffs.add(BULL_DUEL.center.x + Math.sin(a) * far, BULL_DUEL.floor + duel.flood * FLOOD.depth + 0.05, BULL_DUEL.center.z + Math.cos(a) * far, 0, rand(0.1, 0.4), 0, { size: rand(0.1, 0.24), life: rand(0.5, 0.9), color: MUD[1], drag: 1 }); }
      // Cửa đang mở: nước trong ùa ra, bùn bị hút về phía cửa
      for (const { at: door, turn, left } of duel.sluices) if (left > 0) for (let i = 0; i < ticks * 2; i += 1) { const side = rand(-0.7, 0.7); puffs.add(door.x + Math.cos(turn) * side, door.y + rand(0.2, 0.7), door.z - Math.sin(turn) * side, -Math.sin(turn) * rand(1, 3), rand(0.2, 1.2), -Math.cos(turn) * rand(1, 3), { size: rand(0.14, 0.32), life: rand(0.35, 0.6), color: i % 3 ? FOAM : "#7fb9ae", gravity: 4, drag: 0.8 }); }
    } else if (boss.state === "dying") {
      // Bùn chảy xuống, nước trong bắn lên
      for (let i = 0; i < ticks * 3; i += 1) { const a = rand(0, TWO_PI); puffs.add(at.x + Math.sin(a) * rand(0.3, 1.2), at.y + rand(0.6, 2.4), at.z + Math.cos(a) * rand(0.3, 1.4), Math.sin(a) * 0.8, rand(-1, 1.4), Math.cos(a) * 0.8, { size: rand(0.14, 0.34), life: rand(0.5, 0.9), color: Math.random() < 1 - boss.time / BULL.dying ? pick(MUD) : FOAM, gravity: 7, drag: 0.6 }); }
    } else if (boss.state === "asleep" && ticks && Math.random() < 0.12) this.mud(at.x + rand(-0.4, 0.4), at.y + 0.1, at.z + Math.cos(boss.facing) * 1.9 + rand(-0.2, 0.2), 2, 0.7);
    this.waves.end(walls);
  }

  /** Quãng đường cú húc sẽ chạy theo hướng hiện tại. */
  private path() {
    const { boss, pillars } = this.duel, { position, facing } = boss, { center } = BULL_DUEL, sin = Math.sin(facing), cos = Math.cos(facing);
    const ox = position.x - center.x, oz = position.z - center.z, along = ox * sin + oz * cos, rest = Math.max(0, CHARGE.roam ** 2 - ox * ox - oz * oz + along * along);
    let far = Math.max(1, Math.sqrt(rest) - along) + CHARGE.ahead;
    for (const { at, standing } of pillars) {
      if (!standing) continue;
      const dx = at.x - position.x, dz = at.z - position.z, ahead = dx * sin + dz * cos, off = Math.abs(dx * cos - dz * sin);
      if (ahead > 0 && off < PILLAR.radius + 0.95) far = Math.min(far, ahead);
    }
    return far;
  }

  private mud(x: number, y: number, z: number, count: number, force: number, colors: readonly string[] = MUD) {
    for (let i = 0; i < count; i += 1) { const a = rand(0, TWO_PI), v = rand(0.3, 1) * force; this.kit.puffs.add(x + Math.sin(a) * 0.2, y, z + Math.cos(a) * 0.2, Math.sin(a) * v, rand(0.5, 1.2) * force, Math.cos(a) * v, { size: rand(0.12, 0.36), life: rand(0.45, 0.95), color: pick(colors), gravity: 11, drag: 0.7 }); }
  }

  handle(what: BullDuelNews) {
    const { duel: { boss, last }, kit, at } = this;
    at.copy(boss.position);
    if (what === "wake") { this.mud(at.x, at.y + 0.3, at.z, 34, 6); kit.ring(at, 6, 0.9, MUD[1]); }
    else if (what === "charge") { this.mud(at.x, at.y + 0.2, at.z, 14, 4); kit.ring(at, 2.6, 0.3, "#ffd9a0"); }
    else if (what === "stomp") { this.mud(at.x, at.y + 0.2, at.z, 30, 6.5); kit.ring(at, 4, 0.45, "#ffd9a0"); }
    else if (what === "halt") this.mud(at.x + Math.sin(boss.facing) * 1.2, at.y + 0.2, at.z + Math.cos(boss.facing) * 1.2, 12, 4);
    else if (what === "pillar") {
      for (let i = 0; i < 34; i += 1) { const a = rand(0, TWO_PI), v = rand(1.5, 6); kit.puffs.add(last.x, last.y + rand(0.3, PILLAR.height), last.z, Math.sin(a) * v, rand(1, 5), Math.cos(a) * v, { size: rand(0.16, 0.5), life: rand(0.6, 1.2), color: pick(COLORS.rock), gravity: 12, drag: 0.7 }); }
      for (let i = 0; i < 16; i += 1) { const a = rand(0, TWO_PI); kit.puffs.add(last.x, last.y + rand(0.2, 1.6), last.z, Math.sin(a) * rand(0.6, 2.4), rand(0.3, 1.4), Math.cos(a) * rand(0.6, 2.4), { size: rand(0.5, 1.1), life: rand(0.7, 1.3), color: "#d9cdb8", drag: 1.8 }); }
      kit.ring(last, 4.5, 0.5, "#fff0b0");
    } else if (what === "regrow") { this.mud(last.x, last.y + 0.1, last.z, 16, 2.6, CRUST); kit.ring(last, 2, 0.7, "#e8d3a4"); }
    else if (what === "chip") { this.mud(at.x, at.y + 1.8, at.z, 6, 3, CRUST); kit.ring(at, 2.1, 0.25, "#fff0b0"); }
    else if (what === "crack") { this.mud(at.x, at.y + 1.8, at.z, 14, 5, CRUST); kit.ring(at, 2.8, 0.4, "#fff0b0"); }
    else if (what === "stun") { this.mud(at.x, at.y + 1.8, at.z, 20, 6, CRUST); kit.ring(at, 4.5, 0.6, "#fff0b0"); }
    else if (what === "mend") kit.ring(at, 2.6, 0.5, CRUST[2]);
    else if (what === "break") { this.mud(at.x, at.y + 1.8, at.z, 26, 6, CRUST); kit.ring(at, 3.4, 1, MUD[1]); }
    else if (what === "second") { this.mud(at.x, at.y + 0.4, at.z, 34, 7); kit.ring(at, 14, 1.4, MUD[1]); }
    else if (what === "open") kit.ring(last, 3, 0.7, "#7ff0dc");
    else if (what === "clog") this.mud(last.x, last.y + 0.4, last.z, 18, 3);
    else if (what === "down") {
      kit.ring(at, 9, 1.3, "#7ff0dc");
      for (let i = 0; i < 40; i += 1) { const a = rand(0, TWO_PI), far = rand(0.4, 2.2); kit.puffs.add(at.x + Math.sin(a) * far, at.y + rand(0.2, 1.6), at.z + Math.cos(a) * far, 0, rand(0.8, 2.6), 0, { size: rand(0.08, 0.18), life: rand(0.9, 1.7), kind: "spark", color: i % 3 ? "#9ff7e6" : "#ffffff", drag: 0.6, delay: rand(0.4, 2.4) }); }
    }
  }
}
