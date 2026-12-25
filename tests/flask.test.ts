import { readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, test } from "vitest";
import { Progress } from "../src/adventure/Progress";
import { COMBAT } from "../src/data/combat";
import { ACTIONS, DEFAULT_KEYS } from "../src/data/controls";
import { SETTINGS_TEXT } from "../src/data/strings";
import { assignKey } from "../src/settings/keys";
import { cleanSettings, defaultSettings } from "../src/settings/settings";
import { cleanSave, readSave } from "../src/save/save";
import { captureGame, restoreParty } from "../src/save/session";
import { arena } from "./combatHelpers";
import { village } from "./villageHelpers";

const { flask: FLASK } = COMBAT;
/** Đội mất nửa máu, người thứ ba đã gục. */
function wounded(options = {}) {
  const made = arena([], options), { members } = made.combat.party;
  members.forEach((member, index) => { member.hp = index === 2 ? 0 : member.maxHp / 2; });
  const share = () => members.map(({ hp, maxHp }) => Math.round((hp / maxHp) * 100) / 100), notes = () => made.events.flatMap(event => (event.type === "flask" ? [event.what] : []));
  return { ...made, share, notes };
}

describe("uống bình", () => {
  test("uống trọn thì mất một bình, hồi cả đội còn đứng; người gục không tỉnh lại", () => {
    const { combat, input, play, share, notes, player } = wounded(), at = player.position.clone();
    input.y = 1;
    input.tap("flask");
    play(FLASK.drink - 0.1);
    expect([combat.fighter.action, combat.flasks]).toEqual(["drink", FLASK.most]);
    expect(share()).toEqual([0.5, 0.5, 0]);
    // Đứng yên lúc uống
    expect(player.position.distanceTo(at)).toBeLessThan(0.4);
    play(0.2);
    expect(combat.flasks).toBe(FLASK.most - 1);
    expect(share()).toEqual([0.5 + FLASK.share, 0.5 + FLASK.share, 0]);
    expect(notes()).toEqual(["drunk"]);
  });

  test("né giữa chừng thì thôi uống, bình còn nguyên, và vẫn né được", () => {
    const { combat, input, play, share, notes } = wounded();
    input.tap("flask");
    play(FLASK.drink * 0.6);
    input.tap("dodge");
    play(0.05);
    expect(combat.fighter.action).toBe("dodge");
    play(1.5);
    expect([combat.flasks, share(), notes()]).toEqual([FLASK.most, [0.5, 0.5, 0], []]);
  });

  test("trúng đòn giữa chừng thì thôi uống, bình còn nguyên; uống lại được", () => {
    const { combat, input, play, notes } = wounded();
    input.tap("flask");
    play(FLASK.drink * 0.6);
    combat["hurt"](50, 0, 1);
    expect(combat.fighter.action).toBe("hurt");
    play(1.5);
    expect([combat.flasks, notes()]).toEqual([FLASK.most, []]);
    input.tap("flask");
    play(FLASK.drink + 0.1);
    expect([combat.flasks, notes()]).toEqual([FLASK.most - 1, ["drunk"]]);
  });

  test("đổi người giữa chừng cũng không mất bình", () => {
    const { combat, input, play } = wounded();
    input.tap("flask");
    play(0.3);
    input.tap("hero2");
    play(1.5);
    expect([combat.party.index, combat.flasks]).toEqual([1, FLASK.most]);
  });

  test("đầy máu hoặc hết bình thì không uống, có báo; bấm hai lần liền không báo hết bình", () => {
    const { combat, input, play, notes } = wounded();
    for (const member of combat.party.members) member.hp = member.maxHp;
    input.tap("flask");
    play(0.2);
    expect([combat.fighter.action, notes()]).toEqual([null, ["full"]]);
    combat.party.members[0].hp = 100;
    input.tap("flask");
    play(FLASK.drink - 0.1);
    input.tap("flask");
    play(0.6);
    expect(notes()).toEqual(["full", "drunk"]);
    input.tap("flask");
    play(0.2);
    expect(notes()).toEqual(["full", "drunk", "empty"]);
  });
});

