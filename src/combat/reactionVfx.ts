import type * as THREE from "three";
import type { ReactionId, ReactionSpec } from "../data/combat";
import type { DECAL, Puffs } from "./vfxPools";

const TWO_PI = Math.PI * 2;
export const EMBERS = ["#ff7a35", "#ffb347", "#ffd98a", "#e8452a"], MISTS = ["#f4fbff", "#cfeaff", "#a9dcff"];
export const POTS = ["#c9743f", "#e0a067", "#9c5138", "#f0c79a"], INKS = ["#2a2140", "#3d2f63", "#191329"];
const RAINBOW = ["#ff6b6b", "#ffa94d", "#ffe066", "#69db7c", "#4dabf7", "#9775fa"], SOUND = "#5fe0cf";
export const rand = (low: number, high: number) => low + Math.random() * (high - low);
export const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export interface Stamp {
  kind: (typeof DECAL)[keyof typeof DECAL];
  life: number; color: string;
  /** Vòng co vào thay vì tỏa ra. */
  inward?: boolean;
  delay?: number; facing?: number;
}
/** Đồ nghề của CombatVfx: vòng tỏa ra, hình in trên đất một lúc rồi tan, hạt. */
export interface VfxKit {
  puffs: Puffs;
  ring(at: THREE.Vector3, radius: number, life: number, color: string): void;
  stamp(at: THREE.Vector3, radius: number, stamp: Stamp): void;
}

type Draw = (kit: VfxKit, at: THREE.Vector3, spec: ReactionSpec) => void;

