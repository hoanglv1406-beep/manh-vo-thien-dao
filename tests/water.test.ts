import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { PromptKind } from "../src/adventure/events";
import { Fields } from "../src/adventure/Fields";
import type { ZoneEvent } from "../src/adventure/ZoneRules";
import { Progress } from "../src/adventure/Progress";
import { PLAYER } from "../src/data/player";
import { CAVE, CRANKS, ISLET, LAKE, LAKES, PIER, RAFT, TERRACE_ISLAND } from "../src/data/terraces";
import type { PlayerController } from "../src/player/PlayerController";
import { cleanSave } from "../src/save/save";
import { Water } from "../src/water/Water";
import { insideRim } from "../src/world/Island";
import { caveFoot, groundInfo, lakeAt, pierTop, spot, terraceGround, tierY } from "../src/world/terraces/shape";
import { buildTerraces, terraceStations } from "../src/world/terraces/Terraces";
import { DT, FakeInput, makePlayer } from "./helpers";

const { world } = buildTerraces();
let last: Fields | undefined;
const HIGH = tierY(LAKES[0].tier) + LAKE.high;

/** Ruộng thật với cửa nước và bè. levels: mức ba hồ lúc bắt đầu. */
function fields(at: { x: number; y?: number; z: number }, levels: readonly boolean[] = LAKES.map(({ high }) => high), progress = new Progress()) {
  if (last) last.raft["toggle"].on = false;
  LAKES.forEach(({ id }, i) => { progress.water[id] = levels[i]; });
  const water = new Water(progress), main = last = new Fields(world, progress, water), input = new FakeInput(), events: ZoneEvent[] = [];
  const player = makePlayer(world, [at.x, at.y ?? terraceGround(at.x, at.z) + 0.05, at.z], { water });
  /** Đi về một hướng nhìn; each trả về false thì dừng. */
  const play = (seconds: number, each?: (time: number) => boolean | void, view = 0) => {
    for (let i = 0; i < seconds / DT; i += 1) { player.step(DT, input, view); main.step(DT, player); events.push(...main.drain()); if (each?.(i * DT) === false) return true; }
    return false;
  };
  /** Đi thẳng tới một điểm. jump: bấm nhảy liên tục. */
  const go = (x: number, z: number, near = 0.4, seconds = 20, jump = false) => {
    let beat = 0;
    const there = () => Math.hypot(player.position.x - x, player.position.z - z) < near;
    for (let time = 0; time < seconds && !there(); time += DT) {
      input.y = 1;
      if (jump && (beat += 1) % 60 === 1) input.press(); else if (beat % 60 > 30) input.release();
      player.step(DT, input, Math.atan2(player.position.x - x, player.position.z - z)); main.step(DT, player); events.push(...main.drain());
    }
    input.y = 0;
    input.release();
    return there();
  };
  /** Bấm phím Tương tác ở chỗ đang đứng, đúng luật tầm với của Adventure. */
  const press = (wanted?: PromptKind) => {
    let near = Infinity, use: (() => void) | undefined, kind: PromptKind | undefined;
    main.offer((offered, point, reach, act) => { const far = point.distanceTo(player.position); if (far < Math.min(reach, near)) { near = far; use = act; kind = offered; } });
    if (wanted && kind !== wanted) return false;
    use?.();
    events.push(...main.drain());
    return use !== undefined;
  };
  return { player, input, water, main, progress, events, play, go, press };
}
const middle = (i: number) => spot(LAKES[i].angle, LAKES[i].out);
const beside = (player: PlayerController, point: THREE.Vector3) => Math.hypot(player.position.x - point.x, player.position.z - point.z);

