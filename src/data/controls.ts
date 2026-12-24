export type Action = "up" | "down" | "left" | "right" | "jump";

/**
 * Phím của bước 1. Các phím GAME.md dành cho bước sau (Shift, Q, R, E, Tab, 1-2-3, M)
 * để trống, không gán tạm việc khác.
 */
export const KEYS: Record<string, Action> = {
  KeyW: "up", ArrowUp: "up",
  KeyS: "down", ArrowDown: "down",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  Space: "jump",
};

export const LOOK = {
  mouse: 0.0024,
  drag: 0.005,
  touch: 0.0065,
  /** Trình duyệt thỉnh thoảng báo một cú nhảy chuột vô lý khi khóa con trỏ. Lớn hơn số này (điểm ảnh) thì bỏ. */
  spike: 260,
  padX: 2.6,
  padY: 1.8,
  padDeadZone: 0.16,
} as const;

export const TOUCH = { stickRadius: 52 } as const;
