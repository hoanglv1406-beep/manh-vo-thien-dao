import { expect, test } from "vitest";
import * as THREE from "three";
import { CAMERA } from "../src/data/camera";
import { FADE } from "../src/data/look";
import { HOUSE, LANTERN } from "../src/data/world";
import { Fader } from "../src/world/Fade";
import { addHull } from "../src/world/Outline";
import { village } from "./villageHelpers";

const find = (name: string) => {
  const list: THREE.InstancedMesh[] = [];
  village.group.traverse(object => { if (object instanceof THREE.InstancedMesh && (object.name === name || object.parent?.name === name)) list.push(object); });
  return list;
};

test("viền không rách ở góc: các đỉnh trùng chỗ phồng ra cùng một hướng", () => {
  const box = addHull(new THREE.BoxGeometry(2, 1, 3).toNonIndexed()), at = box.getAttribute("position"), hull = box.getAttribute("hull");
  const seen = new Map<string, THREE.Vector3>();
  for (let i = 0; i < at.count; i += 1) {
    const point = new THREE.Vector3().fromBufferAttribute(at, i), out = new THREE.Vector3().fromBufferAttribute(hull, i), key = point.toArray().join();
    expect(out.length()).toBeCloseTo(1, 4);
    expect(out.dot(point)).toBeGreaterThan(0);
    const other = seen.get(key);
    if (other) expect(other.distanceTo(out)).toBeLessThan(1e-4);
    seen.set(key, out);
  }
  expect(seen.size).toBe(8);
});

test("vật giữa camera và Lam mờ đi, vật bên cạnh và sau lưng Lam giữ nguyên, hết chắn thì rõ lại", () => {
  const ball = (x: number, z: number) => new THREE.Sphere(new THREE.Vector3(x, 1, z), 1), fader = new Fader();
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
  fader.add([ball(0, 5), ball(4, 5), ball(0, -4)], 0.5, mesh);
  const seen = mesh.geometry.getAttribute("seen"), lam = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 120; i += 1) fader.update(1 / 60, new THREE.Vector3(0, 1, 10), lam);
  expect(seen.getX(0)).toBeCloseTo(FADE.least, 1);
  expect(seen.getX(1)).toBeGreaterThan(0.99);
  expect(seen.getX(2)).toBeGreaterThan(0.99);
  for (let i = 0; i < 120; i += 1) fader.update(1 / 60, new THREE.Vector3(10, 1, 0), lam);
  expect(seen.getX(0)).toBeGreaterThan(0.99);
});

test("đèn trên dây chăng treo cao hơn camera ở góc nhìn mặc định", () => {
  const eye = CAMERA.eyeHeight + CAMERA.distance * Math.sin(CAMERA.startTilt);
  const lowest = LANTERN.poleHeight - 0.05 - LANTERN.sag - LANTERN.cord - LANTERN.size * 2.2;
  expect(lowest).toBeGreaterThan(eye);
  // Đèn dưới mái hiên không chạm sàn hiên.
  expect(HOUSE.wall - 0.18 - LANTERN.houseCord - LANTERN.size * 3.1).toBeGreaterThan(0.8);
});

test("cỏ dày, gần camera vẽ đủ, xa thì bớt, quá tầm thì không vẽ", () => {
  const eye = new THREE.Vector3(0, 3, 10), still = new THREE.Vector3(0, 1, 4);
  village.update(0, 1 / 60, eye, still);
  const cells = find("cỏ"), near = cells.reduce((sum, mesh) => sum + mesh.count, 0);
  expect(cells.reduce((sum, mesh) => sum + mesh.instanceMatrix.count, 0)).toBeGreaterThan(35000);
  expect(near).toBeGreaterThan(8000);
  expect(near).toBeLessThan(26000);
  village.update(0, 1 / 60, eye.set(0, 3, 400), still);
  expect(cells.every(mesh => !mesh.visible)).toBe(true);
});

test("ba dáng cây tán lá, không hai cây nào cùng cỡ và cùng góc xoay", () => {
  const poses = new Set<string>(), matrix = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
  for (const name of ["cây round", "cây tiered", "cây flame"]) {
    const [mesh] = find(name);
    expect(mesh.count).toBe(5);
    for (let i = 0; i < mesh.count; i += 1) {
      mesh.getMatrixAt(i, matrix);
      matrix.decompose(at, turn, size);
      poses.add(`${size.x.toFixed(2)} ${size.y.toFixed(2)} ${turn.y.toFixed(2)}`);
    }
  }
  expect(poses.size).toBe(15);
});
