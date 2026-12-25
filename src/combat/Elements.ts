import { MARK_TIME, MARKS_MOST, REACTIONS, type Mark, type ReactionSpec } from "../data/combat";

/**
 * Dấu nguyên tố trên một con địch. Hai dấu phản ứng với nhau thì nổ; không thì nằm cạnh nhau,
 * nên người này đánh không xóa mất dấu của người kia. Quá số dấu thì dấu cũ nhất rơi ra.
 */
export class Marks {
  /** Cũ trước, mới sau. */
  readonly list: { mark: Mark; left: number }[] = [];
  private rest = 0;

  /** Dấu mới nhất. */
  get mark(): Mark | null { return this.list.at(-1)?.mark ?? null; }
  has(mark: Mark) { return this.list.some(each => each.mark === mark); }

  step(dt: number) {
    this.rest = Math.max(0, this.rest - dt);
    for (let i = this.list.length - 1; i >= 0; i -= 1) if ((this.list[i].left -= dt) <= 0) this.list.splice(i, 1);
  }

  /** Thêm dấu. Trả về phản ứng nếu dấu mới khớp với một dấu đang có; khi đó mọi dấu mất. */
  apply(mark: Mark): ReactionSpec | null {
    if (this.rest > 0) return null;
    const reaction = REACTIONS.find(({ pair: [a, b] }) => (a === mark && this.has(b)) || (b === mark && this.has(a)));
    if (reaction) { this.clear(reaction.rest); return reaction; }
    const old = this.list.findIndex(each => each.mark === mark);
    if (old >= 0) this.list.splice(old, 1);
    this.list.push({ mark, left: MARK_TIME });
    if (this.list.length > MARKS_MOST) this.list.shift();
    return null;
  }

  /** Bị cuốn vào phản ứng của con khác thì cũng nghỉ, để không nổ dây chuyền vô tận. */
  clear(rest = 0) {
    this.list.length = 0;
    this.rest = Math.max(this.rest, rest);
  }
}
