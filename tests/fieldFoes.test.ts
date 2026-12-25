import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FOES } from "../src/data/enemies";
import { FIELD_CAMPS, SCARECROWS } from "../src/data/fieldQuest";
import { ZONES } from "../src/data/regions";
import { groundInfo, lakeAt, spot, terraceGround, tierY } from "../src/world/terraces/shape";
import { terraceStations } from "../src/world/terraces/Terraces";
import { afterVillage, fieldQuest } from "./adventureHelpers";
import { arena, camp } from "./combatHelpers";

// Dựng ruộng một lần ở đây, để không tính vào giờ của test nào.
fieldQuest({ angle: 0, out: 30 });
const [, zone] = ZONES;

describe("trại địch ở ruộng", () => {
  it("14 con, đủ hai loại, cấp trong khoảng của vùng", () => {
    expect(FIELD_CAMPS.flatMap(({ foes }) => foes)).toHaveLength(14);
    expect(FIELD_CAMPS.map(({ level }) => level)).toEqual([5, 6, 7, 8, 9]);
    for (const { level } of FIELD_CAMPS) { expect(level).toBeGreaterThanOrEqual(zone.from); expect(level).toBeLessThan(zone.to); }
  });

  it("chỗ sinh khô ráo, bằng phẳng, không vướng, xa trạm; bù nhìn giả và thật không đứng sát nhau", () => {
    const { world } = fieldQuest({ angle: 0, out: 30 }), from = new THREE.Vector3(), way = new THREE.Vector3();
    for (const { name, foes } of FIELD_CAMPS) for (const { kind, x, z } of foes) {
      const { y, wet, lake, bank } = { ...groundInfo(x, z) }, label = `${name} ${kind} ${x.toFixed(1)}, ${z.toFixed(1)}`;
      expect([wet, lake, bank ? 1 : 0], label).toEqual([0, 0, 0]);
      for (let i = 0; i < 16; i += 1) {
        const a = (i / 16) * Math.PI * 2;
        way.set(Math.sin(a), 0, Math.cos(a));
        expect(world.solidRay(from.set(x, y + 0.7, z), way, 1.1), `${label} vướng`).toBe(-1);
      }
      for (const { point } of terraceStations) expect(Math.hypot(point.x - x, point.z - z), label).toBeGreaterThan(9);
      for (const real of SCARECROWS) { const at = spot(real.angle, real.out); expect(Math.hypot(at.x - x, at.z - z), label).toBeGreaterThan(2.2); }
    }
  });

  it.each(FIELD_CAMPS)("đánh nhau 12 giây ở $name: không con nào rơi, xuống hồ hay kẹt", spec => {
    const { combat, play } = fieldQuest({ angle: 0, out: 30 }, afterVillage(), [spec]), strikes = { count: 0 };
    const { x, z } = spec, { player } = combat;
    for (const member of combat.party.members) member.hp = 1e6;
    player.teleport(new THREE.Vector3(x, terraceGround(x, z) + 0.1, z), 0);
    play(12, () => { strikes.count += combat.foes.filter(({ state, time }) => state === "windup" && time < 0.02).length; });
    expect(strikes.count, spec.name).toBeGreaterThan(2);
    for (const foe of combat.foes) {
      const { y, lake } = { ...groundInfo(foe.position.x, foe.position.z) };
      expect(Math.abs(foe.position.y - y), `${spec.name} ${foe.kind}`).toBeLessThan(0.6);
      expect(lake).toBeLessThan(0.5);
    }
  });

  it("bơi ra hồ sâu thì địch không đuổi theo xuống nước", () => {
    const [spec] = FIELD_CAMPS, progress = afterVillage();
    progress.water.be = true;
    const { combat, player, play } = fieldQuest({ angle: 0, out: 30 }, progress, [spec]), pool = spot(40, 53);
    player.teleport(new THREE.Vector3(spec.x, terraceGround(spec.x, spec.z) + 0.1, spec.z), 0);
    play(1);
    player.teleport(new THREE.Vector3(pool.x, tierY(3) + 0.3, pool.z), 0);
    play(8);
    expect(player.state).toBe("swim");
    for (const foe of combat.foes) expect(lakeAt(foe.position.x, foe.position.z)).toBe(-1);
    expect(combat.foes.some(({ awake }) => awake)).toBe(false);
  });
});

