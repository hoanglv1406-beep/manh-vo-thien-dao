import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "../../core/random";
import { SLUICE } from "../../data/bull";
import { ARENA, STEPS, SUMMIT, TERRACE_HOUSES, TIERS, WATCHTOWER, WATCHTOWERS, WHEEL, WHEELS } from "../../data/terraces";
import { COLORS } from "../../data/world";
import { paint, type Batch } from "../Batch";
import type { Hook } from "../Lanterns";
import { addHull, buildingOutline } from "../Outline";
import { addRail, addStairs, addStiltHouse } from "../StiltHouse";
import { buildingMaterial } from "../toon";
import { edgeAt, outward, rad, spot, steps, terraceGround, tierY } from "./shape";

const THIN = { camera: false } as const, { rise, lip } = TIERS;

/** Bậc đá kè hai bên, dựa vào bờ dốc. Bậc chỉ để nhìn, chân đi trên mặt dốc ẩn. */
function addStoneSteps(batch: Batch, seed: number) {
  const random = seeded(seed), { run, width, count } = STEPS;
  for (let i = 0; i < count; i += 1) {
    const share = (i + 0.5) / count, y = rise * (1 - (i + 1) / count);
    batch.box(width + (random() - 0.5) * 0.16, 0.42, (run / count) * 1.25, 0, y + 0.07, run * share, COLORS.rock[i % 3]);
  }
  const slant = Math.atan2(rise, run), long = Math.hypot(rise, run) + 0.9, thick = 0.6, middle = long / 2;
  batch.ghostBox(width + 0.1, thick, long, 0, rise - Math.sin(slant) * middle - Math.cos(slant) * (thick / 2) + 0.04, Math.cos(slant) * middle - Math.sin(slant) * (thick / 2), { rx: slant });
  for (const side of [-1, 1]) {
    // Kè đá hai bên thấp dần theo bậc
    for (let i = 0; i < 4; i += 1) {
      const share = (i + 0.5) / 4, top = rise * (1 - share) + 0.3;
      batch.box(0.42, top + 0.7, run / 4 + 0.06, side * (width / 2 + 0.24), top / 2 - 0.35, run * share, COLORS.rock[(i + 1) % 4], { solid: THIN });
    }
  }
}

function addWatchtower(batch: Batch) {
  const { size, floor, wall, run } = WATCHTOWER, half = size / 2, top = floor + wall;
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    batch.beam(new THREE.Vector3(x * (half + 0.3), -0.6, z * (half + 0.3)), new THREE.Vector3(x * (half - 0.1), top, z * (half - 0.1)), 0.1, COLORS.woodDark);
    batch.ghostBox(0.24, floor, 0.24, x * (half + 0.1), floor / 2, z * (half + 0.1), THIN);
  }
  for (const side of [-1, 1]) {
    batch.beam(new THREE.Vector3(-half - 0.2, 0.5, side * (half + 0.18)), new THREE.Vector3(half, floor - 0.3, side * (half + 0.05)), 0.055, COLORS.bamboo);
    batch.beam(new THREE.Vector3(side * (half + 0.18), 0.5, half + 0.2), new THREE.Vector3(side * (half + 0.05), floor - 0.3, -half), 0.055, COLORS.bamboo);
  }
  batch.box(size + 0.2, 0.22, size + 0.2, 0, floor - 0.11, 0, COLORS.wood, { solid: {} });
  for (let i = 0; i < 7; i += 1) batch.box(size / 7 - 0.04, 0.03, size + 0.14, -half + (size * (i + 0.5)) / 7, floor + 0.005, 0, COLORS.plank[i % 3]);
  const edge = half - 0.02;
  addRail(batch, -edge, -edge, edge, -edge, floor);
  addRail(batch, -edge, -edge, -edge, edge, floor);
  addRail(batch, edge, -edge, edge, edge, floor);
  addRail(batch, -edge, edge, -0.6, edge, floor);
  addRail(batch, 0.6, edge, edge, edge, floor);
  addStairs(batch, 0, half + 0.1, floor, run, 1.15, 12);
  // Mái tranh bốn mặt, chỏm rơm
  batch.put(new THREE.ConeGeometry(size * 1.02, 1.5, 4).rotateY(Math.PI / 4).translate(0, top + 0.65, 0), COLORS.thatch[0]);
  batch.put(new THREE.ConeGeometry(size * 0.66, 1.2, 4).rotateY(Math.PI / 4).translate(0, top + 1.25, 0), COLORS.thatch[2]);
  batch.post(0.16, 0.5, 0, top + 1.65, 0, COLORS.thatch[1], { top: 0.05 });
  // Mõ tre treo ở góc và cờ báo
  batch.beam(new THREE.Vector3(half - 0.3, top - 0.1, -half + 0.3), new THREE.Vector3(half - 0.3, top - 0.55, -half + 0.3), 0.015, COLORS.rope, 4);
  batch.post(0.11, 0.55, half - 0.3, top - 1.1, -half + 0.3, COLORS.bamboo);
  batch.post(0.035, 1.9, -half - 0.1, top - 0.2, -half - 0.1, COLORS.bamboo);
  batch.box(0.85, 0.44, 0.03, -half + 0.34, top + 1.3, -half - 0.1, COLORS.cloth[1]);
}

