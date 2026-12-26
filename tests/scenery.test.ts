import { readdirSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { PropRig } from "../src/adventure/propRig";
import { Wildlife } from "../src/adventure/wildlife";
import { finish } from "../src/core/slices";
import { FIELD_CAMPS } from "../src/data/fieldQuest";
import { DRAGONFLIES, EGRETS, LONE_DOLLS, WAKES } from "../src/data/scenery";
import { BANK_DECOR, CAVE, CRANKS, FALLS, PADDIES, STEPS, TERRACE_ISLAND, TIERS } from "../src/data/terraces";
import { insideRim } from "../src/world/Island";
import { bankDecor, bankStretches } from "../src/world/terraces/bankDecor";
import { edgeAt, groundInfo, lakeAt, rad, roadDistance, spot, steps } from "../src/world/terraces/shape";
import { fieldTint, ripeness, riceTones } from "../src/world/terraces/tones";
import { dirtEdge, trailDistance } from "../src/world/terraces/trails";
import { Wading } from "../src/world/terraces/Wakes";
import { plunge, waterMesh } from "../src/world/terraces/water";

const triangles = (mesh: THREE.Mesh) => (mesh.geometry.index?.count ?? mesh.geometry.getAttribute("position").count) / 3;

describe("màu lúa và lối mòn", () => {
  it("lúa ngả vàng dần theo tầng, thửa nào cũng vàng hơn mọi thửa ở tầng dưới", () => {
    const crops = ["young", "green", "gold"] as const;
    for (let tier = 2; tier <= 5; tier += 1) for (const low of crops) for (const high of crops) expect(ripeness(tier, high)).toBeGreaterThan(ripeness(tier - 1, low));
    // Đỏ tăng dần so với lục: từ xanh sang vàng
    const warm = (hex: string) => parseInt(hex.slice(1, 3), 16) - parseInt(hex.slice(3, 5), 16);
    const list = [1, 2, 3, 4, 5].map(tier => warm(fieldTint(tier, "green")));
    expect([...list].sort((a, b) => a - b)).toEqual(list);
    for (const color of riceTones(3, "gold")) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("lối mòn nằm trên bờ khô, không lấn vào ruộng nước, và không đổi đường của luật chơi", () => {
    let trodden = 0;
    for (const { tier, from, to } of PADDIES) for (let i = 0; i <= 12; i += 1) {
      const angle = from + ((to - from) * i) / 12, { x, z } = spot(angle, edgeAt(tier, rad(angle)) - TIERS.dyke / 2);
      if (insideRim(TERRACE_ISLAND, x, z) < 2) continue;
      expect(trailDistance(x, z), `${tier}: ${angle}`).toBeLessThan(0);
      trodden += 1;
      const middle = spot(from + (to - from) / 2, (edgeAt(tier + 1, rad(angle)) + edgeAt(tier, rad(angle))) / 2);
      expect(trailDistance(middle.x, middle.z)).toBeGreaterThan(0.8);
    }
    expect(trodden).toBeGreaterThan(150);
    for (let i = 0; i < 4000; i += 1) {
      const { x, z } = spot((i * 37.3) % 180 - 90, 22 + ((i * 7.77) % 74));
      if (trailDistance(x, z) < 0) expect(groundInfo(x, z).wet, `${x}, ${z}`).toBeLessThan(0.65);
      expect(dirtEdge(x, z)).toBeLessThanOrEqual(roadDistance(x, z));
    }
  });
});

describe("thác và nước", () => {
  it("thác không đè bậc đá, tay quay, cửa hang; cả vùng nước ít tam giác", () => {
    for (const { tier, angle, wide } of FALLS) {
      const edge = edgeAt(tier, rad(angle)), away = (other: number) => Math.abs(rad(angle - other)) * edge;
      expect(away(STEPS.angles[tier - 1]), `bậc đá ${tier}: ${angle}`).toBeGreaterThan(wide / 2 + STEPS.width / 2 + 0.8);
      if (tier === 3) expect(away(CAVE.angle)).toBeGreaterThan(wide / 2 + CAVE.width);
      for (const crank of CRANKS) { const { x, z } = spot(crank.angle, crank.out), at = spot(angle, edge); expect(Math.hypot(at.x - x, at.z - z), `tay quay cạnh ${tier}: ${angle}`).toBeGreaterThan(wide / 2 + 1); }
      const foot = spot(angle, edge + TIERS.riser + 0.6);
      expect(plunge(foot.x, foot.z)).toBeLessThan(0.8);
    }
    const { mesh } = finish(waterMesh());
    expect(triangles(mesh)).toBeLessThan(6000);
    for (const name of ["position", "field", "bed", "kind"]) expect(mesh.geometry.getAttribute(name).array.every(Number.isFinite), name).toBe(true);
  });

  it("vòng gợn: đi thì theo bước, đứng thì thưa, trên cạn thì không có, dịch chuyển không để lại vệt", () => {
    const wading = new Wading(), who = {}, dt = 1 / 60;
    let x = 0, rings = 0, entered = 0;
    const go = (seconds: number, speed: number, wet: boolean) => {
      rings = entered = 0;
      for (let i = 0; i < seconds * 60; i += 1) { x += speed * dt; const news = wading.step(who, x, 0, wet, dt); if (news?.ring) rings += 1; if (news?.entered) entered += 1; }
      return rings;
    };
    expect(go(2, 6, false)).toBe(0);
    expect(go(2, 6, true)).toBeGreaterThan(8);
    expect(entered).toBe(1);
    expect(wading.step(who, x += 0.1, 0, true, dt)!.pace).toBeGreaterThan(WAKES.splash);
    expect(go(4, 0, true)).toBeLessThan(5);
    expect(wading.step(who, x += 40, 0, true, dt)).toBeNull();
    // Tạm dừng thì không thêm vòng nào
    expect(wading.step(who, x, 0, true, 0)).toBeNull();
  });
});

describe("vách đất", () => {
  it("món nào cũng chừa bậc đá và cửa hang, đứng đâu cũng chỉ gửi một ít tam giác", () => {
    // Gom khoảng cách nhỏ nhất rồi mới so: hàng trăm nghìn đỉnh mà so từng cái thì rất lâu
    let nearStep = Infinity, nearCave = Infinity;
    for (const { stretch: { tier, points }, a } of finish(bankStretches())) {
      const fall = FALLS.some(each => each.tier === tier && Math.abs(rad(each.angle) - a) < 1e-9);
      for (let i = 0; i < points.length; i += 3) {
        const x = points[i], z = points[i + 2], out = Math.hypot(x, z - 188), angle = Math.atan2(x, 188 - z), step = steps[tier - 1];
        if (!fall) nearStep = Math.min(nearStep, Math.abs(angle - rad(step.angle)) * out);
        if (tier === 3) nearCave = Math.min(nearCave, Math.abs(angle - rad(CAVE.angle)) * out);
      }
    }
    expect(nearStep).toBeGreaterThan(STEPS.width / 2);
    expect(nearCave).toBeGreaterThan(CAVE.width / 2);
    const { mesh, update } = finish(bankDecor());
    let most = 0;
    for (const angle of [-60, -40, -20, 0, 20, 40, 60]) for (const out of [92, 81, 66, 50, 36, 26]) {
      const { x, z } = spot(angle, out);
      update(new THREE.Vector3(x, groundInfo(x, z).y + 3, z));
      most = Math.max(most, mesh.geometry.drawRange.count / 3);
    }
    expect(most).toBeGreaterThan(1500);
    expect(most).toBeLessThan(16000);
    expect(BANK_DECOR.wide).toHaveLength(TIERS.edges.length);
  });
});

describe("cò, chuồn chuồn, bù nhìn thường", () => {
  it("chỗ đậu nằm trong đảo, không ở lòng hồ; bù nhìn đứng giữa lúa, xa bù nhìn giả và đường", () => {
    expect(EGRETS.perches.length).toBeGreaterThanOrEqual(EGRETS.count * 2);
    for (const { angle, out } of EGRETS.perches) {
      const { x, z } = spot(angle, out);
      expect(insideRim(TERRACE_ISLAND, x, z), `${angle}, ${out}`).toBeGreaterThan(2);
      expect(lakeAt(x, z), `${angle}, ${out}`).toBe(-1);
      expect(groundInfo(x, z).bank, `${angle}, ${out}`).toBe(0);
    }
    for (const { angle, out } of DRAGONFLIES.homes) { const { x, z } = spot(angle, out); expect(groundInfo(x, z).bank).toBe(0); }
    for (const { angle, out } of LONE_DOLLS) {
      const { x, z } = spot(angle, out), label = `${angle}, ${out}`;
      expect(groundInfo(x, z).wet, label).toBe(1);
      expect(dirtEdge(x, z), label).toBeGreaterThan(0.8);
      for (const { foes } of FIELD_CAMPS) for (const foe of foes) expect(Math.hypot(foe.x - x, foe.z - z), label).toBeGreaterThan(5);
    }
  });

  it("tới gần thì cò bay sang chỗ khác, không hai con nào chung một chỗ; mức Thấp cất chuồn chuồn", () => {
    const group = new THREE.Group(), wild = new Wildlife(new PropRig(group), group, new Map()), far = new THREE.Vector3(500, 0, 0), [first] = wild.egrets, start = first.at.clone(), before = first.perch;
    for (let i = 0; i < 60; i += 1) wild.update(1 / 60, far, true);
    expect(first.at.distanceTo(start)).toBe(0);
    const feet = start.clone().add(new THREE.Vector3(2, 0, 0));
    let top = 0;
    for (let i = 0; i < 60 * 20; i += 1) { wild.update(1 / 60, feet, true); top = Math.max(top, first.at.y - Math.max(start.y, wild.perches[first.perch].y)); }
    expect(first.perch).not.toBe(before);
    expect(first.trip).toBe(0);
    expect(top).toBeGreaterThan(1);
    expect(first.at.distanceTo(feet)).toBeGreaterThan(EGRETS.shy);
    expect(new Set(wild.egrets.map(({ perch }) => perch)).size).toBe(EGRETS.count);
    for (const { at, home } of wild.flies) expect(at.distanceTo(home)).toBeLessThan(DRAGONFLIES.reach + 0.6);
    wild.update(1 / 60, far, false);
    for (const { root } of wild.flies) expect(root.scale.x).toBeLessThan(0.01);
  });
});

describe("giao diện", () => {
  const css = readdirSync("src/ui/styles").map(file => readFileSync(`src/ui/styles/${file}`, "utf8")).join("\n");
  it("mọi thanh vơi từ phải sang trái, lề nào cũng đi qua biến an toàn", () => {
    expect(css).not.toMatch(/transform-origin:\s*right/);
    // Tai thỏ chỉ được tính ở một chỗ, nếu không có món quên cộng 20px
    expect(css.match(/env\(safe-area-inset/g)).toHaveLength(4);
    for (const side of ["left", "right", "top", "bottom"]) expect(css).toContain(`--safe-${side}: calc(20px + env(safe-area-inset-${side}, 0px));`);
  });
});