describe("Cua Giáp Bùn", () => {
  const face = () => { const made = arena([camp(["crab", 0, 12.4])]), [foe] = made.combat.foes; foe.facing = 0; return { ...made, foe }; };
  /** Đánh thẳng qua cửa chung của Combat, từ hướng (x, z). */
  const wound = ({ combat, foe }: ReturnType<typeof face>, x: number, z: number) => { const before = foe.hp; combat["wound"](foe, 100, "sound", x, z, {}); return before - foe.hp; };

  it("đánh trước mặt chỉ lọt 15%, đánh sau lưng và bên sườn thì đủ", () => {
    for (const [degrees, share] of [[0, 0.15], [60, 0.15], [-60, 0.15], [80, 1], [180, 1]]) {
      const made = face(), a = (degrees * Math.PI) / 180;
      const lost = wound(made, -Math.sin(a), -Math.cos(a));
      expect(lost, `${degrees} độ`).toBeGreaterThan(100 * share * 0.9);
      expect(lost, `${degrees} độ`).toBeLessThan(100 * share * 1.1);
      expect(made.combat.drain().find(event => event.type === "hit")).toMatchObject({ dull: share < 1 });
    }
  });

  it("bốn đòn nặng hoặc một phản ứng nứt giáp thì vỡ mai 5 giây, rồi mai mọc lại", () => {
    const made = face(), { foe, combat, play, events } = made;
    for (let i = 0; i < 4; i += 1) { expect(foe.shelled).toBe(true); combat.fighter.serial += 1; combat["chip"](foe); combat["chip"](foe); }
    expect(foe.shelled).toBe(false);
    expect(wound(made, 0, -1)).toBeGreaterThan(90);
    play(0.1);
    expect(events.some(({ type }) => type === "shell")).toBe(true);
    play(4.7);
    expect(foe.shelled).toBe(false);
    play(0.4);
    expect(foe.shelled).toBe(true);
    foe.crack(1);
    expect(foe.shelled).toBe(false);
  });

  it("đòn nặng thật của Lam: vung bốn lần thì vỡ mai; đòn thường bao nhiêu cũng không", () => {
    for (const heavy of [true, false]) {
      const { player, input, play, foe, count, events } = face(), swings = () => events.filter(event => event.type === "action" && event.name === "heavy").length;
      // Ghim con cua một chỗ, mặt quay về người chơi
      foe.wake();
      foe.enter("stunned");
      Object.assign(foe, { stun: 99, hp: 1e7 });
      for (let i = 0; i < (heavy ? 4 : 12); i += 1) {
        expect(count("shell"), `trước cú ${i + 1}`).toBe(0);
        player.teleport(new THREE.Vector3(foe.position.x, 0, foe.position.z + 2), Math.PI);
        if (heavy) input.hold("attack"); else input.tap("attack");
        play(1.2);
        input.letGo("attack");
        play(0.3);
      }
      if (heavy) expect(swings()).toBe(4);
      expect(count("shell")).toBe(heavy ? 1 : 0);
    }
  });

  it("quay chậm: chạy vòng quanh thì ra được sau lưng", () => {
    const { player, foe, play } = face();
    let behind = false, a = 0;
    play(4, () => {
      a += 5.5 / 2.2 / 60;
      player.teleport(new THREE.Vector3(foe.position.x + Math.sin(a) * 2.2, 0, foe.position.z + Math.cos(a) * 2.2), a + Math.PI);
      if (foe.through(-Math.sin(a), -Math.cos(a)) === 1) behind = true;
      return !behind;
    });
    expect(behind).toBe(true);
  });
});

describe("Bù Nhìn Rơm", () => {
  it("nằm im giả cảnh vật, không khóa được; vào 4,5 m thì lao ra và có báo hiệu đủ dài", () => {
    const { combat, player, input, play, count } = arena([camp(["strawman", 0, 8.5])]), [foe] = combat.foes;
    input.tap("lock");
    play(2);
    expect([foe.state, foe.hidden]).toEqual(["idle", true]);
    expect(combat.targeting.target).toBeNull();
    player.teleport(new THREE.Vector3(0, 0, 8.5 + FOES.strawman.ambush!.within - 0.2), Math.PI);
    play(0.1);
    expect(foe.hidden).toBe(false);
    let warned = 0;
    play(8, () => { if (foe.state === "windup") warned += 1 / 60; return count("strike") === 0; });
    expect(warned).toBeGreaterThanOrEqual(FOES.strawman.windup - 0.04);
  });

  it("đồng bọn đang đánh nhau thì nó vẫn giả vờ; bị đánh trước thì choáng 1,5 giây", () => {
    const { combat, play } = arena([camp(["crab", 0, 12], ["strawman", 6, 8])]), [crab, straw] = combat.foes;
    for (const member of combat.party.members) member.hp = 1e6;
    play(3);
    expect(crab.awake).toBe(true);
    expect(straw.hidden).toBe(true);
    combat["wound"](straw, 50, "sound", 0, -1, {});
    expect(straw.state).toBe("stunned");
    play(1.3);
    expect(straw.state).toBe("stunned");
    play(0.4);
    expect(straw.state).not.toBe("stunned");
  });
});
