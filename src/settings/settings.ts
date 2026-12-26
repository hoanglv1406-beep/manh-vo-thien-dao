import { ACTIONS, LATER_ACTIONS, DEFAULT_KEYS, FORBIDDEN_KEYS, RESERVE_KEYS, type KeyMap } from "../data/controls";
import { CAMERA } from "../data/camera";

/**
 * Toàn bộ cài đặt của người chơi. Nơi khác chỉ đọc settings.value hoặc nghe settings.watch,
 * không tự lưu và không giữ bản sao.
 */

export type ShadowLevel = "off" | "low" | "medium" | "high";
export interface SettingsData {
  controls: {
    mouseX: number; mouseY: number; invertY: boolean;
    /** 0 là tắt: camera theo chuột ngay lập tức. */
    smoothing: number;
    /** Mét. */
    distance: number;
    wheel: number;
    keys: KeyMap;
    touchSpeed: number; buttonSize: number; buttonOpacity: number;
  };
  graphics: {
    shadows: ShadowLevel;
    /** Các tỷ lệ dưới đây: 1 là 100%. */
    grass: number; view: number; resolution: number; outline: number;
    /** Lấp lánh mặt nước, hơi nước, giọt bắn, chuồn chuồn, bớt đá và dây leo ở vách. Chỉ là hình, không đụng luật chơi. */
    scenery: boolean;
    fov: number; shake: boolean; showFps: boolean;
  };
  audio: { master: number; music: number; effects: number; muted: boolean };
}
export type Group = keyof SettingsData;

export interface Range { min: number; max: number; step: number }
/** Mọi cài đặt dạng số. Giao diện và phần kiểm tra dữ liệu dùng chung bảng này. */
export const RANGES = {
  controls: {
    mouseX: { min: 0.1, max: 3, step: 0.1 }, mouseY: { min: 0.1, max: 3, step: 0.1 },
    smoothing: { min: 0, max: 1, step: 0.05 }, distance: { min: 3, max: 10, step: 0.1 }, wheel: { min: 0.1, max: 3, step: 0.1 },
    touchSpeed: { min: 0.1, max: 3, step: 0.1 }, buttonSize: { min: 0.7, max: 1.5, step: 0.05 }, buttonOpacity: { min: 0.2, max: 1, step: 0.05 },
  },
  graphics: {
    grass: { min: 0, max: 1, step: 0.05 }, view: { min: 0.5, max: 1.5, step: 0.05 }, resolution: { min: 0.5, max: 1, step: 0.05 },
    outline: { min: 0, max: 1.5, step: 0.05 }, fov: { min: 50, max: 90, step: 1 },
  },
  audio: { master: { min: 0, max: 1, step: 0.05 }, music: { min: 0, max: 1, step: 0.05 }, effects: { min: 0, max: 1, step: 0.05 } },
} satisfies { [G in Group]: Partial<Record<keyof SettingsData[G], Range>> };

const SHADOWS: readonly ShadowLevel[] = ["off", "low", "medium", "high"];

/** Ba mức có sẵn. Mức đang dùng được suy ra từ từng mục, không lưu riêng, nên không bao giờ lệch nhau. */
export const PRESETS = {
  low: { shadows: "off", grass: 0.35, view: 0.7, resolution: 0.7, outline: 0, scenery: false },
  medium: { shadows: "medium", grass: 0.7, view: 0.85, resolution: 0.85, outline: 1, scenery: true },
  high: { shadows: "high", grass: 1, view: 1, resolution: 1, outline: 1, scenery: true },
} satisfies Record<string, Partial<SettingsData["graphics"]>>;
export type Preset = keyof typeof PRESETS;

export function presetOf(graphics: SettingsData["graphics"]): Preset | null {
  const names = Object.keys(PRESETS) as Preset[];
  return names.find(name => Object.entries(PRESETS[name]).every(([key, value]) => graphics[key as keyof typeof graphics] === value)) ?? null;
}

