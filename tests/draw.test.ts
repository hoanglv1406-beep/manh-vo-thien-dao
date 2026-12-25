import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { LOOK_OF_WORLD as LOOK } from "../src/data/world";
import { drawNearPieces, hideFar, placeAll } from "../src/world/Place";
import { castNear, shadowAcross, toSun } from "../src/world/Shadows";

describe("chỉ vẽ thứ nhìn thấy được", () => {
  it("bóng: giữ mọi vật có bóng rơi vào vùng bóng, bỏ vật ở ngoài", () => {
    const R = LOOK.shadowRadius, mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1), new THREE.MeshBasicMaterial(), 4);
    const spots = [shadowAcross.clone().multiplyScalar(R + 0.5), shadowAcross.clone().multiplyScalar(R + 6), toSun.clone().multiplyScalar(60), new THREE.Vector3()];
    placeAll(mesh, spots.map(({ x, y, z }) => ({ x, y, z, turn: 0, scale: 1 })));
    const { twin, update } = castNear(mesh);
    update(new THREE.Vector3());
    expect(twin.count).toBe(0);
    (twin.onBeforeShadow as () => void)();
    expect(twin.count).toBe(3);
    (twin.onAfterShadow as () => void)();
    // Lượt vẽ thường không được vẽ bản sao thêm lần nữa
    expect(twin.count).toBe(0);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.count).toBe(4);
  });

  it("khối có tầm nhìn: tính từ mép khối, xa quá thì ẩn, lại gần thì hiện", () => {
    const root = new THREE.Group(), far = new THREE.Mesh(new THREE.SphereGeometry(10)), always = new THREE.Mesh(new THREE.SphereGeometry(10));
    root.position.x = 100;
    far.userData.reach = 40;
    root.add(far, always);
    const update = hideFar(root);
    for (const [x, seen] of [[0, false], [49, false], [51, true], [100, true]] as const) {
      update(new THREE.Vector3(x, 0, 0));
      expect(far.visible).toBe(seen);
      expect(always.visible).toBe(true);
    }
  });

  it("mesh gộp: món xa không gửi đi, món gần đủ mọi đỉnh", () => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry()), at = (x: number) => new THREE.Vector3(x, 0, 0);
    mesh.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9 * 3), 3));
    const sift = drawNearPieces(mesh, [{ at: at(100), count: 3, reach: 40 }, { at: at(0), count: 3, reach: 40 }, { at: at(200), count: 3, reach: Infinity }]);
    const shown = () => [...mesh.geometry.index!.array.slice(0, mesh.geometry.drawRange.count)];
    sift(at(0));
    expect(shown()).toEqual([3, 4, 5, 6, 7, 8]);
    sift(at(100));
    expect(shown()).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].slice(0, 3).concat([6, 7, 8]));
  });
});
