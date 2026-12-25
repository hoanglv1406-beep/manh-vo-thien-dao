/** Các hành động có từ bước 1, chiến đấu thêm ở bước 2, tương tác thêm ở bước 3, bảng Đội hình và bản đồ ở bước 4. */
const MOVES = ["up", "down", "left", "right", "jump"] as const;
export const COMBAT_ACTIONS = ["attack", "dodge", "skill", "ultimate", "lock", "hero1", "hero2", "hero3", "flask"] as const;
export type CombatAction = (typeof COMBAT_ACTIONS)[number];
const WORLD_ACTIONS = ["interact", "team", "map"] as const;
export type Action = (typeof MOVES)[number] | CombatAction | (typeof WORLD_ACTIONS)[number];
export const ACTIONS: readonly Action[] = [...MOVES, ...COMBAT_ACTIONS, ...WORLD_ACTIONS];
/** Thêm sau bước 1: bảng phím cũ của người chơi có thể chưa có, và khi đó phải nhường phím họ đã gán. */
export const LATER_ACTIONS: readonly Action[] = [...COMBAT_ACTIONS, ...WORLD_ACTIONS];
export const HERO_ACTIONS = ["hero1", "hero2", "hero3"] as const;

/** Mỗi hành động có phím chính và phím phụ, ghi theo KeyboardEvent.code. Nút chuột ghi là Mouse0, Mouse1... */
export type KeyMap = Record<Action, [main: string, spare: string | null]>;

/**
 * Phím mặc định. Người chơi đổi được trong Cài đặt, nên code khác không đọc bảng này mà đọc settings.

 * Né có thêm chuột phải: bấm Shift năm lần liền thì Windows bật hộp thoại Sticky Keys và game bị tạm dừng.
 */
export const DEFAULT_KEYS: KeyMap = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  jump: ["Space", null],
  attack: ["Mouse0", "KeyJ"],
  dodge: ["ShiftLeft", "Mouse2"],
  skill: ["KeyQ", null],
  ultimate: ["KeyR", null],
  lock: ["Tab", "Mouse1"],
  hero1: ["Digit1", null],
  hero2: ["Digit2", null],
  hero3: ["Digit3", null],
  flask: ["KeyF", null],
  interact: ["KeyE", null],
  team: ["KeyC", null],
  map: ["KeyM", null],
};

/** Phím thay thế cho hành động mới, khi người chơi đã dùng cả phím chính lẫn phím phụ mặc định vào việc khác từ trước. */
export const RESERVE_KEYS = ["KeyJ", "KeyK", "KeyL", "KeyU", "KeyI", "KeyO", "KeyH", "KeyY", "KeyN", "KeyP", "KeyG", "KeyT", "KeyB", "KeyV", "KeyC", "KeyX", "KeyZ", "KeyF"];

/** Tay cầm: số nút theo bản đồ chuẩn của trình duyệt. */
export const PAD_BUTTONS: Partial<Record<Action, number>> = {
  jump: 0, dodge: 1, attack: 2, skill: 3, ultimate: 5, lock: 11, hero1: 14, hero2: 12, hero3: 15, interact: 4, team: 8, flask: 13, map: 9,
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