/** Đống rơm quanh cọc tre. */
function addHaystack(batch: Batch, size: number) {
  batch.post(0.9 * size, 1.1 * size, 0, -0.15, 0, COLORS.thatch[0], { top: 1.05 * size, sides: 10, solid: THIN });
  batch.put(new THREE.ConeGeometry(1.15 * size, 1.25 * size, 10).translate(0, 1.5 * size, 0), COLORS.thatch[2], THIN);
  batch.post(0.05, 2.7 * size, 0, 0, 0, COLORS.woodDark);
}

/** Chuồng gà tre, chum nước, cối đá, dậu tre quanh xóm nhỏ. */
function addHamlet(batch: Batch) {
  const at = (angle: number, out: number, turn: number, build: () => void) => { const { x, z } = spot(angle, out); batch.at(x, terraceGround(x, z), z, outward(angle) + turn, build); };
  at(28.8, 84.3, 0.4, () => addHaystack(batch, 1));
  at(16.5, 79.6, 0, () => {
    for (const [x, size] of [[-0.5, 0.42], [0.45, 0.34], [1.2, 0.27]] as const) batch.post(size * 0.8, size * 1.7, x, -0.05, 0, COLORS.clay, { top: size * 0.62, sides: 10, solid: THIN });
  });
  at(29, 80.6, 0.8, () => {
    batch.post(0.55, 0.5, 0, 0, 0, COLORS.rock[1], { sides: 12, solid: THIN });
    batch.post(0.42, 0.34, 0, 0.5, 0, COLORS.rock[2], { sides: 12 });
    batch.beam(new THREE.Vector3(0, 0.78, 0), new THREE.Vector3(1.3, 0.78, 0.2), 0.045, COLORS.wood);
  });
  // Cày gỗ dựng nghỉ
  at(31.2, 86.6, 1.3, () => {
    batch.beam(new THREE.Vector3(-1.1, 0.08, 0), new THREE.Vector3(0.9, 0.55, 0), 0.055, COLORS.wood);
    batch.beam(new THREE.Vector3(0.1, 0.3, 0), new THREE.Vector3(0.75, 1.05, 0), 0.05, COLORS.woodDark);
    batch.put(new THREE.ConeGeometry(0.16, 0.5, 4).rotateZ(2.2).translate(-0.05, 0.08, 0), COLORS.rock[3]);
  });
  for (const [from, to, out] of [[17.6, 27, 87], [31.6, 38, 87.1]] as const) {
    const parts = Math.round(((to - from) * out) / 57.3 / 1.1);
    for (let i = 0; i <= parts; i += 1) {
      const a = from + ((to - from) * i) / parts, here = spot(a, out - 0.4), y = terraceGround(here.x, here.z);
      batch.post(0.045, 0.95, here.x, y - 0.1, here.z, COLORS.bamboo, { sides: 5 });
      if (i === parts) continue;
      const next = spot(a + (to - from) / parts, out - 0.4), ny = terraceGround(next.x, next.z);
      for (const lift of [0.35, 0.68]) batch.beam(new THREE.Vector3(here.x, y + lift, here.z), new THREE.Vector3(next.x, ny + lift, next.z), 0.028, COLORS.bamboo, 4);
    }
  }
}

