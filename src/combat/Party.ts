import { DEFAULT_TEAM, HEROES, type HeroId, type HeroSpec } from "../data/characters";
import { COMBAT } from "../data/combat";

/** maxHp: máu tối đa đã cộng phần thưởng. */
export interface Member { spec: HeroSpec; hp: number; maxHp: number; cooldown: number; energy: number }

/** Mọi nhân vật (roster) với máu, hồi chiêu, năng lượng riêng; ba người trong đội (members) và ai đang ra sân. */
export class Party {
  readonly roster: Member[] = HEROES.map(spec => ({ spec, hp: spec.hp, maxHp: spec.hp, cooldown: 0, energy: 0 }));
  members: Member[] = this.find(DEFAULT_TEAM);
  index = 0;
  /** Nhân vào sát thương phản ứng, theo cấp chung của đội. */
  power = 1;
  /** Phần thưởng: nhân vào thời gian hồi kỹ năng. */
  cooldownScale = 1;
  /** Người chưa gặp: thấy tên trong bảng Đội hình nhưng chưa xếp vào đội được. */
  readonly absent = new Set<string>();
  private wait = 0;

  get active() { return this.members[this.index]; }
  get wiped() { return this.members.every(member => member.hp <= 0); }

  private find(ids: readonly string[]) { return ids.flatMap(id => this.roster.find(({ spec }) => spec.id === id) ?? []); }

  /** Đổi đội hình: đủ ba người khác nhau, ít nhất một người còn đứng. Người đang ra sân còn trong đội thì vẫn ra sân. */
  choose(ids: readonly string[]): boolean {
    const next = this.find([...new Set(ids)]), { active } = this;
    if (ids.some(id => this.absent.has(id)) || next.length !== DEFAULT_TEAM.length || next.length !== ids.length || next.every(({ hp }) => hp <= 0)) return false;
    this.members = next;
    if (next.includes(active) && active.hp > 0) this.index = next.indexOf(active);
    else if (!(next[this.index].hp > 0)) this.index = next.findIndex(({ hp }) => hp > 0);
    return true;
  }
  get team() { return this.members.map(({ spec }) => spec.id as HeroId); }

  cooldownOf(member: Member) { return member.spec.skill.cooldown * this.cooldownScale; }

  step(dt: number) {
    this.wait = Math.max(0, this.wait - dt);
    for (const member of this.roster) member.cooldown = Math.max(0, member.cooldown - dt);
  }

  /** forced: người đang ra sân vừa gục nên không phải chờ. */
  swap(index: number, forced = false): boolean {
    if (index === this.index || !this.members[index] || this.members[index].hp <= 0 || (this.wait > 0 && !forced)) return false;
    this.index = index;
    this.wait = COMBAT.swapWait;
    return true;
  }

  /** Người còn sống kế tiếp, -1 nếu gục cả. */
  nextAlive() {
    for (let i = 1; i <= this.members.length; i += 1) {
      const index = (this.index + i) % this.members.length;
      if (this.members[index].hp > 0) return index;
    }
    return -1;
  }

  /** Trả về true nếu người đang ra sân gục. */
  hurt(amount: number) {
    this.active.hp = Math.max(0, this.active.hp - amount);
    return this.active.hp === 0;
  }

  /** Hồi theo phần máu tối đa. revive (nghỉ ở trạm): người gục tỉnh lại, người ở nhà cũng được hồi. */
  heal(share: number, revive = false) {
    for (const member of revive ? this.roster : this.members) {
      if (member.hp > 0 || revive) member.hp = Math.min(member.maxHp, member.hp + member.maxHp * share);
    }
  }

  charge(amount: number) {
    this.members.forEach((member, index) => {
      if (member.hp > 0) member.energy = Math.min(COMBAT.energyMax, member.energy + amount * (index === this.index ? 1 : COMBAT.energyShare));
    });
  }

  pay(what: "skill" | "ultimate"): boolean {
    const { active } = this;
    if (what === "skill") {
      if (active.cooldown > 0) return false;
      active.cooldown = this.cooldownOf(active);
      return true;
    }
    if (active.energy < COMBAT.energyMax) return false;
    active.energy = 0;
    return true;
  }

  /** Đầy máu, hết hồi chiêu. Năng lượng giữ nguyên. */
  restore() {
    for (const member of this.roster) { member.hp = member.maxHp; member.cooldown = 0; }
  }
}
