import { afterEach, expect, test } from "vitest";
import * as THREE from "three";
import { FollowCamera } from "../src/camera/FollowCamera";
import { CAMERA } from "../src/data/camera";
import { DEFAULT_KEYS } from "../src/data/controls";
import { assignKey, keyName } from "../src/settings/keys";
import { cleanSettings, defaultSettings, PRESETS, presetOf, Settings, settings, STORAGE_KEY, type SettingsStorage } from "../src/settings/settings";
import { viewInfo } from "../src/world/toon";
import { DT, FakeInput, greybox, run } from "./helpers";
import { spawnAt, village } from "./villageHelpers";

const defaults = defaultSettings();
function memory(first?: string): SettingsStorage & { text: string | null } {
  return { text: first ?? null, getItem() { return this.text; }, setItem(_key, value) { this.text = value; } };
}
afterEach(() => { for (const group of ["controls", "graphics", "audio"] as const) settings.reset(group); });

test("lưu rồi mở lại thì giữ nguyên mọi mục", () => {
  const storage = memory(), first = new Settings(storage, defaults);
  first.set("controls", { mouseX: 2.3, invertY: true, distance: 8 });
  first.set("graphics", { shadows: "low", fov: 72 });
  first.set("audio", { music: 0.25, muted: true });
  expect(new Settings(storage, defaults).value).toEqual(first.value);
  expect(STORAGE_KEY).toBeTruthy();
});

test("dữ liệu hỏng, thiếu hoặc bị cấm lưu thì dùng mặc định", () => {
  for (const text of ["{hỏng", "null", "[]", "12", '"chữ"', '{"controls":null,"graphics":[],"audio":3}']) {
    expect(new Settings(memory(text), defaults).value).toEqual(defaults);
  }
  const locked: SettingsStorage = { getItem() { throw new Error("cấm"); }, setItem() { throw new Error("cấm"); } };
  const blocked = new Settings(locked, defaults);
  blocked.set("graphics", { fov: 80 });
  expect(blocked.value.graphics.fov).toBe(80);
});

test("mục nào sai thì chỉ mục đó về mặc định, số ngoài khoảng bị kéo vào trong", () => {
  const { controls, graphics, audio } = cleanSettings({
    controls: { mouseX: 99, mouseY: "nhanh", distance: 4, invertY: 1, lạ: 5, keys: { jump: ["KeyG", null], up: ["Escape", null], left: "KeyQ" } },
    graphics: { shadows: "siêu nét", fov: 20, showFps: true },
    audio: { master: null },
  }, defaults);
  expect(controls).toEqual({ ...defaults.controls, mouseX: 3, distance: 4, keys: { ...DEFAULT_KEYS, jump: ["KeyG", null] } });
  expect(graphics).toEqual({ ...defaults.graphics, fov: 50, showFps: true });
  expect(audio).toEqual(defaults.audio);
  // Hai hành động cùng một phím thì không biết tin bên nào, nên bỏ cả bảng phím.
  expect(cleanSettings({ controls: { keys: { jump: ["KeyW", null] } } }, defaults).controls.keys).toEqual(DEFAULT_KEYS);
});

test("khôi phục từng tab, không đụng tab khác và không làm hỏng bản mặc định", () => {
  const own = new Settings(null, defaults);
  let calls = 0;
  const stop = own.watch(() => { calls += 1; });
  own.set("controls", { mouseX: 2 });
  own.set("audio", { master: 0.1 });
  own.reset("controls");
  expect(own.value.controls).toEqual(defaultSettings().controls);
  expect(own.value.audio.master).toBe(0.1);
  expect(calls).toBe(4);
  stop();
  own.reset("audio");
  expect(calls).toBe(4);
});

test("mức Thấp, Vừa, Cao nhận ra được, chỉnh lệch một mục thành mức tự chỉnh", () => {
  for (const name of ["low", "medium", "high"] as const) expect(presetOf({ ...defaults.graphics, ...PRESETS[name] })).toBe(name);
  expect(presetOf({ ...defaults.graphics, grass: 0.5 })).toBeNull();
  expect(presetOf({ ...defaults.graphics, fov: 90, showFps: true })).toBe("high");
});

test("bản cài đặt cũ chưa có Chi tiết cảnh: mức Thấp vẫn là Thấp, các mức khác thì bật", () => {
  const old = (name: "low" | "medium" | "high") => { const { scenery, ...graphics } = { ...defaults.graphics, ...PRESETS[name] }; void scenery; return cleanSettings({ graphics }, defaults).graphics; };
  for (const name of ["low", "medium", "high"] as const) expect(presetOf(old(name))).toBe(name);
  expect(old("low").scenery).toBe(false);
  expect(old("high").scenery).toBe(true);
  // Đã tự bật ở mức Thấp thì giữ nguyên
  expect(cleanSettings({ graphics: { ...PRESETS.low, scenery: true } }, defaults).graphics.scenery).toBe(true);
  settings.set("graphics", { scenery: false });
  expect(viewInfo.scenery.value).toBe(0);
});