/** Hai đầu đập đá còn đứng. Đoạn giữa bị vỡ do phần nhiệm vụ lo. */
function addDamEnds(batch: Batch) {
  const { top, y } = steps[5], base = tierY(5) + lip;
  for (const side of [-1, 1]) for (let i = 0; i < 5; i += 1) {
    const angle = side * (6.2 + i * 6.4), a = rad(angle), out = edgeAt(6, a) + 0.25, { x, z } = spot(angle, out), tall = i === 0 ? 3.1 : 3.4 + (i % 2) * 0.12;
    batch.at(x, base, z, outward(angle), () => {
      batch.box(2.36, tall, 0.9, 0, tall / 2 - 0.3, 0, COLORS.rock[(i + (side > 0 ? 1 : 0)) % 3], { solid: THIN });
      if (i % 2 === 0) batch.box(0.5, tall + 0.35, 1.25, side * -1, (tall + 0.35) / 2 - 0.3, 0.1, COLORS.rock[3], { solid: THIN });
    });
  }
  return { top, y };
}

/** Vòng đá thấp quanh đầm để trâu và người không rơi xuống ruộng. */
function addArenaRim(batch: Batch) {
  const count = 34, radius = ARENA.radius + 3.6, y = tierY(6) + lip;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * 360 - 180;
    if (Math.abs(angle) < 11) continue;
    const { x, z } = { x: SUMMIT.x + Math.sin(rad(angle)) * radius, z: SUMMIT.z - Math.cos(rad(angle)) * radius }, tall = 0.95 + 0.35 * Math.sin(i * 2.3);
    batch.at(x, y, z, outward(angle), () => {
      batch.put(new THREE.DodecahedronGeometry(1, 0).scale(1.65, tall, 0.85).rotateY(i * 0.7 % 0.5).translate(0, 0.25, 0), COLORS.rock[i % 4], THIN);
    });
  }
}

/** Khối va chạm của hai cửa nước quanh đầm. Phần nhìn thấy nằm trong BullView vì bánh xe quay được. */
function addSluices(batch: Batch) {
  for (const angle of SLUICE.angles) { const { x, z } = spot(angle, SLUICE.out); batch.at(x, tierY(6) + lip, z, outward(angle) + Math.PI, () => batch.ghostBox(2, 2.5, 0.7, 0, 1.2, -0.2, THIN)); }
}

export function addTerraceBuildings(batch: Batch) {
  const hooks: Hook[] = [];
  steps.forEach(({ angle, x, z, y }, i) => batch.at(x, y - rise, z, outward(angle), () => addStoneSteps(batch, 40 + i)));
  for (const { angle, out, roof, cloth, side } of TERRACE_HOUSES) {
    const { x, z } = spot(angle, out);
    batch.at(x, terraceGround(x, z), z, outward(angle) - side * (Math.PI / 2), () => { hooks.push(...addStiltHouse(batch, roof, COLORS.cloth[cloth])); });
  }
  for (const { angle, out } of WATCHTOWERS) { const { x, z } = spot(angle, out); batch.at(x, terraceGround(x, z), z, outward(angle) + Math.PI / 2, () => addWatchtower(batch)); }
  addHamlet(batch);
  addDamEnds(batch);
  addArenaRim(batch);
  addSluices(batch);
  // Giá đỡ guồng: hai chạc gỗ hai bên trục
  for (const { angle, out } of WHEELS) {
    const { x, z } = spot(angle, out), y = terraceGround(x, z);
    batch.at(x, y, z, outward(angle), () => {
      for (const side of [-1, 1]) {
        const at = side * (WHEEL.wide / 2 + 0.28);
        for (const lean of [-1, 1]) batch.beam(new THREE.Vector3(lean * 1.15, -0.4, at), new THREE.Vector3(0, WHEEL.radius + 0.12, at), 0.075, COLORS.woodDark);
        batch.ghostBox(1.5, WHEEL.radius * 2, 0.24, 0, WHEEL.radius, at, THIN);
      }
      // Máng tre dẫn nước từ đỉnh guồng
      batch.beam(new THREE.Vector3(0.7, WHEEL.radius * 2 - 0.35, 0.62), new THREE.Vector3(3.1, WHEEL.radius * 2 - 0.75, 0.62), 0.09, COLORS.bamboo);
      batch.beam(new THREE.Vector3(2.5, -0.3, 0.62), new THREE.Vector3(2.5, WHEEL.radius * 2 - 0.72, 0.62), 0.05, COLORS.woodDark);
    });
  }
  return hooks;
}

