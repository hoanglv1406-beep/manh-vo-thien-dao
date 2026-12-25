import type { Action } from "../data/controls";

/**
 * Những gì đang được giữ, nhớ theo từng nguồn: mã phím, nút chuột, nút trên màn hình.
 * Một hành động có thể có hai phím, nên nhả một phím chưa chắc đã hết giữ.
 */
export class Held {
  private readonly by = new Map<string, Action>();

  has(action: Action) { for (const each of this.by.values()) if (each === action) return true; return false; }
  /** Trả về true nếu đây là lần bấm mới, không phải phím thứ hai của việc đang giữ. */
  press(source: string, action: Action) {
    const fresh = !this.has(action);
    this.by.set(source, action);
    return fresh;
  }
  release(source: string) { this.by.delete(source); }
  clear() { this.by.clear(); }
}