test("đổi phím: báo trùng, đổi chỗ, không để hành động nào mất phím", () => {
  const spare = { action: "jump", slot: 1 } as const, main = { action: "jump", slot: 0 } as const;
  expect(assignKey(DEFAULT_KEYS, spare, "KeyG")).toMatchObject({ result: "ok", keys: { jump: ["Space", "KeyG"] } });
  expect(assignKey(DEFAULT_KEYS, main, "Escape").result).toBe("forbidden");
  expect(assignKey(DEFAULT_KEYS, main, "KeyW")).toEqual({ result: "taken", by: { action: "up", slot: 0 }, canSwap: true });
  expect(assignKey(DEFAULT_KEYS, main, "KeyW", true)).toMatchObject({ result: "ok", keys: { jump: ["KeyW", null], up: ["Space", "ArrowUp"] } });
  // Ô phụ trống lấy phím chính của nơi khác: phím phụ nơi đó lên thay, không có phím phụ thì không lấy được.
  expect(assignKey(DEFAULT_KEYS, spare, "KeyW", true)).toMatchObject({ result: "ok", keys: { jump: ["Space", "KeyW"], up: ["ArrowUp", null] } });
  expect(assignKey({ ...DEFAULT_KEYS, up: ["KeyW", null] }, spare, "KeyW", true)).toMatchObject({ result: "taken", canSwap: false });
  // Nhấn lại đúng phím đang gán thì giữ nguyên.
  expect(assignKey(DEFAULT_KEYS, main, "Space")).toEqual({ result: "ok", keys: DEFAULT_KEYS });
  expect(assignKey(DEFAULT_KEYS, spare, "ArrowUp", true)).toMatchObject({ result: "ok", keys: { jump: ["Space", "ArrowUp"], up: ["KeyW", null] } });
  expect(assignKey(DEFAULT_KEYS, { action: "up", slot: 0 }, "ArrowUp")).toMatchObject({ result: "ok", keys: { up: ["ArrowUp", "KeyW"] } });
  expect(DEFAULT_KEYS.jump).toEqual(["Space", null]);
  expect(["KeyW", "Digit1", "ArrowUp", null].map(keyName)).toEqual(["W", "1", "↑", "Trống"]);
});

function rig() {
  const lens = new THREE.PerspectiveCamera(55, 16 / 9, CAMERA.near, CAMERA.far), view = new FollowCamera(lens, greybox());
  view.behind(Math.PI);
  return { lens, view, feet: new THREE.Vector3(0, 0, 20) };
}

test("cùng một quãng đường chuột thì xoay cùng một góc, bất kể FPS và độ mượt", () => {
  for (const smoothing of [0, 0.5, 1]) {
    settings.set("controls", { smoothing });
    const turned = [30, 60, 144].map(fps => {
      const { view, feet } = rig(), from = view.angle;
      for (let i = 0; i < fps * 3; i += 1) view.update(1 / fps, feet, { x: i < fps ? 1 / fps : 0, y: 0 }, false);
      return from - view.angle;
    });
    for (const angle of turned) expect(angle).toBeCloseTo(1, 3);
  }
  settings.set("controls", { smoothing: 0 });
  const { view, feet } = rig(), from = view.angle;
  view.update(DT, feet, { x: 0.5, y: 0 }, false);
  expect(from - view.angle).toBeCloseTo(0.5, 6);
});

test("khoảng cách, góc nhìn và rung camera đổi ngay theo cài đặt", () => {
  const { lens, view, feet } = rig(), still = { x: 0, y: 0 };
  const wait = (frames: number) => { for (let i = 0; i < frames; i += 1) view.update(DT, feet, still, false); };
  wait(1);
  settings.set("controls", { distance: 9 });
  settings.set("graphics", { fov: 80 });
  wait(1);
  expect(lens.fov).toBeCloseTo(80, 1);
  wait(240);
  expect(view.distance).toBeCloseTo(9, 1);
  const calm = lens.quaternion.clone();
  view.shake(1);
  wait(2);
  expect(lens.quaternion.angleTo(calm)).toBeGreaterThan(0.004);
  wait(60);
  expect(lens.quaternion.angleTo(calm)).toBeLessThan(1e-6);
  settings.set("graphics", { shake: false });
  view.shake(1);
  wait(2);
  expect(lens.quaternion.angleTo(calm)).toBeLessThan(1e-6);
});

test("cỏ, viền, đảo xa theo cài đặt", () => {
  const eye = new THREE.Vector3(0, 3, 10), lam = new THREE.Vector3(0, 1, 4), cells: THREE.InstancedMesh[] = [];
  village.group.getObjectByName("cỏ")!.traverse(object => { if (object instanceof THREE.InstancedMesh) cells.push(object); });
  const tufts = () => { village.update(0, DT, eye, lam); return cells.reduce((sum, mesh) => sum + (mesh.visible ? mesh.count : 0), 0); };
  const full = tufts();
  settings.set("graphics", { grass: 0.35 });
  expect(tufts()).toBeLessThan(full * 0.6);
  settings.set("graphics", { grass: 0 });
  expect(tufts()).toBe(0);
  settings.set("graphics", { grass: 1, view: 0.5 });
  expect(tufts()).toBeLessThan(full * 0.7);

  settings.set("graphics", { view: 1, outline: 0 });

  const lines: THREE.Material[] = [];
  village.group.traverse(object => { if (object instanceof THREE.Mesh && object.material.side === THREE.BackSide) lines.push(object.material); });
  expect(lines.length).toBeGreaterThan(3);
  expect(lines.every(material => !material.visible)).toBe(true);
  settings.set("graphics", { outline: 1.5 });
  expect(lines.every(material => material.visible)).toBe(true);
  expect(viewInfo.outline.value).toBe(1.5);
});

test("trạm đèn lồng: đứng vững, không kẹt vào cột", () => {
  const { point, facing } = village.station, lam = spawnAt(0, 12, -24);
  lam.teleport(point, facing);
  run(lam, new FakeInput(), 1);
  expect(lam.state).toBe("ground");
  expect(Math.hypot(lam.position.x - point.x, lam.position.z - point.z)).toBeLessThan(0.05);
  expect(lam.facing).toBe(facing);
});