/** Guồng nước tre: vành kép, nan hoa, ống múc nước. Trục nằm dọc theo z. */
function wheelGeometry() {
  const { radius, wide, spokes } = WHEEL, parts: THREE.BufferGeometry[] = [], up = new THREE.Vector3(0, 1, 0);
  const beam = (from: THREE.Vector3, to: THREE.Vector3, thick: number, color: string) => {
    const along = to.clone().sub(from);
    parts.push(paint(new THREE.CylinderGeometry(thick, thick, along.length(), 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, along.clone().normalize())).translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), color));
  };
  const at = (i: number, r: number, z: number) => new THREE.Vector3(Math.cos((i / spokes) * Math.PI * 2) * r, Math.sin((i / spokes) * Math.PI * 2) * r, z);
  for (const side of [-1, 1]) {
    const z = (side * wide) / 2;
    parts.push(paint(new THREE.TorusGeometry(radius, 0.06, 4, spokes * 2).translate(0, 0, z), COLORS.bamboo), paint(new THREE.TorusGeometry(radius * 0.62, 0.04, 4, spokes * 2).translate(0, 0, z), COLORS.woodLight));
    for (let i = 0; i < spokes; i += 1) beam(at(i, 0.12, z * 0.55), at(i + 0.35 * side, radius, z), 0.035, i % 2 ? COLORS.bamboo : COLORS.woodLight);
  }
  for (let i = 0; i < spokes; i += 1) {
    const angle = (i / spokes) * Math.PI * 2;
    // Phên hứng nước và ống tre đổ nghiêng
    parts.push(paint(new THREE.BoxGeometry(0.42, 0.045, wide * 0.94).rotateZ(angle).translate(Math.cos(angle) * radius, Math.sin(angle) * radius, 0), COLORS.bambooWall));
    parts.push(paint(new THREE.CylinderGeometry(0.085, 0.085, wide * 1.05, 6).rotateX(Math.PI / 2 + 0.22).translate(Math.cos(angle + 0.16) * (radius - 0.04), Math.sin(angle + 0.16) * (radius - 0.04), 0), COLORS.bamboo));
  }
  parts.push(paint(new THREE.CylinderGeometry(0.13, 0.13, wide + 0.9, 8).rotateX(Math.PI / 2), COLORS.woodDark));
  return mergeGeometries(parts);
}

/** Mọi guồng nước: một lệnh vẽ, thêm một cho viền. turning(i) là tốc độ của guồng thứ i, 0 là đứng yên. */
export function createWheels() {
  const shape = wheelGeometry(), mesh = new THREE.InstancedMesh(shape, buildingMaterial, WHEELS.length), line = new THREE.InstancedMesh(addHull(shape.clone()), buildingOutline, WHEELS.length);
  const frames = WHEELS.map(({ angle, out }) => { const { x, z } = spot(angle, out); return new THREE.Matrix4().makeRotationY(outward(angle)).setPosition(x, terraceGround(x, z) + WHEEL.radius + 0.12, z); });
  const spins = WHEELS.map((_, i) => i * 0.4), speeds = WHEELS.map(() => 0), one = new THREE.Matrix4(), turn = new THREE.Matrix4();
  const lay = () => frames.forEach((frame, i) => { one.multiplyMatrices(frame, turn.makeRotationZ(spins[i])); mesh.setMatrixAt(i, one); line.setMatrixAt(i, one); });
  lay();
  for (const copy of [mesh, line]) { copy.computeBoundingSphere(); copy.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = "guồng nước";
  return {
    meshes: [mesh, line],
    update(dt: number, turning: (i: number) => number) {
      // Guồng nặng nên lấy đà và đứng lại từ từ.
      for (let i = 0; i < spins.length; i += 1) { speeds[i] += (turning(i) * WHEEL.spin - speeds[i]) * Math.min(1, dt * 0.9); spins[i] -= speeds[i] * dt; }
      lay();
      mesh.instanceMatrix.needsUpdate = line.instanceMatrix.needsUpdate = true;
    },
  };
}
