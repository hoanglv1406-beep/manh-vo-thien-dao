import { PLAYER } from "../data/player";

/** Thanh thể lực. Cạn sạch thì "kiệt sức" cho tới khi hồi qua mức recoverAt. */
export class Stamina {
  value: number = PLAYER.stamina.max;
  exhausted = false;
  /** Phần thưởng cộng thêm vào mức tối đa. */
  bonus = 0;
  private rest = 0;

  get max() { return PLAYER.stamina.max + this.bonus; }
  get ratio() { return this.value / this.max; }

  /** Tốn dần theo giây. */
  drain(amount: number) {
    this.rest = 0;
    this.value = Math.max(0, this.value - amount);
    if (this.value === 0) this.exhausted = true;
  }

  /** Tốn một lần. Trả về false nếu không đủ, và khi đó không trừ gì. */
  spend(cost: number): boolean {
    if (this.exhausted || this.value < cost) return false;
    this.drain(cost);
    return true;
  }

  update(dt: number, resting: boolean) {
    this.rest = resting ? this.rest + dt : 0;
    if (this.rest < PLAYER.stamina.regenDelay) return;
    this.value = Math.min(this.max, this.value + PLAYER.stamina.regen * dt);
    if (this.value >= PLAYER.stamina.recoverAt) this.exhausted = false;
  }

  refill() {
    this.value = this.max;
    this.exhausted = false;
    this.rest = 0;
  }
}
