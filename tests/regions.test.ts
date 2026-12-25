import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Slices } from "../src/core/slices";
import { PLAYER } from "../src/data/player";
import { REGIONS, VILLAGE_REGION } from "../src/data/regions";
import { settings } from "../src/settings/settings";
import { CollisionLayer, CollisionWorld } from "../src/world/Collision";
import { Regions, type RegionContent, type RegionSpec } from "../src/world/regions/Regions";
import { farVillage } from "../src/world/regions/village";
import { ground, raiseVillage } from "../src/world/Village";
import { outlineMaterial } from "../src/world/Outline";

const down = new THREE.Vector3(0, -1, 0), emptyWorld = () => new CollisionWorld(PLAYER.move.walkableNormalY);
const floorAt = (world: CollisionWorld, x: number, z: number, from = 60) => { const far = world.solidRay(new THREE.Vector3(x, from, z), down, 200); return far < 0 ? null : from - far; };

/** Vùng thử: một sàn vuông 20 m, dựng trong sáu lát. */
function plate(id: string, x: number, y = 0): RegionSpec & { raised: number } {
  return {
    id, x, z: 0, radius: 10, raised: 0, ground: () => y,
    *raise(): Slices<RegionContent> {
      const solids = new CollisionLayer(), group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.BoxGeometry(20, 1, 20), new THREE.MeshBasicMaterial()));
      for (let i = 0; i < 5; i += 1) yield;
      solids.box({ x, y: y - 1, z: 0, width: 20, height: 1, depth: 20 });
      yield* solids.build();
      this.raised += 1;
      return { group, solids };
    },
    far: () => new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()),
  };
}

/** Đồng hồ giả: mỗi lần hỏi giờ trôi 1 ms, nên mỗi khung dựng được một số lát cố định. */
function setup(specs: RegionSpec[]) {
  let clock = 0;
  const world = emptyWorld(), scene = new THREE.Group();
  return { world, scene, regions: new Regions(specs, { world, scene, now: () => (clock += 1) }) };
}

describe("tải và gỡ vùng", () => {
  it("tải dần qua nhiều khung hình, gỡ khi đi xa hẳn", () => {
    const { regions, world, scene } = setup([plate("a", 0)]);
    regions.update({ x: 135, z: 0 }, 2);
    expect(regions.stateOf("a")).toBe("building");
    expect(floorAt(world, 0, 0)).toBeNull();
    for (let i = 0; i < 10; i += 1) regions.update({ x: 135, z: 0 }, 2);
    expect(regions.stateOf("a")).toBe("here");
    expect(floorAt(world, 0, 0)).toBeCloseTo(0);
    regions.update({ x: 10 + REGIONS.unload + 1, z: 0 });
    expect(regions.stateOf("a")).toBe("away");
    expect(floorAt(world, 0, 0)).toBeNull();
    // Chỉ còn hình nhìn từ xa
    expect(scene.children).toHaveLength(1);
  });

  it("đi qua đi lại ở ranh giới không tải lại", () => {
    const spec = plate("a", 0), { regions } = setup([spec]);
    for (let i = 0; i < 200; i += 1) regions.update({ x: 10 + REGIONS.load + Math.sin(i / 5) * 25, z: 0 });
    expect(spec.raised).toBe(1);
  });

  it("bỏ dở khi quay đi lúc đang dựng", () => {
    const spec = plate("a", 0), { regions, scene } = setup([spec]);
    regions.update({ x: 0, z: 0 }, 1);
    regions.update({ x: 400, z: 0 }, 1);
    expect(regions.stateOf("a")).toBe("away");
    expect(spec.raised).toBe(0);
    expect(scene.children).toHaveLength(1);
  });

  it("đứng vào vùng chưa dựng thì có đất ngay", () => {
    const { regions, world } = setup([plate("a", 0), plate("b", 500, 7)]);
    regions.hold({ x: 500, z: 0 });
    expect(floorAt(world, 500, 0)).toBeCloseTo(7);
    expect(regions.stateOf("a")).toBe("away");
    expect(regions.ground(500, 0)).toBe(7);
    expect(regions.ground(0, 0)).toBe(0);
  });

  it("đi lại mười lượt: va chạm, hình và lượt nghe cài đặt không tích lại", () => {
    const { regions, world, scene } = setup([plate("a", 0), plate("b", 500)]);
    for (let i = 0; i < 10; i += 1) for (const [x, here, gone] of [[0, "a", "b"], [500, "b", "a"]] as const) {
      for (let frame = 0; frame < 12; frame += 1) regions.update({ x, z: 0 }, 2);
      expect(regions.stateOf(here)).toBe("here");
      expect(regions.stateOf(gone)).toBe("away");
      expect(floorAt(world, x, 0)).toBeCloseTo(0);
      expect(floorAt(world, 500 - x, 0)).toBeNull();
      expect(scene.children).toHaveLength(2);
    }
  });

  it("trả lại geometry và vật liệu riêng, để yên vật liệu dùng chung", () => {
    const own = new THREE.MeshBasicMaterial(), common = new THREE.MeshBasicMaterial(), shape = new THREE.BoxGeometry();
    common.userData.shared = true;
    const gone = vi.fn(), kept = vi.fn(), freed = vi.fn();
    own.addEventListener("dispose", gone);
    common.addEventListener("dispose", kept);
    shape.addEventListener("dispose", freed);
    const { regions } = setup([{ id: "a", x: 0, z: 0, radius: 5, ground: () => 0, *raise() {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(shape, own), new THREE.Mesh(shape, common));
      return { group, solids: new CollisionLayer() };
    } }]);
    regions.hold({ x: 0, z: 0 });
    regions.update({ x: 900, z: 0 });
    expect(gone).toHaveBeenCalledTimes(1);
    expect(freed).toHaveBeenCalled();
    expect(kept).not.toHaveBeenCalled();
  });
});

