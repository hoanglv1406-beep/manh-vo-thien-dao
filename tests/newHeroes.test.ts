import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { HeroId } from "../src/data/characters";
import { FOES } from "../src/data/enemies";
import { CollisionWorld } from "../src/world/Collision";
import { arena, camp } from "./combatHelpers";
import { DT, makePlayer } from "./helpers";

type Arena = ReturnType<typeof arena>;
/** Sàn đấu với người id ra sân. Đứng ở (0, 15), nhìn về -z. */
function field(id: HeroId, foes: Parameters<typeof camp>[number][] = [], options: Parameters<typeof arena>[1] = {}) {
  const made = arena(foes.length ? [camp(...foes)] : [], options);
  // Đang có địch thì setTeam từ chối, nên xếp đội thẳng.
  made.combat.party.choose([id, "nhien", "moc"]);
  made.combat.fighter.reset(made.combat.party.active.spec);
  made.play(0.05);
  made.events.length = 0;
  return made;
}
const only = <T extends Arena["events"][number]["type"]>({ events }: Arena, type: T) => events.filter(event => event.type === type) as Extract<Arena["events"][number], { type: T }>[];
/** Cho địch đứng im như cọc. */
const pin = ({ combat }: Arena) => { for (const foe of combat.foes) { foe.wake(); foe.enter("stunned"); (foe as unknown as { stun: number }).stun = 99; } };

describe("Thạch", () => {
  it("giữ nút thì vào thế thủ, nhả ra thì nện búa", () => {
    const made = field("thach"), { combat, input, play } = made;
    input.hold("attack");
    play(0.3);
    expect(combat.fighter.action).toBe("guard");
    expect(only(made, "beat")).toHaveLength(0);
    input.letGo("attack");
    play(0.05);
    expect(combat.fighter.action).toBe("heavy");
  });

  /** Bù nhìn đánh vào lúc Thạch đã thủ được held giây. behind: đứng sau lưng. */
  const struck = (held: number, behind = false) => {
    const made = field("thach", [["scarecrow", 0, behind ? 16.4 : 13.6]]), { combat, input, play } = made, [foe] = combat.foes, { active } = combat.party;
    pin(made);
    // Thủ về phía xa con địch: tắt tự quay bằng cách khóa hướng
    if (behind) combat.targeting.aim = () => null;
    input.hold("attack");
    play(5, () => combat.fighter.action !== "guard");
    play(held);
    const stamina = combat.player.stamina.value;
    foe.facing = behind ? Math.PI : 0;
    (combat as unknown as { foeStrikes(foe: unknown): void }).foeStrikes(foe);
    made.events.push(...combat.drain());
    return { made, foe, lost: active.maxHp - active.hp, tired: stamina - combat.player.stamina.value };
  };
  it("đỡ đúng lúc thì không mất máu, địch khựng", () => {
    const { made, foe, lost, tired } = struck(0.05);
    expect(lost).toBe(0);
    expect(tired).toBe(0);
    expect(only(made, "blocked")[0].perfect).toBe(true);
    expect(foe.state).toBe("stunned");
    expect(foe.time).toBe(0);
  });
  it("đỡ muộn thì còn mất một phần tư, tốn thể lực, không bị ngắt thế", () => {
    const { made, lost, tired } = struck(0.6);
    expect(lost).toBe(Math.round(FOES.scarecrow.damage * 0.25));
    expect(tired).toBeGreaterThan(10);
    expect(only(made, "blocked")[0].perfect).toBe(false);
    expect(made.combat.fighter.action).toBe("guard");
  });
  it("bị đánh từ sau lưng thì thủ vô ích", () => {
    const { made, lost } = struck(0.6, true);
    expect(lost).toBe(FOES.scarecrow.damage);
    expect(only(made, "blocked")).toHaveLength(0);
  });
  it("sóng chuông không đỡ được", () => {
    const { combat, input, play } = field("thach");
    input.hold("attack");
    play(0.5);
    const hp = combat.party.active.hp;
    (combat as unknown as { hurt(d: number, x: number, z: number, more: object): boolean }).hurt(100, 0, 1, { sure: true });
    expect(combat.party.active.hp).toBe(hp - 100);
  });

  it("Tường Gốm chặn đạn, chặn đòn vung, rồi tự lún xuống", () => {
    const made = field("thach", [["lantern", 0, 6]]), { combat, input, play } = made, [foe] = combat.foes;
    pin(made);
    input.tap("skill");
    play(1);
    expect(combat.wall.live).toBe(true);
    expect(combat.wall.at.z).toBeCloseTo(12.7, 1);
    foe.facing = 0;
    const strikes = combat as unknown as { foeStrikes(foe: unknown): void }, hp = combat.party.active.hp;
    strikes.foeStrikes(foe);
    expect(combat.shots.some(({ live }) => live)).toBe(true);
    play(2);
    expect(combat.shots.some(({ live }) => live)).toBe(false);
    expect(combat.party.active.hp).toBe(hp);
    expect(combat.wall.between({ x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 15 })).toBe(true);
    expect(combat.wall.between({ x: 5, y: 0, z: 10 }, { x: 5, y: 0, z: 15 })).toBe(false);
    play(7);
    expect(combat.wall.live).toBe(false);
    expect(only(made, "wall").map(({ what }) => what)).toEqual(["rise", "sink"]);
    // Lún rồi thì đạn lại bay qua được
    foe.facing = 0;
    strikes.foeStrikes(foe);
    play(2);
    expect(combat.party.active.hp).toBeLessThan(hp);
  });

  it("Lò Nung Dậy giảm 35% sát thương cho cả người ra sân sau", () => {
    const { combat, input, play } = field("thach");
    combat.party.active.energy = 100;
    input.tap("ultimate");
    play(1.4);
    input.tap("hero2");
    play(0.2);
    const { active } = combat.party, hp = active.hp;
    (combat as unknown as { hurt(d: number, x: number, z: number): boolean }).hurt(100, 0, 1);
    expect(active.spec.id).toBe("nhien");
    expect(hp - active.hp).toBe(65);
    play(8);
    expect(combat.ward.left).toBe(0);
  });
});

