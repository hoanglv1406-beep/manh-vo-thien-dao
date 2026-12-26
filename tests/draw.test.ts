import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { LOOK_OF_WORLD as LOOK } from "../src/data/world";
import { drawNearPieces, hideFar, placeAll } from "../src/world/Place";
import { castNear, shadowAcross, toSun } from "../src/world/Shadows";
import { FAR_ISLETS } from "../src/data/world";
import { settings } from "../src/settings/settings";
import { createSky } from "../src/world/Sky";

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

  it("món dán trên vách: đứng sau vách thì không gửi, bớt tầm vẽ thì bớt món", () => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry());
    mesh.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6 * 3), 3));
    const sift = drawNearPieces(mesh, [{ at: new THREE.Vector3(), count: 3, reach: 40, facing: new THREE.Vector3(1, 0, 0) }, { at: new THREE.Vector3(20, 0, 0), count: 3, reach: 40 }]);
    const sent = (x: number, view = 1) => { sift(new THREE.Vector3(x, 0, 0), view); return mesh.geometry.drawRange.count; };
    expect(sent(10)).toBe(6);
    expect(sent(-10)).toBe(3);
    expect(sent(-10, 0.3)).toBe(0);
    expect(mesh.visible).toBe(false);
  });

  it("đảo xa: chỉ gửi đảo trong khung nhìn, quay đủ vòng thì đảo nào cũng hiện, tầm nhìn ngắn thì bớt", () => {
    const sky = createSky(), islets = sky.group.getObjectByName("đảo xa") as THREE.Mesh, all = islets.geometry.getAttribute("position").count;
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 700), seen = new Set<number>();
    const look = (x: number, y: number, z: number) => {
      camera.position.set(0, 3, 10);
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
      sky.update(0, camera);
      const { index, drawRange } = islets.geometry;
      return new Set(Array.from(index!.array.slice(0, drawRange.count)));
    };
    for (const spec of FAR_ISLETS) {
      const part = look(spec.x, spec.y, spec.z);
      expect(islets.visible).toBe(true);
      expect(part.size).toBeLessThan(all * 0.7);
      for (const each of part) seen.add(each);
    }
    expect(seen.size).toBe(all);

    const last = FAR_ISLETS.at(-1)!, before = look(last.x, last.y, last.z).size;
    settings.set("graphics", { view: 0.5 });
    expect(look(last.x, last.y, last.z).size).toBeLessThan(before);
    settings.reset("graphics");
  });
});
