import { startingWater, type WaterState } from "../adventure/Progress";
import { QUEST_FLAGS, type QuestFlag } from "../data/quest";
import { WEAPON } from "../data/growth";

/**
 * Bản lưu hành trình. Đổi cấu trúc thì tăng SAVE_VERSION và thêm một hàm vào MIGRATIONS,
 * không sửa hàm cũ: bản lưu của người chơi ở phiên bản nào cũng phải đọc được.
 * Mọi thứ ghi bằng id chữ, không ghi số thứ tự, nên thêm bớt nội dung không làm lệch bản lưu.
 */
export const SAVE_VERSION = 4;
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
  /** Mọi nhân vật, kể cả người không ở trong đội. */
  members: Record<string, { hp: number; energy: number }>;
  /** Id ba người trong đội, theo thứ tự phím 1, 2, 3. */
  team: string[];
  /** xp và copper chỉ gồm phần kiếm từ địch; phần từ rương, câu đố, trùm suy ra từ việc đã làm. */
  growth: { xp: number; copper: number; heroes: Record<string, { weapon: number; nodes: string[] }> };
  /** Số bình máu đang mang. */
  flasks: number;
  chests: string[];
  puzzles: string[];
  /** Khu đã đi và trạm đã ghé, cho bản đồ. */
  areas: string[];
  stations: string[];
  /** Mức nước từng hồ (true là cao), và chỗ của bè trên tuyến, 0..1. */
  water: WaterState;
  raft: number;
  /** Đàn vịt đã gọi về. */
  flocks: string[];
  quest: Record<QuestFlag, boolean>;
}

type Raw = Record<string, unknown>;
/** MIGRATIONS[n] đổi dữ liệu phiên bản n sang n + 1. */
export const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
  // Bước 4A: đội hình và lên cấp. Trước đó đội luôn là ba người này.
  1: raw => ({ ...raw, version: 2, team: ["lam", "nhien", "moc"], growth: { xp: 0, copper: 0, heroes: {} } }),
  // Cân bằng 4A: bình máu. Bản cũ được cấp sẵn một bình.
  2: raw => ({ ...raw, version: 3, flasks: 1 }),
  // Bước 4B: bản đồ và Ruộng Bậc Thang. Khu và trạm đã ghé suy ra từ việc đã làm; ai chơi trước đợt này đã có Thạch từ đầu.
  3: raw => {
    const list = (value: unknown) => (Array.isArray(value) ? value : []), quest = isObject(raw.quest) ? raw.quest : {};
    const areas = new Set(["san-lang"]), stations = new Set(["lang"]);
    for (const id of [...list(raw.chests), ...list(raw.puzzles)]) if (Object.hasOwn(AREA_OF, id)) areas.add(AREA_OF[id]);
    if (quest.gateOpen === true) areas.add("vach-gio");
    if (quest.bossDown === true || raw.station === "den") { areas.add("vach-gio").add("den"); stations.add("den"); }
    return { ...raw, version: 4, areas: [...areas], stations: [...stations], quest: { ...quest, thachJoined: true } };
  },
};
/** Rương và câu đố của phiên bản 3 nằm ở khu nào. Chỉ dùng để chuyển bản lưu cũ, không sửa. */
const AREA_OF: Record<string, string> = {
  "hien-nha": "mep-tay", "go-vach": "vach-gio", "dinh-vach": "vach-gio", "thap-dieu": "dao-dieu", "trai-dich": "dao-dieu", "khe-vach": "vach-gio", "dao-nho": "dao-nho", "dao-suong": "dao-suong",
  "chong-chong": "bai-dong", "thap-den": "bai-dong", "cau-suong": "mep-tay",
};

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

function cleanWater(raw: unknown): WaterState {
  const water = startingWater();
  if (isObject(raw)) for (const id of Object.keys(water) as (keyof WaterState)[]) if (typeof raw[id] === "boolean") water[id] = raw[id];
  return water;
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
  const growth = isObject(raw.growth) ? raw.growth : {}, heroes: SaveData["growth"]["heroes"] = {};
  if (isObject(growth.heroes)) {
    for (const [id, hero] of Object.entries(growth.heroes)) if (isObject(hero)) heroes[id] = { weapon: Math.floor(number(hero.weapon, 0, WEAPON.costs.length, 0)), nodes: ids(hero.nodes) };
  }
  return {
    team: ids(raw.team), growth: { xp: number(growth.xp, 0, 1e9, 0), copper: number(growth.copper, 0, 1e9, 0), heroes },
    version: SAVE_VERSION, savedAt: number(raw.savedAt, 0, 1e15, 0), place: cleanPlace(raw.place), station: text(raw.station), active: text(raw.active),
    flasks: Math.floor(number(raw.flasks, 0, 99, 1)),
    members, chests: ids(raw.chests), puzzles: ids(raw.puzzles), areas: ids(raw.areas), stations: ids(raw.stations), water: cleanWater(raw.water), raft: number(raw.raft, 0, 1, 0), flocks: ids(raw.flocks),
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
