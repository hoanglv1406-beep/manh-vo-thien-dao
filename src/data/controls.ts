export type Action = "up" | "down" | "left" | "right" | "jump";
export const ACTIONS: readonly Action[] = ["up", "down", "left", "right", "jump"];

/** Mỗi hành động có phím chính và phím phụ, ghi theo KeyboardEvent.code. */
export type KeyMap = Record<Action, [main: string, spare: string | null]>;

/**
 * Phím mặc định. Người chơi đổi được trong Cài đặt, nên code khác không đọc bảng này mà đọc settings.
 * Các phím game.md dành cho bước sau (Shift, Q, R, E, Tab, 1-2-3, M) để trống.
 */
export const DEFAULT_KEYS: KeyMap = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  jump: ["Space", null],
};

/** Phím không gán được: Esc mở menu, các phím còn lại trình duyệt hoặc hệ điều hành giữ. */
export const FORBIDDEN_KEYS = /^(Escape|F\d+|Control.*|Alt.*|Meta.*|ContextMenu|PrintScreen|CapsLock|NumLock|ScrollLock|Pause|Unidentified|)$/;

/** Radian trên mỗi điểm ảnh ở tốc độ 1.0. Đây là quãng đường, không nhân với thời gian khung hình. */
export const LOOK = {
  mouse: 0.0024,
  drag: 0.005,
  touch: 0.0065,
  /**
   * Trình duyệt thỉnh thoảng báo một cú nhảy chuột vô lý khi khóa con trỏ. Bỏ sự kiện lớn hơn spike điểm ảnh
   * và nhanh hơn spikeRate điểm ảnh mỗi mili giây. Máy chậm gộp nhiều chuyển động vào một sự kiện nên phải xét cả thời gian.
   */
  spike: 260,
  spikeRate: 15,
  /** Bỏ chuyển động trong chừng này mili giây sau khi khóa chuột, để camera không giật. */
  settle: 60,
  /** Tay cầm báo độ nghiêng chứ không báo quãng đường, nên phần này tính theo giây. */
  padX: 2.6,
  padY: 1.8,
  padDeadZone: 0.16,
  /** Mét trên mỗi nấc cuộn ở tốc độ 1.0. */
  wheel: 0.6,
} as const;

/** Chrome từ chối khóa chuột khoảng 1,3 giây sau khi người chơi bấm Esc, nên thử lại vài lần. Mili giây. */
export const LOCK_RETRY = { every: 250, times: 8 } as const;

export const TOUCH = { stickRadius: 52 } as const;