describe("cấp lại bình", () => {
  test("ghé trạm thì đầy, báo một lần", () => {
    const { combat, player, play, notes } = wounded({ station: { point: new THREE.Vector3(8, 0, 16), facing: 0 } });
    combat.flasks = 0;
    play(0.3);
    expect(combat.flasks).toBe(0);
    player.teleport(new THREE.Vector3(8, 0, 16), 0);
    play(1);
    expect([combat.flasks, notes()]).toEqual([FLASK.most, ["filled"]]);
  });

  test("gục cả đội rồi về trạm thì đầy bình", () => {
    const { combat, play } = wounded();
    combat.flasks = 0;
    for (const member of combat.party.members) member.hp = Math.min(member.hp, 1);
    play(6, () => { combat.fighter.safe = 0; if (!combat.party.wiped) combat["hurt"](50, 0, 1); return !combat.party.wiped; });
    expect(combat.party.wiped).toBe(true);
    play(COMBAT.wipe.wait + COMBAT.wipe.dark + 0.3);
    expect(combat.party.wiped).toBe(false);
    expect(combat.flasks).toBe(FLASK.most);
  });
});

describe("bản lưu", () => {
  const sample = (version: number) => {
    const read = readSave(readFileSync(new URL(`./saves/v${version}.json`, import.meta.url), "utf8"));
    if (read.status !== "ready") throw new Error(read.status);
    return read.data;
  };
  test("bản cũ được cấp sẵn một bình; bản mới nhớ đúng số bình, kể cả đã hết", () => {
    expect([1, 2, 3].map(version => sample(version).flasks)).toEqual([1, 1, 0]);
    const { combat } = arena();
    restoreParty(sample(3), combat, village.world);
    expect(combat.flasks).toBe(0);
    expect(captureGame(combat, new Progress()).flasks).toBe(0);
    restoreParty(sample(2), combat, village.world);
    expect(captureGame(combat, new Progress()).flasks).toBe(1);
  });
  test("bản lưu phiên bản 3 luôn đọc được (file mẫu này không bao giờ sửa)", () => {
    expect(sample(3)).toMatchObject({ active: "moc", team: ["moc", "lam", "nhien"], growth: { xp: 500, copper: 60 }, puzzles: ["chong-chong"] });
  });
  test("số bình sai thì về một bình, quá mức thì cắt về tối đa", () => {
    for (const flasks of ["hai", null, NaN, undefined]) expect(cleanSave({ flasks }).flasks).toBe(1);
    const { combat } = arena();
    restoreParty(cleanSave({ flasks: 50 }), combat, village.world);
    expect(combat.flasks).toBe(FLASK.most);
  });
});

describe("phím uống bình", () => {
  const defaults = defaultSettings(), clash = (keys: typeof DEFAULT_KEYS) => { const all = ACTIONS.flatMap(action => keys[action]).filter(Boolean); return all.length - new Set(all).size; };
  test("là F, có trong bảng đổi phím, không trùng phím nào", () => {
    expect(DEFAULT_KEYS.flask[0]).toBe("KeyF");
    expect(ACTIONS).toContain("flask");
    expect(SETTINGS_TEXT.actions.flask).toBeTruthy();
    expect(clash(DEFAULT_KEYS)).toBe(0);
    expect(assignKey(DEFAULT_KEYS, { action: "jump", slot: 0 }, "KeyF")).toMatchObject({ result: "taken", by: { action: "flask", slot: 0 } });
    expect(assignKey(DEFAULT_KEYS, { action: "flask", slot: 0 }, "KeyX")).toMatchObject({ result: "ok", keys: { flask: ["KeyX", null] } });
  });
  test("cài đặt cũ chưa có bình: tự thêm F; người chơi đã dùng F vào việc khác thì giữ phím của họ và nhường phím trống", () => {
    const { flask: _, ...old } = DEFAULT_KEYS, read = (keys: object) => cleanSettings({ controls: { keys } }, defaults).controls.keys;
    expect(read(old)).toEqual(DEFAULT_KEYS);
    const keys = read({ ...old, dodge: ["KeyF", "KeyK"] });
    expect(keys.dodge).toEqual(["KeyF", "KeyK"]);
    expect(keys.flask[0]).toBeTruthy();
    expect(clash(keys)).toBe(0);
  });
});