describe("làng là một vùng", () => {
  afterEach(() => vi.restoreAllMocks());

  // Mỗi lượt dựng trọn cả làng mất vài giây, nên hai lượt là hai test nối nhau trên cùng một thế giới.
  const { regions, world } = setup([{ id: "lang", ...VILLAGE_REGION, ground, *raise() { const { group, solids } = yield* raiseVillage(); return { group, solids }; } }]);
  const raiseAndLeave = () => {
    regions.hold({ x: 0, z: 0 });
    const floors = ([[0, 8], [-12, 4], [14, -6]] as const).map(([x, z]) => floorAt(world, x, z));
    expect(floors.every(floor => floor !== null)).toBe(true);
    regions.update({ x: 600, z: 0 });
    expect(floorAt(world, 0, 8)).toBeNull();
    return floors;
  };
  let first: (number | null)[] = [];

  it("dựng từng lát ra đúng mặt đất, gỡ thì hết đất", () => { first = raiseAndLeave(); }, 30_000);

  it("gỡ rồi dựng lại vẫn đúng mặt đất đó", () => {
    expect(first).toHaveLength(3);
    expect(raiseAndLeave()).toEqual(first);
  }, 30_000);

  it("nhìn từ xa dưới 6.000 tam giác", () => {
    const { geometry } = farVillage();
    expect((geometry.index?.count ?? geometry.getAttribute("position").count) / 3).toBeLessThan(6000);
  });

  it("viền thôi nghe cài đặt khi bị bỏ", () => {
    const stop = vi.fn();
    vi.spyOn(settings, "watch").mockReturnValue(stop);
    outlineMaterial().dispose();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});

describe("khối dời chỗ được", () => {
  it("chỉ chặn ở chỗ mới", () => {
    const world = emptyWorld(), wall = world.addToggle(new THREE.BoxGeometry(2, 2, 2), { on: true });
    wall.place(new THREE.Matrix4().makeTranslation(30, 5, 0));
    expect(floorAt(world, 0, 0)).toBeNull();
    expect(floorAt(world, 30, 0)).toBeCloseTo(6);
    wall.on = false;
    expect(floorAt(world, 30, 0)).toBeNull();
  });
});