describe("bơi", () => {
  it("nước cao thì nổi, bơi chậm hơn chạy, không tốn thể lực; bơi vào bờ thì đứng dậy đi tiếp", () => {
    const at = middle(0), game = fields({ ...at, y: HIGH + 1.5 }), { player, input, play } = game;
    play(2);
    expect(player.state).toBe("swim");
    expect(player.position.y).toBeCloseTo(HIGH - PLAYER.swim.float, 1);
    input.y = 1;
    let fastest = 0;
    play(1.2, () => { fastest = Math.max(fastest, Math.hypot(player.velocity.x, player.velocity.z)); });
    expect(fastest).toBeGreaterThan(3);
    expect(fastest).toBeLessThanOrEqual(PLAYER.swim.speed + 0.01);
    input.y = 0;
    const shore = spot(-19.6, 74.6);
    expect(game.go(shore.x, shore.z)).toBe(true);
    expect(player.state).toBe("ground");
    expect(player.respawns).toBe(0);
  });

  it("nước thấp thì đi bộ dưới đáy, không bơi", () => {
    const { player, play } = fields(middle(0), [false, false, true]);
    play(1);
    expect(player.state).toBe("ground");
    expect(player.position.y).toBeLessThan(tierY(2) - 2);
  });

  it("đang đứng dưới đáy mà nước dâng: được nâng lên, rồi bơi ra bờ được. Nước hạ thì đáp nhẹ xuống đáy", () => {
    const game = fields(middle(0), [false, false, true]), { player, water, play } = game;
    play(1);
    water.toggle(0);
    play(7);
    expect(player.state).toBe("swim");
    expect(player.position.y).toBeCloseTo(HIGH - PLAYER.swim.float, 1);
    water.toggle(0);
    play(7);
    expect(player.state).toBe("ground");
    expect(player.respawns).toBe(0);
  });

  it("đang ở trong hang mà nước dâng ngập: vẫn bơi ra ngoài được", () => {
    const inside = spot(CAVE.angle, caveFoot.out + 1.5), game = fields({ ...inside, y: caveFoot.y + 0.1 }, [false, false, true]), { player, water, play } = game;
    play(0.5);
    water.toggle(0);
    play(8);
    const out = middle(0);
    expect(game.go(out.x, out.z, 0.8, 12)).toBe(true);
    play(1.5);
    expect(player.position.y).toBeCloseTo(HIGH - PLAYER.swim.float, 1);
  });
});

