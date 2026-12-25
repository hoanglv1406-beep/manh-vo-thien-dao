import { QUEST_FLAGS, type QuestFlag } from "../adventure/Progress";

/**
 * Bản lưu hành trình. Đổi cấu trúc thì tăng SAVE_VERSION và thêm một hàm vào MIGRATIONS,
 * không sửa hàm cũ: bản lưu của người chơi ở phiên bản nào cũng phải đọc được.
 * Mọi thứ ghi bằng id chữ, không ghi số thứ tự, nên thêm bớt nội dung không làm lệch bản lưu.
 */
export const SAVE_VERSION = 1;
export const SAVE_KEY = "manh-vo-thien-dao/luu-game";
/** Bản lưu không đọc được, hoặc của game mới hơn, được chép sang đây trước khi bị thay. */
export const BACKUP_KEY = "manh-vo-thien-dao/luu-game-du-phong";

export interface SavedPlace { x: number; y: number; z: number; facing: number }
export interface SaveData {
  version: number;
  /** Mili giây. */
  savedAt: number;
  /** null: không biết đứng đâu, về trạm. */
  place: SavedPlace | null;
  station: string;
  /** Id người đang ra sân. */
  active: string;
  members: Record<string, { hp: number; energy: number }>;
  chests: string[];
  puzzles: string[];
  quest: Record<QuestFlag, boolean>;
}

type Raw = Record<string, unknown>;
/** MIGRATIONS[n] đổi dữ liệu phiên bản n sang n + 1. */
export const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {};

const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const number = (value: unknown, low: number, high: number, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback);
const text = (value: unknown) => (typeof value === "string" && value.length <= 64 ? value : "");
/** Id lạ vẫn được giữ: có thể là nội dung của bản khác, lần sau còn dùng. */
const ids = (value: unknown) => (Array.isArray(value) ? [...new Set(value.map(text).filter(Boolean))].slice(0, 500) : []);

function cleanPlace(raw: unknown): SavedPlace | null {
  if (!isObject(raw)) return null;
  const { x, y, z, facing } = raw;
  if (![x, y, z].every(value => typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 5000)) return null;
  return { x: x as number, y: y as number, z: z as number, facing: number(facing, -1000, 1000, 0) };
}

/** Dựng lại bản lưu hợp lệ. Mục nào hỏng thì chỉ mục đó về mặc định. */
export function cleanSave(raw: Raw): SaveData {
  const members: SaveData["members"] = {}, quest = isObject(raw.quest) ? raw.quest : {};
  if (isObject(raw.members)) {
    for (const [id, member] of Object.entries(raw.members)) {
      // Thiếu máu thì coi như đầy; lúc nạp sẽ cắt về mức tối đa của từng người.
      if (isObject(member)) members[id] = { hp: number(member.hp, 0, 1e6, 1e6), energy: number(member.energy, 0, 1000, 0) };
    }
  }
  return {
    version: SAVE_VERSION, savedAt: number(raw.savedAt, 0, 1e15, 0), place: cleanPlace(raw.place), station: text(raw.station), active: text(raw.active),
    members, chests: ids(raw.chests), puzzles: ids(raw.puzzles),
    quest: Object.fromEntries(QUEST_FLAGS.map(flag => [flag, quest[flag] === true])) as SaveData["quest"],
  };
}

export type ReadResult = { status: "none" | "broken" | "newer" } | { status: "ready"; data: SaveData };

export function readSave(json: string | null): ReadResult {
  if (json === null) return { status: "none" };
  try {
    let raw: unknown = JSON.parse(json);
    if (!isObject(raw) || typeof raw.version !== "number" || !Number.isInteger(raw.version) || raw.version < 1) return { status: "broken" };
    if (raw.version > SAVE_VERSION) return { status: "newer" };
    for (let version = raw.version; version < SAVE_VERSION; version += 1) raw = MIGRATIONS[version](raw as Raw);
    return { status: "ready", data: cleanSave(raw as Raw) };
  } catch {
    return { status: "broken" };
  }
}

export type SaveStorage = Pick<Storage, "getItem" | "setItem">;

/** Một ô lưu duy nhất trong trình duyệt. */
export class SaveSlot {
  /** Bản lưu tìm thấy lúc mở game. */
  found: ReadResult;
  /** Bản mới hơn game thì không ghi đè, cho tới khi người chơi chọn Chơi mới. */
  private locked: boolean;

  constructor(private readonly storage: SaveStorage | null) {
    let json: string | null = null;
    // Trình duyệt cấm lưu trữ thì vẫn chơi được, chỉ là không lưu.
    try { json = storage?.getItem(SAVE_KEY) ?? null; } catch { /* như trên */ }
    this.found = readSave(json);
    this.locked = this.found.status === "newer";
    if (this.found.status === "broken") this.backup();
  }

  /** Chơi mới: bản lưu mà game này không đọc được thì chép ra chỗ khác, không xóa mất. */
  startOver() {
    if (this.found.status === "newer") this.backup();
    this.locked = false;
    this.found = { status: "none" };
  }

  /** Trả về false nếu không ghi được. */
  write(data: SaveData): boolean {
    if (this.locked || !this.storage) return false;
    try { this.storage.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch { return false; }
  }

  private backup() {
    try { const json = this.storage?.getItem(SAVE_KEY); if (json) this.storage!.setItem(BACKUP_KEY, json); } catch { /* Hết chỗ: đành chịu. */ }
  }
}

export function browserSlot() {
  try { return new SaveSlot(window.localStorage); } catch { return new SaveSlot(null); }
}
