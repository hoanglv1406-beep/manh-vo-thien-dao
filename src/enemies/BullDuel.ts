import * as THREE from "three";
import { seeded } from "../core/random";
import type { Offer } from "../adventure/events";
import { BULL, BULL_DUEL, CHARGE, FLOOD, MUD_WAVE, PILLAR, SLUICE } from "../data/bull";
import { PLAYER } from "../data/player";
import type { CollisionWorld, Toggle } from "../world/Collision";
import { outward, spot } from "../world/terraces/shape";
import { Bull, type BullNews } from "./Bull";
import { Bout, type FightView } from "./Fight";

/** Cột đá. up: 1 là đứng nguyên, 0 là đã đổ. wait: còn chừng này giây mới trồi lại. */
export interface Pillar { at: THREE.Vector3; up: number; standing: boolean; wait: number; box: Toggle }
/** Cửa nước. left: còn mở chừng này giây. */
export interface Sluice { at: THREE.Vector3; turn: number; left: number }

export type BullDuelNews = BullNews | /** Húc đổ một cột. */ "pillar" | "regrow" | "open" | "clog" | "reset";
type View = FightView<BullDuelNews>;

const { floor, center } = BULL_DUEL, away = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Trận trùm ở Đầm Trâu Ngủ: trâu, bốn cột đá, sóng bùn, bùn ngập và hai cửa nước. Không đụng hình ảnh. */
export class BullDuel extends Bout<Bull, BullDuelNews> {
  readonly id = "bull";
  readonly station = "dam-trau";
  readonly jolts = ["stomp", "pillar"] as const;
  readonly fence = { x: center.x, z: center.z, radius: BULL_DUEL.fence };
  readonly pillars: Pillar[];
  readonly sluices: Sluice[] = SLUICE.angles.map(angle => { const { x, z } = spot(angle, SLUICE.out); return { at: new THREE.Vector3(x, floor, z), turn: outward(angle) + Math.PI, left: 0 }; });
  /** Bùn ngập tới đâu, 0 là khô, 1 là đầy. */
  flood = 0;
  /** Cột vừa đổ, và cửa vừa mở hoặc nghẽn, để hiệu ứng biết chỗ. */
  readonly last = new THREE.Vector3();
  /** Cú lao này đã trúng người chơi. */
  private rammed = false;
  private readonly nose = new THREE.Vector3();
  private readonly from = new THREE.Vector3();
  private news: BullDuelNews[] = [];

  constructor(world: CollisionWorld, seed = 53) {
    super(new Bull(seeded(seed)), BULL_DUEL, MUD_WAVE);
    this.boss.around = at => this.around(at);
    this.pillars = PILLAR.angles.map(angle => {
      const { x, z } = spot(angle, PILLAR.out), { radius, height } = PILLAR;
      // Cắm sâu xuống đất, để không hở chân.
      const box = world.addToggle(new THREE.CylinderGeometry(radius, radius * 1.1, height + 0.6, 8).translate(x, floor + height / 2 - 0.3, z), { on: true, camera: false });
      return { at: new THREE.Vector3(x, floor, z), up: 1, standing: true, wait: 0, box };
    });
  }

  /** Trâu đi về nằm xuống bên đầm rồi mới xong. */
  override get over() { return this.boss.state === "calm"; }
  /** Sân đang ngập: cửa nước có việc để làm. */
  get flooding() { return this.active && this.boss.second && this.boss.state !== "breaking"; }
  /** Phần tốc độ chạy người chơi còn giữ được. Né và lao theo đòn thì không bị chậm. */
  get pace() { return this.flooding ? 1 - FLOOD.slow[this.openCount] : 1; }
  get openCount() { return this.sluices.filter(({ left }) => left > 0).length; }
  /** Bùn đang dâng hay rút về mức nào. */
  private get tide() { return this.flooding || (this.boss.state === "breaking") ? FLOOD.slow[this.openCount] / FLOOD.slow[0] : 0; }

  /** Bùn đang ngập cao bao nhiêu tại một điểm, để hình báo hiệu nằm trên mặt bùn. */
  mud(x: number, z: number) { return this.flood > 0 && away({ x, z }, center) < 15.2 ? this.flood * FLOOD.depth : 0; }

  /** Cửa này quay được không. */
  canOpen(index: number) { return this.flooding && this.sluices[index].left <= 0; }
  open(index: number) {
    if (!this.canOpen(index)) return;
    this.sluices[index].left = SLUICE.open;
    this.last.copy(this.sluices[index].at);
    this.news.push("open");
  }