describe("ba câu đố nước", () => {
  it("Đáy Hồ Cạn: nước cao thì không lấy được đá, hạ nước rồi đi bộ vào hang lấy", () => {
    const start = spot(-19.6, 74.6), game = fields(start), { player, progress, play, press, go } = game, out = middle(0);
    play(0.3);
    // Bơi khắp mặt hồ phía trên cửa hang vẫn không với tới
    expect(go(out.x, out.z)).toBe(true);
    for (let k = 0; k <= 8; k += 1) { const p = spot(CAVE.angle, caveFoot.out + 0.6 + k * 0.6); go(p.x, p.z, 0.5, 3); expect(press("stone")).toBe(false); }
    expect(go(start.x, start.z)).toBe(true);
    expect(press("crank")).toBe(true);
    expect(game.events).toContainEqual({ type: "water", lake: "can", high: false });
    play(6);
    const mouth = spot(CAVE.angle, caveFoot.out + 4.5), inside = spot(CAVE.angle, caveFoot.out + 1.6);
    expect(go(mouth.x, mouth.z)).toBe(true);
    expect(go(inside.x, inside.z)).toBe(true);
    expect(press("stone")).toBe(true);
    expect(progress.puzzles.has("bac-nuoc")).toBe(true);
    expect(press("stone")).toBe(false);
    expect(go(mouth.x, mouth.z) && go(start.x, start.z)).toBe(true);
    expect(player.respawns).toBe(0);
  });

  it("Bè Qua Hồ: nước cạn thì bè nằm im; dâng nước, đẩy bè tới bệ, nhảy từ bè lên lấy gỗ", () => {
    const start = spot(19.6, 58.4), game = fields(start), { player, progress, main: { raft, timberAt }, events, play, press, go } = game;
    const tail = () => spot(RAFT.from + (RAFT.to - RAFT.from) * progress.raft - 3.1, RAFT.out);
    play(0.3);
    expect(raft.afloat).toBe(false);
    expect(go(tail().x, tail().z)).toBe(true);
    { const p = spot(60, RAFT.out); go(p.x, p.z, 0.4, 3); }
    expect(progress.raft).toBe(0);
    expect(go(start.x, start.z)).toBe(true);
    expect(press("crank")).toBe(true);
    play(6);
    expect(raft.afloat).toBe(true);
    // Không có bè thì bơi tới bệ cũng không leo lên được
    const foot = spot(PIER.angle, PIER.out + 1.4);
    go(foot.x, foot.z, 0.4, 20);
    go(timberAt.x, timberAt.z, 0.3, 5, true);
    expect(player.position.y).toBeLessThan(pierTop - 0.5);
    // Bơi vòng ra sau bè rồi đẩy
    { const p = spot(38, 55.4); go(p.x, p.z, 0.5); const q = spot(27, 54); go(q.x, q.z, 0.5); }
    expect(go(tail().x, tail().z, 0.4)).toBe(true);
    for (let time = 0; time < 40 && !raft.docked; time += 0.1) { const p = spot(RAFT.from + (RAFT.to - RAFT.from) * progress.raft, RAFT.out); go(p.x, p.z, 0.2, 0.1); }
    expect(raft.docked).toBe(true);
    expect(events.filter(({ type }) => type === "raft")).toHaveLength(1);
    // Trèo lên bè từ dưới nước, nhảy sang bệ
    expect(go(raft.at.x, raft.at.z, 0.5, 8, true)).toBe(true);
    play(0.8);
    expect(player.position.y).toBeCloseTo(raft.at.y, 1);
    expect(go(timberAt.x, timberAt.z, 0.6, 8, true)).toBe(true);
    play(0.6);
    expect(player.position.y).toBeCloseTo(pierTop, 1);
    expect(press("timber")).toBe(true);
    expect(progress.puzzles.has("be-tre")).toBe(true);
  });

  it("cập bệ rồi thì bơi đẩy từ phía bên kia cũng không trôi ra", () => {
    const progress = new Progress();
    progress.raft = 1;
    const game = fields({ ...spot(RAFT.to + 3.1, RAFT.out), y: tierY(3) + 0.5 }, [true, true, true], progress);
    game.play(1);
    for (let time = 0; time < 2; time += 0.1) { const { x, z } = game.main.raft.at; game.go(x, z, 0.2, 0.1); }
    expect(progress.raft).toBe(1);
    expect(game.main.raft.docked).toBe(true);
  });

  it("bè đẩy được cả hai chiều; nước cạn giữa đường thì chờ, dâng lại thì đẩy tiếp", () => {
    const progress = new Progress();
    progress.raft = 0.5;
    const middleAngle = (RAFT.from + RAFT.to) / 2;
    for (const way of [-1, 1]) {
      progress.raft = 0.5;
      const at = spot(middleAngle - way * 3.1, RAFT.out), game = fields({ ...at, y: tierY(3) + 0.5 }, [true, true, true], progress);
      game.play(1);
      const push = (seconds: number) => { for (let time = 0; time < seconds; time += 0.1) { const { x, z } = game.main.raft.at; game.go(x, z, 0.2, 0.1); } };
      push(1.5);
      expect((progress.raft - 0.5) * way).toBeGreaterThan(0.03);
      game.water.toggle(1);
      game.play(7);
      const stuck = progress.raft;
      push(1);
      // Chỗ sâu nhất còn đủ nước đỡ bè, chỗ khác thì bè nằm trên bùn: đường nào cũng không chìm vào đất.
      expect(game.main.raft.at.y - terraceGround(game.main.raft.at.x, game.main.raft.at.z)).toBeGreaterThan(RAFT.thick - 0.01);
      game.water.toggle(1);
      game.play(7);
      push(2);
      expect((progress.raft - stuck) * way).toBeGreaterThan(0.03);
      expect(game.player.respawns).toBe(0);
    }
  });

  it("Ba Guồng: chỉ quay cùng lúc khi cả ba hồ đúng mức, xong rồi thì quay mãi", () => {
    const { water, progress, play, events } = fields(spot(-19.6, 74.6));
    play(1);
    expect(progress.puzzles.has("ba-guong")).toBe(false);
    water.toggle(1);
    play(6);
    expect(progress.puzzles.has("ba-guong")).toBe(false);
    water.toggle(2);
    play(3);
    expect(progress.puzzles.has("ba-guong"), "nước còn đang rút").toBe(false);
    play(4);
    expect(progress.puzzles.has("ba-guong")).toBe(true);
    expect(events).toContainEqual({ type: "solved", zone: "ruong-bac-thang", puzzle: "ba-guong" });
    water.toggle(0);
    play(1);
    expect([0, 1, 2].map(i => water.turning(i))).toEqual([1, 1, 1]);
  });
});

