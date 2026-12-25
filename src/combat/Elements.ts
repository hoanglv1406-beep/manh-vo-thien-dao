import { MARK_TIME, REACTIONS, type Element, type Mark, type ReactionSpec } from "../data/combat";

export const markOf = (element: Element): Mark | null => (element === "sound" ? null : element);

/** Dấu nguyên tố trên một con địch. Mỗi lúc chỉ có một dấu: dấu thứ hai hoặc làm mới, hoặc gây phản ứng. */
export class Marks {
  mark: Mark | null = null;
  left = 0;
  private rest = 0;

  step(dt: number) {
    this.rest = Math.max(0, this.rest - dt);
    this.left = Math.max(0, this.left - dt);
    if (this.left === 0) this.mark = null;
  }

  /** Thêm dấu. Trả về phản ứng nếu dấu mới gặp dấu cũ khác loại; khi đó cả hai dấu mất. */
  apply(mark: Mark): ReactionSpec | null {
    if (this.rest > 0) return null;
    const reaction = this.mark && this.mark !== mark ? REACTIONS.find(({ pair }) => pair.includes(mark) && pair.includes(this.mark!)) : undefined;
    if (reaction) {
      this.mark = null;
      this.left = 0;
      this.rest = reaction.rest;
      return reaction;
    }
    this.mark = mark;
    this.left = MARK_TIME;
    return null;
  }

  /** Bị cuốn vào phản ứng của con khác thì cũng nghỉ, để không nổ dây chuyền vô tận. */
  clear(rest = 0) {
    this.mark = null;
    this.left = 0;
    this.rest = Math.max(this.rest, rest);
  }
}