describe("Vy", () => {
  it("bắn thường tự nhắm con ở xa, không cần khóa", () => {
    const made = field("vy", [["scarecrow", 3, 4]]), { combat, input, play } = made, [foe] = combat.foes;
    pin(made);
    input.tap("attack");
    play(0.8);
    expect(foe.hp).toBeLessThan(foe.spec.hp);
    expect(only(made, "loose")).toHaveLength(1);
  });

  it("ngắm: tên tới đúng chỗ tâm chỉ, kể cả lệch hướng thân", () => {
    const made = field("vy"), { combat, input, play } = made, from = new THREE.Vector3(0.5, 2.2, 18), goal = new THREE.Vector3(-3, 4, -10);
    combat.sight = { from, way: goal.clone().sub(from).normalize() };
    input.hold("attack");
    play(1.2);
    expect(combat.fighter.action).toBe("aim");
    expect(combat.fighter.draw).toBe(1);
    // Giữ nút là ngắm luôn, không phí phát nào
    expect(only(made, "loose")).toHaveLength(0);
    input.letGo("attack");
    play(1.2);
    const [{ at }] = only(made, "thud");
    // Vách leo ở z = -10 chặn tên lại đúng điểm đã chỉ
    expect(at.distanceTo(goal)).toBeLessThan(0.15);
  });

  it("ngắm trúng địch đang đứng dưới tâm", () => {
    const made = field("vy", [["scarecrow", -4, 0]]), { combat, input, play } = made, [foe] = combat.foes, from = new THREE.Vector3(0.6, 2, 17.5);
    pin(made);
    combat.sight = { from, way: new THREE.Vector3(-4, 1, 0).sub(from).normalize() };
    input.hold("attack");
    play(1.2);
    input.letGo("attack");
    play(0.6);
    expect(only(made, "hit")).toHaveLength(1);
    expect(foe.marks.has("light")).toBe(true);
  });

  it("nhả sớm thì yếu hơn và không để lại dấu", () => {
    const shoot = (hold: number) => {
      const made = field("vy", [["scarecrow", 0, 5]]), { input, play, combat } = made;
      pin(made);
      input.hold("attack");
      play(3, () => combat.fighter.action !== "aim");
      play(0.6);
      combat.fighter.time = hold;
      input.letGo("attack");
      play(0.6);
      return { hit: only(made, "hit")[0], foe: combat.foes[0] };
    };
    const full = shoot(0.9), weak = shoot(0.1);
    expect(weak.hit.damage).toBeLessThan(full.hit.damage * 0.55);
    expect(full.foe.marks.has("light")).toBe(true);
    expect(weak.foe.marks.has("light")).toBe(false);
  });

  it("đi chậm và không nhảy được khi giương cung", () => {
    const { combat, input, play } = field("vy");
    input.hold("attack");
    input.y = 1;
    play(0.6);
    expect(Math.hypot(combat.player.velocity.x, combat.player.velocity.z)).toBeCloseTo(2.3, 1);
    input.press();
    play(0.2);
    expect(combat.player.state).toBe("ground");
  });

  it("Tên Rọi nổ trúng cả nhóm, làm lộ điểm yếu 8 giây", () => {
    const made = field("vy", [["scarecrow", 0, 6], ["scarecrow", 1.8, 6.5], ["scarecrow", 9, 6]]), { combat, input, play } = made;
    pin(made);
    input.tap("skill");
    play(1);
    const [a, b, c] = combat.foes;
    expect(only(made, "flare")).toHaveLength(1);
    expect(a.weak.more).toBeCloseTo(0.3);
    expect(a.weak.left).toBeGreaterThan(7);
    expect(b.weak.left).toBeGreaterThan(7);
    expect(c.weak.left).toBe(0);
  });

  it("Mưa Sao Đèn rơi xuống chỗ địch đứng xa", () => {
    const made = field("vy", [["scarecrow", 2, 5]]), { combat, input, play } = made;
    pin(made);
    combat.party.active.energy = 100;
    input.tap("ultimate");
    play(4.2);
    expect(only(made, "hit").length).toBeGreaterThanOrEqual(9);
    expect(combat.zones).toHaveLength(0);
  });
});

