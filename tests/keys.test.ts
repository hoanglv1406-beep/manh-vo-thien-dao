import { Held } from "../src/core/held";
import { expect, test } from "vitest";
import { ACTIONS, COMBAT_ACTIONS, DEFAULT_KEYS } from "../src/data/controls";
import { assignKey, keyName } from "../src/settings/keys";
import { cleanSettings, defaultSettings } from "../src/settings/settings";

const defaults = defaultSettings();
const old = (change: object) => ({ controls: { keys: { up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], jump: ["Space", null], ...change } } });

test("phím mặc định không trùng nhau", () => {
  const all = ACTIONS.flatMap(action => DEFAULT_KEYS[action]).filter(Boolean);
  expect(new Set(all).size).toBe(all.length);
});

test("bảng phím lưu từ bước 1 được giữ, hành động chiến đấu tự thêm vào", () => {
  expect(cleanSettings(old({}), defaults).controls.keys).toEqual(DEFAULT_KEYS);
  // Người chơi đã dùng Q để nhảy và Shift để tiến: phím của họ được giữ, hành động mới nhường.
  const { keys } = cleanSettings(old({ jump: ["KeyQ", null], up: ["ShiftLeft", "KeyR"], right: ["KeyD", "KeyJ"] }), defaults).controls;
  expect(keys.jump).toEqual(["KeyQ", null]);
  expect(keys.up).toEqual(["ShiftLeft", "KeyR"]);
  expect(keys.dodge).toEqual(["Mouse2", null]);
  expect(keys.attack).toEqual(["Mouse0", null]);
  const all = ACTIONS.flatMap(action => keys[action]).filter(Boolean);
  expect(new Set(all).size).toBe(all.length);
  for (const action of COMBAT_ACTIONS) expect(keys[action][0]).toBeTruthy();
});

test("nút chuột gán được như phím và có tên tiếng Việt", () => {
  expect(assignKey(DEFAULT_KEYS, { action: "jump", slot: 1 }, "Mouse3")).toMatchObject({ result: "ok", keys: { jump: ["Space", "Mouse3"] } });
  expect(assignKey(DEFAULT_KEYS, { action: "jump", slot: 1 }, "Mouse0")).toMatchObject({ result: "taken", by: { action: "attack", slot: 0 } });
  expect(["Mouse0", "Mouse1", "Mouse2"].map(keyName)).toEqual(["Chuột trái", "Chuột giữa", "Chuột phải"]);
});

test("hai phím cùng một việc: nhả một phím thì vẫn còn giữ", () => {
  const held = new Held();
  expect(held.press("KeyJ", "attack")).toBe(true);
  expect(held.press("Mouse0", "attack")).toBe(false);
  held.release("Mouse0");
  expect(held.has("attack")).toBe(true);
  held.release("KeyJ");
  expect(held.has("attack")).toBe(false);
});

test("nhả chuột mà không hề bấm lúc khóa chuột thì không buông phím đang giữ", () => {
  const held = new Held();
  held.press("KeyJ", "attack");
  held.release("Mouse0");
  expect(held.has("attack")).toBe(true);
});
