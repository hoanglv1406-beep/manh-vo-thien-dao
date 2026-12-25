import { COMBAT } from "../data/combat";
import type { HeroSpec, Move } from "../data/characters";

export type HitName = "hit1" | "hit2" | "hit3" | "hit4";
export type ActionName = HitName | "heavy" | "skill" | "ultimate" | "guard" | "aim" | "drink" | "dodge" | "hurt" | "down";
const HITS: readonly HitName[] = ["hit1", "hit2", "hit3", "hit4"];
const { dodge: DODGE } = COMBAT;

const WISHES = ["attack", "dodge", "skill", "ultimate", "drink"] as const;
type Wish = (typeof WISHES)[number];

/** Phím chiến đấu trong một bước luật. Các ô press chỉ đúng ở bước vừa bấm. */
export interface FighterKeys { attack: boolean; attackHeld: boolean; dodge: boolean; skill: boolean; ultimate: boolean; drink?: boolean }

export interface FighterGate {
  /** Đang đứng trên đất: chỉ khi đó mới ra đòn được. */
  grounded: boolean;
  /** Người chơi đang giữ phím đi. */
  moving: boolean;
  /** Hỏi và trừ luôn: đủ thể lực, đã hồi chiêu, đủ năng lượng. */
  pay(what: "dodge" | "skill" | "ultimate" | "drink"): boolean;
  /** Vừa uống xong trọn vẹn: lúc này mới mất bình và hồi máu. */
  drunk?(): void;
  /** Còn giữ được thế thủ không: tốn thể lực dần, kiệt sức thì buông. */
  hold?(dt: number): boolean;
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
  /** Cung đã căng tới đâu lúc nhả tên, 0 tới 1. Đòn không kéo cung thì luôn là 1. */
  charge = 1;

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

  /** Đang giữ thế, chờ nhả nút. */
  get holding() { return this.action === "guard" || this.action === "aim"; }
  /** Cung đang căng tới đâu. */
  get draw() { return this.action === "aim" ? Math.min(1, this.time / (this.spec.aim?.draw ?? 1)) : 0; }

  get duration(): number {
    const { move } = this;
    if (move) return move.windup + move.active + move.recover;
    if (this.action === "drink") return COMBAT.flask.drink;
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
    this.charge = 1;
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
    for (const name of WISHES) {
      if (keys[name]) { this.wish = name; this.wishLeft = COMBAT.buffer; }
    }
    if (this.action === "down") return 0;

    let landed = 0;
    if (this.action) {
      this.time += dt;
      if (this.holding) {
        const { draw } = this, aiming = this.action === "aim";
        if (!aiming && gate.hold?.(dt) === false) this.stop();
        else if (!keys.attackHeld) { this.start("heavy"); if (aiming) this.charge = draw; }
      }
      const { move } = this;
      if (move) {
        while (this.beats < move.hits && this.time >= move.windup + (move.active * this.beats) / move.hits) { this.beats += 1; landed += 1; }
        // Bấm là đánh ngay; còn giữ nút thì đòn đang đánh nối sang đòn nặng.
        const swinging = HITS.includes(this.action as HitName);
        this.held = swinging && keys.attackHeld ? this.held + dt : 0;
        const stance = this.spec.guard ? "guard" : this.spec.aim ? "aim" : null, swung = this.time >= move.windup + move.active;
        if (swinging && gate.grounded && (stance ? this.held >= COMBAT.holdForStance && (swung || this.beats === 0) : this.held >= COMBAT.holdForHeavy && swung)) {
          this.start(stance ?? "heavy");
          return landed;
        }
      }
      if (this.action === "drink" && this.time >= this.duration) gate.drunk?.();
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
    // Đang uống mà bấm thêm thì bỏ qua, để uống xong không báo hết bình.
    if (wish === "drink" && this.action === "drink") { this.wish = null; return; }
    // Kỹ năng, chiêu cuối và uống bình cắt được đòn thường, nhưng không cắt né hay nhau.
    if (this.busy && !HITS.includes(this.action as HitName) && this.action !== "heavy" && !this.holding) return;
    if (gate.pay(wish)) this.start(wish); else this.wish = null;
  }

  hurt() {
    this.start("hurt");
    this.combo = this.memory = 0;
    this.safe = COMBAT.hurt.safeAfter;
  }
}
