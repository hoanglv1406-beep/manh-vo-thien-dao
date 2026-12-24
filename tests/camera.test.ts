import { expect, test } from "vitest";
import * as THREE from "three";
import { FollowCamera } from "../src/camera/FollowCamera";
import { CAMERA } from "../src/data/camera";
import { DT, greybox } from "./helpers";

const world = greybox();
const still = { x: 0, y: 0 };

function sees(pivot: THREE.Vector3, point: THREE.Vector3) {
  const dir = point.clone().sub(pivot);
  const length = dir.length();
  return world.sightRay(pivot, dir.divideScalar(length), length) < 0;
}

test("xoay hết vòng sát tường và vách: camera và cả 4 góc khung nhìn đều thông với đầu Lam", () => {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, CAMERA.near, CAMERA.far);
  const view = new FollowCamera(camera, world);
  for (const [x, z] of [[9.6, 0], [9.6, 6.3], [0, -9.6], [6.4, -12], [-7.6, 0]] as const) {
    view.behind(0);
    for (let i = 0; i < 400; i += 1) {
      view.update(DT, new THREE.Vector3(x, 0, z), { x: 0.03, y: Math.sin(i / 25) * 0.03 }, false);
      camera.updateMatrixWorld();
      expect(sees(view.pivot, camera.position)).toBe(true);
      for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        expect(sees(view.pivot, new THREE.Vector3(cx, cy, -1).unproject(camera))).toBe(true);
      }
      expect(camera.position.y).toBeGreaterThan(0.02);
    }
  }
});

test("nới ra từ từ sau khi hết bị chắn", () => {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, CAMERA.near, CAMERA.far);
  const view = new FollowCamera(camera, world);
  view.behind(-Math.PI / 2);
  view.update(DT, new THREE.Vector3(9.5, 0, 0), still, false);
  const close = view.distance;
  expect(close).toBeLessThan(1);
  view.update(DT, new THREE.Vector3(0, 0, 0), still, false);
  expect(view.distance - close).toBeLessThan(0.5);
  for (let i = 0; i < 240; i += 1) view.update(DT, new THREE.Vector3(0, 0, 0), still, false);
  expect(view.distance).toBeCloseTo(CAMERA.distance, 1);
});

test("chạy đều thì camera đi đều, kể cả khung hình không đều", () => {
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 16 / 9, CAMERA.near, CAMERA.far);
  const view = new FollowCamera(camera, world);
  view.behind(Math.PI);
  const feet = new THREE.Vector3(0, 0, 25), last = new THREE.Vector3();
  view.update(DT, feet, still, false);
  last.copy(camera.position);
  for (const dt of [1 / 144, 1 / 60, 1 / 30, 1 / 144, 1 / 60, 1 / 90]) {
    feet.z -= 6 * dt;
    view.update(dt, feet, still, false);
    expect(camera.position.distanceTo(last) / dt).toBeCloseTo(6, 2);
    last.copy(camera.position);
  }
});
