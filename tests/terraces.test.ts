import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { STEPS, TERRACE_BAMBOO, TERRACE_HOUSES, TERRACE_ISLAND, TERRACE_POLES, TERRACE_TREES, WATCHTOWERS, WHEELS } from "../src/data/terraces";
import { farTerraces } from "../src/world/regions/terraces";
import { insideRim } from "../src/world/Island";
import { CollisionWorld } from "../src/world/Collision";
import { groundInfo, roadDistance, roads, spot, steps, terraceGround } from "../src/world/terraces/shape";
import { buildTerraces, terraceStations } from "../src/world/terraces/Terraces";
import { RopeBridge, ropeBridgeEnds } from "../src/world/terraces/ropeBridge";
import { PLAYER } from "../src/data/player";
import { buildVillage } from "../src/world/Village";
import { DT, FakeInput, makePlayer, run } from "./helpers";

const region = buildTerraces(), village = buildVillage();
/** Thế giới đủ hai vùng, như trong game. */
const world = new CollisionWorld(PLAYER.move.walkableNormalY);
world.attach(region.solids);
world.attach(village.solids);
const bridge = new RopeBridge(world), down = new THREE.Vector3(0, -1, 0);
const spawn = (x: number, z: number, y = terraceGround(x, z) + 0.1) => makePlayer(world, [x, y, z], { killY: village.killY, updrafts: village.updrafts });

/** Đi bộ qua lần lượt từng điểm, trả về điểm bị kẹt hoặc null. */
function follow(player: ReturnType<typeof spawn>, line: readonly { x: number; z: number }[], input = new FakeInput()) {
  for (const [i, { x, z }] of line.entries()) {
    let time = 0;
    for (; time < 14 && Math.hypot(player.position.x - x, player.position.z - z) > 0.45; time += DT) {
      input.y = 1;
      player.step(DT, input, Math.atan2(player.position.x - x, player.position.z - z));
    }
    if (time >= 14) return { i, x, z, at: player.position.toArray() };
  }
  return null;
}

describe("Ruộng Bậc Thang: địa hình", () => {
  it("mặt đất va chạm khớp với độ cao tính bằng công thức", () => {
    let worst = 0;
    for (let i = 0; i < 700; i += 1) {
      const { x, z } = spot((i * 37.3) % 360 - 180, 3 + ((i * 7.77) % 92));
      if (insideRim(TERRACE_ISLAND, x, z) < 1.5 || groundInfo(x, z).bank) continue;
      const hit = region.world.solidRay(new THREE.Vector3(x, 60, z), down, 100), y = 60 - hit;
      // Trúng mái nhà, đá thì cao hơn, nhưng không chỗ nào được thấp hơn mặt đất.
      worst = Math.max(worst, terraceGround(x, z) - y);
    }
    expect(worst).toBeLessThan(0.45);
  });

  it("mọi thứ đặt trong đảo; cây, nhà, chòi đứng trên đất khô, không che đường", () => {
    const all = [...TERRACE_TREES, ...TERRACE_BAMBOO, ...TERRACE_HOUSES, ...WATCHTOWERS, ...TERRACE_POLES, ...WHEELS];
    for (const { angle, out } of all) { const { x, z } = spot(angle, out); expect(insideRim(TERRACE_ISLAND, x, z), `${angle}, ${out}`).toBeGreaterThan(1.2); }
    for (const { angle, out } of [...TERRACE_TREES, ...TERRACE_BAMBOO, ...WATCHTOWERS]) {
      const { x, z } = spot(angle, out), info = groundInfo(x, z);
      expect([info.wet, info.lake, info.bank], `${angle}, ${out}`).toEqual([0, 0, 0]);
      expect(roadDistance(x, z), `${angle}, ${out}`).toBeGreaterThan(0.7);
    }
  });

  it("đi bộ từ đầu cầu lên hết bậc đá tầng 5, rồi đi ngược về", () => {
    const start = ropeBridgeEnds().south, player = spawn(start.x, start.z + 1.5), up = roads.flat();
    run(player, new FakeInput(), 0.3);
    expect(follow(player, up)).toBeNull();
    expect(player.position.y).toBeGreaterThan(steps[4].y - 0.3);
    expect(follow(player, [...up].reverse())).toBeNull();
    expect(player.respawns).toBe(0);
  });

  it("không nhảy thẳng lên bờ dốc được, phải đi bậc đá", () => {
    for (const [angle, tier] of [[0, 1], [6, 3], [-30, 5]] as const) {
      const at = spot(angle, steps[tier - 1].top + 3), player = spawn(at.x, at.z), input = new FakeInput(), before = groundInfo(at.x, at.z).tier;
      input.y = 1;
      for (let i = 0; i < 8; i += 1) { input.press(); run(player, input, 0.7, Math.atan2(player.position.x, player.position.z - 188)); input.release(); }
      const { x, z } = player.position;
      expect(groundInfo(x, z).tier).toBeLessThanOrEqual(before);
    }
  });

  it("hai trạm đứng được, bậc đá nào cũng dốc vừa chân", () => {
    for (const { point } of terraceStations) {
      const player = spawn(point.x, point.z);
      run(player, new FakeInput(), 0.6);
      expect(player.state).toBe("ground");
      expect(player.position.distanceTo(point)).toBeLessThan(0.3);
    }
    expect(STEPS.angles).toHaveLength(6);
  });

  it("nhìn từ xa dưới 6.000 tam giác", () => {
    const { geometry } = farTerraces();
    expect(geometry.getAttribute("position").count / 3).toBeLessThan(6000);
  });
});

describe("cầu dây", () => {
  const { north, south } = ropeBridgeEnds();
  it("chưa có mảnh lõi thì cuộn lại: đi tới là chạm cuộn dây, lượn từ cột gió và đỉnh vách cũng không sang được", () => {
    bridge.set(false);
    const walker = spawn(north.x, north.z - 6, 0.6);
    run(walker, new FakeInput(), 0.3);
    const input = new FakeInput();
    input.y = 1;
    run(walker, input, 3, Math.PI);
    expect(walker.position.z).toBeLessThan(north.z + 0.5);
    // Từ đỉnh cột gió giữa hai đảo, bay thẳng về phía ruộng với mọi hướng hợp lý
    for (const x of [47, 40, 30, 20, 10, 0]) {
      const player = spawn(47, 13, 15.5), glide = new FakeInput();
      player.stamina.bonus = 300;
      player.stamina.refill();
      run(player, glide, 0.2);
      glide.press();
      glide.y = 1;
      for (let time = 0; time < 30 && !player.respawns; time += DT) player.step(DT, glide, Math.atan2(player.position.x - x, player.position.z - 100));
      expect(player.respawns, `bay về x = ${x}`).toBe(1);
    }
  });

  it("trải dần, xong thì đi được cả hai chiều", () => {
    bridge.set(false);
    expect(bridge.open()).toBe(true);
    expect(bridge.open()).toBe(false);
    let done = 0;
    for (let i = 0; i < 60 * 7; i += 1) if (bridge.step(DT)) done += 1;
    expect(done).toBe(1);
    const player = spawn(north.x, north.z - 3, 0.6);
    run(player, new FakeInput(), 0.3);
    expect(follow(player, [south, { x: south.x, z: south.z + 3 }, south, north, { x: north.x, z: north.z - 3 }])).toBeNull();
    expect(player.respawns).toBe(0);
  });
});