describe("Dạ", () => {
  it("Nét Mực đưa ra sau lưng địch, địch bị mù 3 giây và không ra đòn", () => {
    const made = field("da", [["scarecrow", 0, 11.5]]), { combat, input, play } = made, [foe] = combat.foes;
    foe.wake();
    input.tap("skill");
    play(0.3);
    const [{ from, to }] = only(made, "blink");
    expect(from.z - to.z).toBeGreaterThan(3);
    expect(combat.player.position.z).toBeLessThan(foe.position.z);
    expect(Math.cos(combat.player.facing)).toBeGreaterThan(0.8);
    // Mây mực ở chỗ cũ: con nào bước vào thì mù
    foe.nudge(0, from.z - foe.position.z);
    play(0.1);
    expect(foe.blind).toBeGreaterThan(2.8);
    let swung = false;
    play(2.5, () => { swung ||= foe.state === "windup"; });
    expect(swung).toBe(false);
    play(4, () => { swung ||= foe.state === "windup"; return !swung; });
    expect(swung).toBe(true);
  });

  it("đang vung mà bị mù thì đòn không đuổi theo nữa", () => {
    const made = field("da", [["scarecrow", 0, 13]]), { combat, play } = made, [foe] = combat.foes;
    foe.facing = 0;
    foe.wake();
    foe.enter("windup");
    foe.blind = 3;
    combat.player.teleport(new THREE.Vector3(3, 0, 13), 0);
    play(0.3);
    expect(foe.facing).toBeCloseTo(0);
  });

  it("Đêm Loang chém đủ tám nhát, chia lượt cho mọi con trong vùng", () => {
    const made = field("da", [["scarecrow", 0, 12], ["scarecrow", 3, 14], ["scarecrow", -3, 16], ["scarecrow", 14, 15]]), { combat, input, play } = made;
    pin(made);
    combat.party.active.energy = 100;
    input.tap("ultimate");
    play(2.6);
    const cuts = only(made, "hit").filter(({ quiet }) => !quiet), count = combat.foes.map(foe => cuts.filter(cut => cut.foe === foe).length);
    expect(only(made, "cut")).toHaveLength(8);
    expect(count[3]).toBe(0);
    for (const each of count.slice(0, 3)) expect(each).toBeGreaterThanOrEqual(2);
  });
});

describe("dịch chuyển", () => {
  const stand = (world: CollisionWorld, at: [number, number, number]) => {
    const player = makePlayer(world, at), still = { x: 0, y: 0, jumpHeld: false, takeJumpPress: () => false };
    for (let i = 0; i < 30; i += 1) player.step(DT, still, 0);
    return player;
  };
  const floor = (...boxes: Parameters<CollisionWorld["box"]>[0][]) => {
    const world = new CollisionWorld(0.7);
    for (const box of boxes) world.box(box);
    world.build();
    return world;
  };
  const plate = { x: 0, y: -1, z: 0, width: 20, height: 1, depth: 20 };

  it("không xuyên tường, dù mỏng", () => {
    const player = stand(floor(plate, { x: 0, y: 0, z: 4, width: 20, height: 3, depth: 0.1 }), [0, 0, 0]);
    player.blink({ x: 0, z: 8 });
    expect(player.position.z).toBeLessThan(3.7);
    expect(player.position.z).toBeGreaterThan(3);
  });
  it("không ra ngoài mép, không nhảy qua khe", () => {
    const player = stand(floor(plate, { x: 0, y: -1, z: 14, width: 20, height: 1, depth: 5 }), [0, 0, 5]), still = { x: 0, y: 0, jumpHeld: false, takeJumpPress: () => false };
    player.blink({ x: 0, z: 13 });
    expect(player.position.z).toBeLessThan(10);
    for (let i = 0; i < 60; i += 1) player.step(DT, still, 0);
    expect(player.state).toBe("ground");
    expect(player.position.y).toBeCloseTo(0, 1);
  });
  it("lên được bậc thềm, và rơi vực sau đó vẫn hồi sinh ở chỗ cũ", () => {
    const player = stand(floor(plate, { x: 0, y: 0, z: 6, width: 6, height: 0.25, depth: 4 }), [0, 0, 0]), safe = player.restingPlace.point;
    expect(player.blink({ x: 0, z: 6 })).toBeGreaterThan(5.5);
    expect(player.position.y).toBeCloseTo(0.25, 1);
    player.respawn();
    expect(player.position.distanceTo(safe)).toBeLessThan(0.1);
  });
});
