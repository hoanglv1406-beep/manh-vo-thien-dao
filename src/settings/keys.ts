import { ACTIONS, FORBIDDEN_KEYS, type Action, type KeyMap } from "../data/controls";

const NAMES: Record<string, string> = {
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Space: "Space", Tab: "Tab", Enter: "Enter", Backspace: "Backspace",
  ShiftLeft: "Shift trái", ShiftRight: "Shift phải", Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\",
  Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Delete: "Delete", Insert: "Insert", Home: "Home", End: "End", PageUp: "Page Up", PageDown: "Page Down",
  Mouse0: "Chuột trái", Mouse1: "Chuột giữa", Mouse2: "Chuột phải", Mouse3: "Chuột nút 4", Mouse4: "Chuột nút 5",
};

/** Tên phím để hiện cho người chơi. */
export function keyName(code: string | null) {
  if (!code) return "Trống";
  return NAMES[code] ?? code.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Phím số ");
}

export interface KeySlot { action: Action; slot: 0 | 1 }

export function ownerOf(keys: KeyMap, code: string): KeySlot | null {
  for (const action of ACTIONS) for (const slot of [0, 1] as const) if (keys[action][slot] === code) return { action, slot };
  return null;
}

export type Assigned = { result: "ok"; keys: KeyMap } | { result: "forbidden" } | { result: "taken"; by: KeySlot; canSwap: boolean };

/**
 * Gán phím cho một ô. Phím đang thuộc hành động khác thì báo trùng và không đổi gì;
 * gọi lại với swap thì hai ô đổi phím cho nhau. Ô đang trống thì lấy hẳn phím đó, nơi kia đôn phím phụ lên thay.
 * Không bao giờ để hành động nào mất phím chính.
 */
export function assignKey(keys: KeyMap, { action, slot }: KeySlot, code: string, swap = false): Assigned {
  if (FORBIDDEN_KEYS.test(code)) return { result: "forbidden" };
  const by = ownerOf(keys, code), next = structuredClone(keys), old = keys[action][slot];
  if (!by) {
    next[action][slot] = code;
    return { result: "ok", keys: next };
  }
  if (by.action === action) {
    // Phím của chính ô này thì giữ nguyên; phím ở ô bên cạnh thì đổi chỗ, trừ khi ô này trống (sẽ mất phím chính).
    if (by.slot !== slot && old !== null) next[action] = [keys[action][1]!, keys[action][0]];
    return { result: "ok", keys: next };
  }
  const other = keys[by.action], canSwap = by.slot === 1 || old !== null || other[1] !== null;
  if (!swap || !canSwap) return { result: "taken", by, canSwap };
  next[by.action] = by.slot === 1 ? [other[0], old] : old !== null ? [old, other[1]] : [other[1]!, null];
  next[action][slot] = code;
  return { result: "ok", keys: next };
}