/** Điện thoại bắt đầu ở mức Vừa. */
export function defaultSettings(phone = false): SettingsData {
  return {
    controls: { mouseX: 1, mouseY: 1, invertY: false, smoothing: 0, distance: CAMERA.distance, wheel: 1, keys: structuredClone(DEFAULT_KEYS), touchSpeed: 1, buttonSize: 1, buttonOpacity: 0.9 },
    graphics: { ...PRESETS[phone ? "medium" : "high"], fov: CAMERA.fov, shake: true, showFps: false },
    audio: { master: 0.8, music: 0.7, effects: 0.8, muted: false },
  };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const usableKey = (code: unknown): code is string => typeof code === "string" && code.length < 32 && !FORBIDDEN_KEYS.test(code);

/**
 * Hành động nào thiếu hoặc sai thì lấy phím mặc định. Sau đó còn trùng nhau thì bỏ cả bảng.
 * Riêng bảng phím lưu từ bản cũ chưa có hành động chiến đấu hay tương tác: phím người chơi đã gán được giữ, hành động mới phải nhường.
 */
export function cleanKeys(raw: unknown, fallback: KeyMap): KeyMap {
  const keys = structuredClone(fallback), seen = new Set<string>();
  if (!isObject(raw)) return keys;
  for (const action of ACTIONS) {
    const pair = raw[action];
    if (Array.isArray(pair) && usableKey(pair[0]) && (pair[1] === null || usableKey(pair[1]))) keys[action] = [pair[0], pair[1]];
  }
  const added = LATER_ACTIONS.filter(action => !(action in raw));
  const taken = new Set(ACTIONS.filter(action => !added.includes(action)).flatMap(action => keys[action]));
  for (const action of added) {
    const free = keys[action].filter(code => code !== null && !taken.has(code)) as string[];
    if (!free.length) free.push(RESERVE_KEYS.find(code => !taken.has(code) && !added.some(other => keys[other].includes(code)))!);
    keys[action] = [free[0], free[1] ?? null];
    for (const code of free) taken.add(code);
  }
  for (const code of ACTIONS.flatMap(action => keys[action])) {
    if (code === null) continue;
    if (seen.has(code)) return structuredClone(fallback);
    seen.add(code);
  }
  return keys;
}

/** Dựng lại cài đặt hợp lệ từ dữ liệu bất kỳ. Mục nào hỏng thì chỉ mục đó về mặc định. */
export function cleanSettings(raw: unknown, fallback: SettingsData): SettingsData {
  const clean = structuredClone(fallback) as unknown as Record<Group, Record<string, unknown>>;
  for (const group of Object.keys(clean) as Group[]) {
    const given = isObject(raw) ? raw[group] : undefined;
    if (!isObject(given)) continue;
    const ranges = RANGES[group] as Record<string, Range | undefined>;
    for (const name of Object.keys(clean[group])) {
      const value = given[name], range = ranges[name];
      if (name === "keys") clean[group][name] = cleanKeys(value, fallback.controls.keys);
      else if (range) { if (typeof value === "number" && Number.isFinite(value)) clean[group][name] = Math.min(range.max, Math.max(range.min, value)); }
      else if (name === "shadows") { if (SHADOWS.includes(value as ShadowLevel)) clean[group][name] = value; }
      else if (typeof value === "boolean") clean[group][name] = value;
    }
  }
  // Bản lưu cài đặt cũ chưa có mục này: ai đang chọn mức Thấp thì vẫn là mức Thấp.
  const given = isObject(raw) && isObject(raw.graphics) ? raw.graphics : null, { graphics } = clean as unknown as SettingsData;
  if (given && !("scenery" in given) && presetOf({ ...graphics, scenery: false }) === "low") graphics.scenery = false;
  return clean as unknown as SettingsData;
}

export type SettingsStorage = Pick<Storage, "getItem" | "setItem">;
export const STORAGE_KEY = "manh-vo-thien-dao/cai-dat";

export class Settings {
  value: SettingsData;
  private readonly listeners = new Set<(value: SettingsData) => void>();

  constructor(private readonly storage: SettingsStorage | null, private readonly defaults: SettingsData) {
    let raw: unknown;
    // Dữ liệu hỏng, hoặc trình duyệt cấm lưu trữ: chơi bằng mặc định, không làm hỏng trang.
    try { raw = JSON.parse(storage?.getItem(STORAGE_KEY) ?? "null"); } catch { raw = null; }
    this.value = cleanSettings(raw, defaults);
  }

  set<G extends Group>(group: G, change: Partial<SettingsData[G]>) {
    this.replace({ ...this.value, [group]: { ...this.value[group], ...change } });
  }

  reset(group: Group) { this.replace({ ...this.value, [group]: this.defaults[group] }); }

  /** Gọi ngay một lần với giá trị hiện tại, rồi gọi lại mỗi khi có thay đổi. */
  watch(listener: (value: SettingsData) => void) {
    this.listeners.add(listener);
    listener(this.value);
    return () => { this.listeners.delete(listener); };
  }

  private replace(next: SettingsData) {
    this.value = cleanSettings(next, this.defaults);
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.value)); } catch { /* Hết chỗ hoặc bị cấm: vẫn dùng được tới khi đóng trang. */ }
    for (const listener of this.listeners) listener(this.value);
  }
}

function browserStorage(): SettingsStorage | null {
  // Chỉ cần đọc thuộc tính này cũng có thể ném lỗi khi trình duyệt chặn cookie.
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

export const settings = new Settings(browserStorage(), defaultSettings(typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches));
