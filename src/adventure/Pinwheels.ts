import { PINWHEELS } from "../data/adventure";

/** Ba chong chóng, mỗi chiếc xoay từng nấc. Cả ba cùng đón gió là xong. */
export class Pinwheels {
  /** Lệch bao nhiêu nấc so với hướng đón gió. 0 là đúng. */
  readonly turns = PINWHEELS.posts.map(({ start }) => start);

  get solved() { return this.turns.every(turn => turn === 0); }
  turn(index: number) { this.turns[index] = (this.turns[index] + 1) % PINWHEELS.steps; }
  finish() { this.turns.fill(0); }
}