/** Mỗi phản ứng một hiệu ứng, nhìn thoáng là phân biệt được: hình trên đất, màu, và hướng hạt bay đều khác nhau. */
export const REACTION_VFX: Record<ReactionId, Draw> = {
  /** Vòng hơi bung ra, cột hơi bốc lên, tàn than văng theo. */
  steam({ puffs, ring }, at, { radius }) {
    ring(at, radius * 1.25, 0.55, "#ffffff");
    ring(at, radius * 0.8, 0.4, "#ffb347");
    puffs.add(at.x, at.y + 0.9, at.z, 0, 0, 0, { size: 2.3, life: 0.16, kind: "spark", color: "#fff1c9" });
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * TWO_PI + rand(-0.1, 0.1), v = rand(7, 11.5);
      puffs.add(at.x + Math.sin(a) * 0.4, at.y + rand(0.25, 0.7), at.z + Math.cos(a) * 0.4, Math.sin(a) * v, rand(0.2, 1.6), Math.cos(a) * v, { size: rand(0.45, 0.85), life: rand(0.55, 0.95), color: pick(MISTS), drag: 3.1 });
    }
    for (let i = 0; i < 16; i += 1) puffs.add(at.x + rand(-0.6, 0.6), at.y + rand(0.2, 0.8), at.z + rand(-0.6, 0.6), rand(-1, 1), rand(3.5, 8.5), rand(-1, 1), { size: rand(0.5, 0.95), life: rand(0.7, 1.2), color: pick(MISTS), drag: 2.2, delay: rand(0, 0.1) });
    for (let i = 0; i < 22; i += 1) { const a = rand(0, TWO_PI), v = rand(3, 9); puffs.add(at.x, at.y + 0.8, at.z, Math.sin(a) * v, rand(3, 9), Math.cos(a) * v, { size: rand(0.07, 0.15), life: rand(0.6, 1), kind: "spark", color: pick(EMBERS), gravity: 13, drag: 1 }); }
  },

  /** Đất nứt toác thành tia, mảnh gốm bật lên rồi rơi xuống. */
  shatter({ puffs, ring, stamp }, at, { radius }) {
    stamp(at, radius * 1.15, { kind: 7, life: 2.4, color: "#4a2418", facing: rand(0, TWO_PI) });
    ring(at, radius, 0.3, "#ffe2bd");
    puffs.add(at.x, at.y + 0.9, at.z, 0, 0, 0, { size: 1.5, life: 0.12, kind: "spark", color: "#d8fff6" });
    for (let i = 0; i < 34; i += 1) { const a = rand(0, TWO_PI), v = rand(1.5, 6); puffs.add(at.x + Math.sin(a) * 0.3, at.y + rand(0.3, 1.5), at.z + Math.cos(a) * 0.3, Math.sin(a) * v, rand(2.5, 8), Math.cos(a) * v, { size: rand(0.1, 0.3), life: rand(0.7, 1.15), kind: "shard", color: pick(POTS), gravity: 17, drag: 0.4 }); }
    for (let i = 0; i < 10; i += 1) { const a = rand(0, TWO_PI); puffs.add(at.x, at.y + 0.15, at.z, Math.sin(a) * rand(2, 5), rand(0.2, 0.8), Math.cos(a) * rand(2, 5), { size: rand(0.3, 0.55), life: rand(0.4, 0.7), color: "#e6cfae", drag: 3.4 }); }
  },

  /** Đĩa đen khép dần trong viền sáng, hút bụi mực vào, rồi lóe tia khi khép hẳn. */
  eclipse({ puffs, stamp }, at, { radius }) {
    puffs.add(at.x, at.y + 2.5, at.z, 0, 0.25, 0, { size: 1.9, life: 1.5, kind: "eclipse", color: "#ffe27a", drag: 0.5 });
    stamp(at, radius, { kind: 9, life: 1.3, color: "#1c1430" });
    stamp(at, radius, { kind: 2, life: 0.75, color: "#ffe27a", inward: true });
    for (let i = 0; i < 26; i += 1) { const a = rand(0, TWO_PI), far = rand(2.2, radius + 0.6); puffs.add(at.x + Math.sin(a) * far, at.y + rand(0.2, 2.6), at.z + Math.cos(a) * far, -Math.sin(a) * far * 2.4, rand(0.4, 1.6), -Math.cos(a) * far * 2.4, { size: rand(0.16, 0.34), life: rand(0.45, 0.8), color: pick(INKS), drag: 2.2 }); }
    for (let i = 0; i < 16; i += 1) { const a = (i / 16) * TWO_PI; puffs.add(at.x, at.y + 2.6, at.z, Math.sin(a) * 6, rand(-0.6, 0.6), Math.cos(a) * 6, { size: 0.11, life: 0.5, kind: "spark", color: "#ffe9a0", drag: 2.4, delay: 1.15 }); }
  },

  /** Vòng cung bảy màu bắc qua đầu, giọt sáng rơi xuống như mưa tạnh. */
  rainbow({ puffs, ring }, at, { radius }) {
    puffs.add(at.x, at.y + 0.4, at.z, 0, 0, 0, { size: 3.4, life: 1.7, kind: "rainbow" });
    ring(at, radius, 0.6, "#fff6c9");
    for (let i = 0; i < 40; i += 1) { const a = rand(0.12, Math.PI - 0.12), far = rand(2.3, 3.2), turn = rand(0, TWO_PI); puffs.add(at.x + Math.cos(a) * far * Math.sin(turn), at.y + 0.4 + Math.sin(a) * far, at.z + Math.cos(a) * far * Math.cos(turn), 0, rand(-0.4, 0.2), 0, { size: rand(0.06, 0.12), life: rand(0.8, 1.4), kind: "spark", color: RAINBOW[i % RAINBOW.length], gravity: 2.2, drag: 0.5, delay: rand(0, 0.35) }); }
  },

  /** Lửa viền mực bò lan trên đất, khói đen cuộn lên. */
  wildfire({ puffs, stamp }, at, { radius }) {
    stamp(at, radius + 1.2, { kind: 8, life: 1.8, color: "#ff5a22" });
    for (let i = 0; i < 20; i += 1) { const a = rand(0, TWO_PI), v = rand(1.5, 4.5); puffs.add(at.x, at.y + 0.2, at.z, Math.sin(a) * v, rand(0.4, 2), Math.cos(a) * v, { size: rand(0.25, 0.5), life: rand(0.5, 0.9), color: i % 2 ? pick(INKS) : pick(EMBERS), drag: 2.6 }); }
    for (let i = 0; i < 14; i += 1) puffs.add(at.x + rand(-0.5, 0.5), at.y + rand(0.2, 1), at.z + rand(-0.5, 0.5), rand(-0.5, 0.5), rand(2, 4.5), rand(-0.5, 0.5), { size: rand(0.3, 0.6), life: rand(0.7, 1.2), color: pick(INKS), drag: 1.4, delay: rand(0, 0.25) });
  },

  /** Ba vòng sóng âm co vào tâm, giọt sương bị kéo theo, xong rung ngược ra một nhịp. */
  resonance({ puffs, ring, stamp }, at, { radius }) {
    for (let i = 0; i < 3; i += 1) stamp(at, radius * (1 - i * 0.12), { kind: 2, life: 0.55, color: i % 2 ? "#d8fff6" : SOUND, inward: true, delay: i * 0.13 });
    for (let i = 0; i < 36; i += 1) { const a = (i / 36) * TWO_PI, far = rand(3, radius); puffs.add(at.x + Math.sin(a) * far, at.y + rand(0.2, 1.4), at.z + Math.cos(a) * far, -Math.sin(a) * far * 2.6, rand(-0.2, 0.6), -Math.cos(a) * far * 2.6, { size: i % 3 ? rand(0.07, 0.13) : rand(0.25, 0.45), life: rand(0.4, 0.65), kind: i % 3 ? "spark" : "puff", color: i % 3 ? SOUND : pick(MISTS), drag: 2.2 }); }
    ring(at, 1.8, 0.7, "#d8fff6");
  },
};
