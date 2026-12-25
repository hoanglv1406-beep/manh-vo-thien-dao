import { COMBAT } from "../data/combat";
import type { HeroSpec, Move } from "../data/characters";

export type HitName = "hit1" | "hit2" | "hit3" | "hit4";
export type ActionName = HitName | "heavy" | "skill" | "ultimate" | "dodge" | "hurt" | "down";
const HITS: readonly HitName[] = ["hit1", "hit2", "hit3", "hit4"];
const { dodge: DODGE } = COMBAT;

type Wish = "attack" | "dodge" | "skill" | "ultimate";

/** Phím chiến đấu trong một bước luật. Các ô press chỉ đúng ở bước vừa bấm. */
export interface FighterKeys { attack: boolean; attackHeld: boolean; dodge: boolean; skill: boolean; ultimate: boolean }

export interface FighterGate {
  /** Đang đứng trên đất: chỉ khi đó mới ra đòn được. */
  grounded: boolean;
  /** Người chơi đang giữ phím đi. */
  moving: boolean;
  /** Hỏi và trừ luôn: đủ thể lực, đã hồi chiêu, đủ năng lượng. */
  pay(what: "dodge" | "skill" | "ultimate"): boolean;
}

/** Trạng thái đòn của người đang ra sân. Chỉ biết thời gian, không biết địch hay bản đồ. */
export class Fighter {
  action: ActionName | null = null;
  time = 0;
  /** Tăng mỗi lần bắt đầu một đòn, để hình ảnh biết là đòn mới dù cùng tên. */
  serial = 0;
  /** Vừa bị trúng đòn: không bị trúng tiếp trong lúc này. */
  safe = 0;

  /** Số nhịp của đòn hiện tại đã chạm tới. */
  beats = 0;

  private combo = 0;
  private memory = 0;
  private held = 0;
  private wish: Wish | null = null;
  private wishLeft = 0;

  constructor(public spec: HeroSpec) {}

  get move(): Move | null {
    if (this.action === "heavy" || this.action === "skill" || this.action === "ultimate") return this.spec[this.action];
    const index = HITS.indexOf(this.action as HitName);
    return index >= 0 ? this.spec.hits[index] : null;
  }

  get duration(): number {
    const { move } = this;
    if (move) return move.windup + move.active + move.recover;
    return this.action === "dodge" ? DODGE.time : this.action === "hurt" ? COMBAT.hurt.time : Infinity;
  }

  get invulnerable() {
    return this.safe > 0 || this.action === "down" || this.action === "ultimate"
      || (this.action === "dodge" && this.time >= DODGE.safeFrom && this.time <= DODGE.safeTo);
  }

  /** Đang trong đoạn không cắt được bằng phím đi hay phím nhảy. */
  get busy() { return this.action !== null && this.time < this.chainAt; }

  private get chainAt(): number { return this.move?.chain ?? (this.action === "dodge" ? DODGE.chain : this.duration); }

  start(action: ActionName) {
    this.action = action;
    this.time = this.beats = 0;
    this.serial += 1;
    this.held = 0;
    this.wish = null;
  }

  stop() {
    if (this.action === null) return;
    const index = HITS.indexOf(this.action as HitName);
    this.combo = index >= 0 ? (index + 1) % HITS.length : 0;
    this.memory = COMBAT.comboMemory;
    this.action = null;
  }

  /** Đổi người, hồi sinh: bỏ mọi thứ đang dở. */
  reset(spec = this.spec) {
    this.spec = spec;
    this.action = this.wish = null;
    this.time = this.combo = this.memory = this.held = this.beats = this.safe = 0;
  }

  /** Trả về số nhịp trúng rơi vào bước này. */
  step(dt: number, keys: FighterKeys, gate: FighterGate): number {
    this.safe = Math.max(0, this.safe - dt);
    this.memory = Math.max(0, this.memory - dt);
    if (this.memory === 0 && this.action === null) this.combo = 0;
    this.wishLeft -= dt;
    if (this.wishLeft <= 0) this.wish = null;
    for (const name of ["attack", "dodge", "skill", "ultimate"] as const) {
      if (keys[name]) { this.wish = name; this.wishLeft = COMBAT.buffer; }
    }
    if (this.action === "down") return 0;

    let landed = 0;
    if (this.action) {
      this.time += dt;
      const { move } = this;
      if (move) {
        while (this.beats < move.hits && this.time >= move.windup + (move.active * this.beats) / move.hits) { this.beats += 1; landed += 1; }
        // Bấm là đánh ngay; còn giữ nút thì đòn đang đánh nối sang đòn nặng.
        const swinging = HITS.includes(this.action as HitName);
        this.held = swinging && keys.attackHeld ? this.held + dt : 0;
        if (swinging && this.held >= COMBAT.holdForHeavy && this.time >= move.windup + move.active && gate.grounded) {
          this.start("heavy");
          return landed;
        }
      }
      // Hết đoạn bận thì chạy đi được ngay, khỏi chờ thu đòn xong.
      if (this.time >= this.duration || (this.time >= this.chainAt && gate.moving && this.wish === null && !keys.attackHeld)) this.stop();
    }
    this.answer(gate);
    return landed;
  }

  private answer(gate: FighterGate) {
    const { wish } = this;
    if (!wish || !gate.grounded || this.action === "hurt" || this.action === "ultimate" && this.busy) return;
    if (wish === "dodge") {
      if (this.action === "dodge" && this.busy) return;
      if (gate.pay("dodge")) this.start("dodge"); else this.wish = null;
      return;
    }
    if (wish === "attack") {
      if (this.busy) return;
      if (this.action) this.stop();
      const next = this.memory > 0 ? this.combo : 0;
      this.start(HITS[next]);
      return;
    }
    // Kỹ năng và chiêu cuối cắt được đòn thường, nhưng không cắt né hay nhau.
    if (this.busy && !HITS.includes(this.action as HitName) && this.action !== "heavy") return;
    if (gate.pay(wish)) this.start(wish); else this.wish = null;
  }

  hurt() {
    this.start("hurt");
    this.combo = this.memory = 0;
    this.safe = COMBAT.hurt.safeAfter;
  }
}
