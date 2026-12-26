import type * as THREE from "three";
import { angleDelta } from "../core/random";
import { BULL, BULL_DUEL, CHARGE, type BullMoveName } from "../data/bull";
import { Giant, type GiantNews, type GiantState, type GiantView, type Way } from "./Giant";

type Extra = "charge" | "stroll" | "calm";
type More = /** Bắt đầu lao. */ "charge" | /** Dậm xuống. */ "stomp" | /** Chạy tới mép đầm thì dừng. */ "halt";
export type BullState = GiantState | Extra;
export type BullNews = GiantNews | More;

/** Trâu Bùn: lao thẳng, dậm, tỉnh rồi thì đi về chỗ nằm. Đụng cột, sóng và bùn ngập do BullDuel lo. */
export class Bull extends Giant<BullMoveName, Extra, More> {
  /** Đẩy chỗ đứng ra khỏi cột đá lúc đi thường. BullDuel ghi vào. */
  around: (spot: THREE.Vector3) => void = () => {};

  constructor(random: () => number) { super(BULL, BULL_DUEL, random); }

  /** Còn là trùm. Tỉnh rồi thì không đánh được nữa. */
  override get alive() { return !["dying", "stroll", "calm"].includes(this.state); }
  /** Đang lao thì không đẩy người chơi, để lăn xuyên qua được. Tỉnh rồi vẫn là một con trâu to đứng đó. */
  override get solid() { return this.state !== "charge"; }
  override get aimLocked() { return this.state === "charge" || super.aimLocked; }
  /** Chỗ cái đầu. */
  head(out: THREE.Vector3) { return out.set(this.position.x + Math.sin(this.facing) * CHARGE.ahead, this.position.y, this.position.z + Math.cos(this.facing) * CHARGE.ahead); }

  /** Đã tỉnh từ trước (nạp bản lưu): nằm sẵn bên đầm. */
  finish() { this.reset(); this.hp = 0; this.place(BULL_DUEL.bed); this.enter("calm"); }

  protected override approach(way: Way, gone: number, player: THREE.Vector3) {
    const { position } = this, { center, roam } = BULL_DUEL, ox = position.x - center.x, oz = position.z - center.z, out = Math.hypot(ox, oz);
    // Người chơi ở giữa trâu và vòng đá: lùi vào trong, để không ép người ta kẹt vào đá hay cửa nước.
    if (out > roam && Math.hypot(player.x - center.x, player.z - center.z) > out) { this.walk((-ox / out) * gone, (-oz / out) * gone); return; }
    if (way.far <= BULL.stopAt) return;
    super.approach(way, gone, player);
    this.around(position);
  }

  protected strike(view: GiantView<BullNews>) {
    const charging = this.move === "charge";
    this.enter(charging ? "charge" : "recover");
    view.news(charging ? "charge" : "stomp");
  }

  protected own(dt: number, view: GiantView<BullNews>) {
    const { position, state } = this, { center, bed } = BULL_DUEL;
    if (state === "charge") {
      const ox = position.x - center.x, oz = position.z - center.z, sin = Math.sin(this.facing), cos = Math.cos(this.facing);
      // Đang ở sát mép mà quay vào trong thì vẫn chạy; chỉ dừng khi đang chạy ra.
      if (Math.hypot(ox, oz) >= CHARGE.roam - 0.05 && ox * sin + oz * cos > 0) { this.enter("recover"); view.news("halt"); }
      else this.walk(sin * CHARGE.speed * dt, cos * CHARGE.speed * dt, CHARGE.roam);
    } else if (state === "dying") {
      if (this.time >= BULL.dying) this.enter("stroll");
    } else if (state === "stroll") {
      const bx = bed.x - position.x, bz = bed.z - position.z, left = Math.hypot(bx, bz);
      if (left > 0.15) { this.walk((bx / left) * BULL.stroll * dt, (bz / left) * BULL.stroll * dt); this.around(position); return Math.atan2(bx, bz); }
      if (Math.abs(angleDelta(this.facing, bed.facing)) < 0.05) this.enter("calm");
      return bed.facing;
    }
    return null;
  }
}