  offer(offer: Offer) { this.sluices.forEach(({ at }, index) => { if (this.canOpen(index)) offer("sluice", at, SLUICE.reach, () => this.open(index)); }); }

  override step(dt: number, view: View) {
    this.from.copy(this.boss.position);
    super.step(dt, view);
  }

  protected hear(what: BullDuelNews) {
    if (what === "charge") this.rammed = false;
    if (what === "stomp") this.launch();
    if (what === "down") for (const sluice of this.sluices) sluice.left = 0;
  }

  protected override always(dt: number, view: View) {
    for (const what of this.news.splice(0)) view.news(what);
    const goal = this.tide, most = FLOOD.pace * dt;
    this.flood += THREE.MathUtils.clamp(goal - this.flood, -most, most);
    this.stepPillars(dt, view);
  }

  protected override during(dt: number, view: View) {
    if (this.boss.state === "charge") this.ram(view, away(this.from, this.boss.position));
    super.during(dt, view);
    for (const sluice of this.sluices) {
      if (sluice.left <= 0) continue;
      sluice.left -= dt;
      if (sluice.left <= 0) { this.last.copy(sluice.at); view.news("clog"); }
    }
  }

  /** Đang lao: trúng người thì hất một lần rồi chạy tiếp, trúng cột thì choáng. */
  private ram(view: View, gone: number) {
    const { boss, nose } = this, { player } = view;
    boss.head(nose);
    const dx = player.x - nose.x, dz = player.z - nose.z, sin = Math.sin(boss.facing), cos = Math.cos(boss.facing);
    if (!this.rammed && view.open && gone > 0 && Math.hypot(dx, dz) < CHARGE.reach + PLAYER.body.radius && player.y - floor < CHARGE.high) {
      // Văng chếch sang bên đang đứng, không nằm trước mũi trâu.
      const side = Math.sign(dx * cos - dz * sin) || 1, x = sin * 0.55 + cos * side, z = cos * 0.55 - sin * side, long = Math.hypot(x, z);
      this.rammed = view.hurt(BULL.moves.charge.damage, x / long, z / long, false);
    }
    const pillar = this.pillars.find(({ standing, at }) => standing && away(at, nose) < PILLAR.radius + 0.95);
    if (!pillar) return;
    pillar.standing = pillar.box.on = false;
    pillar.wait = PILLAR.back;
    this.last.copy(pillar.at);
    view.news("pillar");
    boss.stagger(BULL.stun);
  }

  private stepPillars(dt: number, view: View) {
    for (const pillar of this.pillars) {
      if (pillar.standing) { pillar.up = Math.min(1, pillar.up + dt / PILLAR.rise); continue; }
      pillar.up = Math.max(0, pillar.up - dt / 0.5);
      pillar.wait -= dt;
      // Có ai đứng trên chỗ đó thì chờ, để cột không trồi lên ngay dưới chân.
      if (pillar.wait > 0 || away(pillar.at, view.player) < PILLAR.radius + 1 || away(pillar.at, this.boss.position) < PILLAR.radius + BULL.radius + 0.4) continue;
      pillar.standing = pillar.box.on = true;
      this.last.copy(pillar.at);
      if (this.active) view.news("regrow");
    }
  }

  /** Lúc đi thường thì vòng qua cột. */
  private around(at: THREE.Vector3) {
    const room = PILLAR.radius + BULL.radius * 0.8;
    for (const { standing, at: post } of this.pillars) {
      const dx = at.x - post.x, dz = at.z - post.z, far = Math.hypot(dx, dz) || 0.01;
      if (!standing || far >= room) continue;
      // Đẩy ra và trượt nhẹ sang bên, nếu không trâu đi thẳng vào cột sẽ đứng yên một chỗ.
      at.x = post.x + (dx / far) * room - (dz / far) * 0.02;
      at.z = post.z + (dz / far) * room + (dx / far) * 0.02;
    }
  }

  protected override clear() {
    super.clear();
    this.news.length = 0;
    for (const pillar of this.pillars) { pillar.up = 1; pillar.wait = 0; pillar.standing = pillar.box.on = true; }
    for (const sluice of this.sluices) sluice.left = 0;
    this.flood = 0;
    this.rammed = false;
  }
}