describe("không bao giờ kẹt đường", () => {
  // Lưới 0,5 m trên cả đảo: độ cao lấy từ va chạm thật.
  const STEP = 0.5, WIDE = 290, ray = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  const index = (x: number, z: number) => Math.round((z - TERRACE_ISLAND.z) / STEP + WIDE / 2) * WIDE + Math.round((x - TERRACE_ISLAND.x) / STEP + WIDE / 2);
  const heights = new Float32Array(WIDE * WIDE).fill(NaN), lakes = new Int8Array(WIDE * WIDE).fill(-1);
  const xOf = (n: number) => TERRACE_ISLAND.x + ((n % WIDE) - WIDE / 2) * STEP, zOf = (n: number) => TERRACE_ISLAND.z + (Math.floor(n / WIDE) - WIDE / 2) * STEP;
  if (last) last.raft["toggle"].on = false;
  for (let n = 0; n < heights.length; n += 1) {
    const x = xOf(n), z = zOf(n);
    if (insideRim(TERRACE_ISLAND, x, z) < 0.1) continue;
    const hit = world.solidRay(ray.set(x, 40, z), down, 60);
    if (hit >= 0) { heights[n] = 40 - hit; lakes[n] = lakeAt(x, z); }
  }
  const around = [1, -1, WIDE, -WIDE];
  /** Độ cao bàn chân ở một ô khi ba hồ đang ở mức levels. */
  const feet = (n: number, levels: readonly boolean[]) => {
    const lake = lakes[n];
    if (lake < 0) return heights[n];
    return Math.max(heights[n], tierY(LAKES[lake].tier) + (levels[lake] ? LAKE.high : LAKE.low) - PLAYER.swim.deep);
  };
  /** Mọi ô nối được với start. back: đi ngược, tức là từ ô đó tới được start. */
  function flood(start: number, levels: readonly boolean[], back: boolean, hop = back ? 1.2 : 1.5) {
    const from = new Int32Array(heights.length).fill(-1), queue = [start];
    from[start] = start;
    for (let i = 0; i < queue.length; i += 1) {
      const n = queue[i], y = feet(n, levels);
      for (const way of around) {
        const next = n + way, other = feet(next, levels);
        if (from[next] >= 0 || Number.isNaN(other)) continue;
        // Đứng trên đất thì nhảy được, đang bơi thì chỉ trườn lên chỗ thấp.
        const lower = back ? next : n;
        if ((back ? y - other : other - y) <= (feet(lower, levels) > heights[lower] + 0.01 ? 0.5 : hop)) { from[next] = n; queue.push(next); }
      }
    }
    return { from, queue };
  }
  const combos = Array.from({ length: 8 }, (_, i) => [0, 1, 2].map(bit => Boolean(i & (1 << bit))));
  const gate = terraceStations[0].point, cranks = CRANKS.map(({ angle, out }) => { const { x, z } = spot(angle, out - 0.9); return index(x, z); });
  const routes = combos.map(levels => ({ levels, reach: flood(index(gate.x, gate.z), levels, false).queue, home: [...cranks, index(gate.x, gate.z)].map(goal => flood(goal, levels, true)) }));

  it("tám tổ hợp mực nước: từ mọi chỗ tới được đều đi bộ hoặc bơi được tới cả ba tay quay và trạm", () => {
    const everywhere = new Set(routes.flatMap(({ reach }) => reach));
    expect(everywhere.size).toBeGreaterThan(15000);
    for (const { levels, home } of routes) for (const [goal, { from }] of home.entries()) {
      // Kể cả chỗ chỉ tới được ở mực nước khác: nước có thể đổi khi đang đứng đó.
      // Mặt bờ dốc thì không đứng được, chỉ trượt qua.
      const lost = [...everywhere].filter(n => from[n] < 0 && !groundInfo(xOf(n), zOf(n)).bank);
      expect(lost.slice(0, 5).map(n => `${xOf(n)}, ${zOf(n)}, cao ${heights[n].toFixed(2)}`), `${levels} → đích ${goal}, ${lost.length} ô kẹt`).toEqual([]);
    }
  });

  it("chạy thật theo đường tìm được: từ giữa mỗi hồ tới tay quay của nó, ở cả hai mức", () => {
    for (const [i, lake] of LAKES.entries()) for (const levels of [[true, true, true], [false, false, false]]) {
      const route = flood(cranks[i], levels, true, 0.5).from;
      for (const [aside, off] of [[0, 0], [0.6, 0], [-0.6, 0], [0, -0.6]]) {
        const at = spot(lake.angle + (aside * lake.wide * 57.3) / lake.out, lake.out + off * lake.deep), game = fields({ ...at, y: tierY(lake.tier) + 0.6 }, levels);
        game.play(1);
        let n = index(game.player.position.x, game.player.position.z), hops = 0;
        for (; n !== cranks[i] && hops < 400; hops += 1) { for (let k = 0; k < 3 && n !== cranks[i]; k += 1) n = route[n]; if (!game.go(xOf(n), zOf(n), 0.45, 5)) break; }
        expect(beside(game.player, game.main.cranks[i]), `${lake.name} ${levels[i]} lệch ${aside}, ${off}, dừng ở ${game.player.position.toArray().map(v => v.toFixed(1))}`).toBeLessThan(1.9);
        expect(game.press("crank")).toBe(true);
        expect(game.player.respawns).toBe(0);
      }
    }
  });

  it("mỏm đá giữa Hồ Guồng: nước cao thì trèo lên được, nước cạn thì không", () => {
    const at = spot(ISLET.angle, ISLET.out);
    for (const high of [true, false]) {
      const game = fields({ ...spot(ISLET.angle + 6, ISLET.out), y: tierY(4) + 0.5 }, [true, false, high]);
      game.play(1);
      game.go(at.x, at.z, 0.6, 8, true);
      game.play(0.6);
      const top = tierY(4) + LAKE.high + ISLET.above;
      if (high) expect(game.player.position.y).toBeCloseTo(top, 0); else expect(game.player.position.y).toBeLessThan(top - 1);
    }
  });
});

it("bản lưu giữ mực nước và chỗ của bè; thiếu hoặc hỏng thì về lúc đầu", () => {
  const base = { version: 4, savedAt: 1, station: "lang" };
  expect(cleanSave(base)).toMatchObject({ water: { can: true, be: false, guong: true }, raft: 0 });
  expect(cleanSave({ ...base, water: { can: false, be: "x", guong: false }, raft: 0.4 })).toMatchObject({ water: { can: false, be: false, guong: false }, raft: 0.4 });
  expect(cleanSave({ ...base, water: 3, raft: 9 }).raft).toBeLessThanOrEqual(1);
});
