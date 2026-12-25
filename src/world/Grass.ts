import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "../core/random";
import { FLOWERS, GRASS, PEBBLES } from "../data/look";
import { COLORS, VEGETATION } from "../data/world";
import { paint } from "./Batch";
import type { Slices } from "../core/slices";
import { drawNear, placeAll, type Place } from "./Place";
import { evenLeaves, patch, sway, toon, viewInfo } from "./toon";

const { smoothstep, lerp } = THREE.MathUtils;
type Random = () => number;
interface Spot { x: number; z: number }

export interface GrassField {
  count: number;
  pick: (random: Random) => Spot;
  open: (x: number, z: number) => boolean;
  height: (x: number, z: number) => number;
  /** Màu mặt đất tại chỗ đó, sRGB 0-255. */
  color: (x: number, z: number) => number[];
}

/** Tầm nhìn và cỡ ô của một loại khóm. key đi vào tên chương trình shader nên mỗi loại một tên. */
export interface GrassLook { key: string; cell: number; thinFrom: number; thinTo: number; thinShare: number; fadeFrom: number; end: number; tuft: () => THREE.BufferGeometry; /** Rải hoa giữa các khóm. */ flowers: boolean }

/** Tỷ lệ khóm được vẽ ở cách camera away mét, chưa nhân mật độ trong Cài đặt. Tầm nhìn xa hơn thì chia away nhỏ lại. Bản GLSL trong grassMaterial phải giống hệt. */
const density = (away: number, look: GrassLook) => lerp(1, look.thinShare, smoothstep(away, look.thinFrom, look.thinTo)) * (1 - smoothstep(away, look.fadeFrom, look.end));
/** Khóm thấp dần trong khoảng này trước khi biến mất, nên không thấy cỏ bật lên. */
const GROW = 0.1;

function tuftGeometry() {
  const points: number[] = [], normals: number[] = [], colors: number[] = [], random = seeded(12);
  for (let blade = 0; blade < GRASS.blades; blade += 1) {
    const angle = blade * 2.4, out = GRASS.spread * Math.sqrt((blade + 0.4) / GRASS.blades), x = Math.cos(angle) * out, z = Math.sin(angle) * out;
    const tall = GRASS.height * (0.65 + random() * 0.55), face = random() * Math.PI, wx = Math.cos(face) * 0.032, wz = Math.sin(face) * 0.032;
    points.push(x - wx, 0, z - wz, x + wx, 0, z + wz, x * 1.35 + (random() - 0.5) * 0.12, tall, z * 1.35 + (random() - 0.5) * 0.12);
    // Pháp tuyến hướng lên để bắt sáng y như mặt đất.
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    // Gốc giữ nguyên màu đất, ngọn sáng hơn.
    colors.push(1, 1, 1, 1, 1, 1, ...(blade % 3 ? [1.32, 1.22, 1.05] : [1.6, 1.36, 1.2]));
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  tuft.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  tuft.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return tuft;
}

function grassMaterial(look: GrassLook) {
  const f = (value: number) => value.toFixed(3);
  // Thứ tự quan trọng: lay theo gió trước, rồi mới thu nhỏ.
  return patch(evenLeaves(sway(toon({ vertexColors: true, side: THREE.DoubleSide }), 0.2)), look.key, shader => {
    shader.uniforms.grassAmount = viewInfo.grass;
    shader.uniforms.viewReach = viewInfo.view;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float rank;\nuniform float grassAmount;\nuniform float viewReach;")
      .replace("#include <project_vertex>", /* glsl */ `
        {
          vec3 root = instanceMatrix[3].xyz;
          float away = distance(cameraPosition.xz, root.xz) / viewReach;
          float share = grassAmount * mix(1.0, ${f(look.thinShare)}, smoothstep(${f(look.thinFrom)}, ${f(look.thinTo)}, away)) * (1.0 - smoothstep(${f(look.fadeFrom)}, ${f(look.end)}, away));
          float grow = clamp((share + ${f(GROW)} - rank) / ${f(GROW)}, 0.0, 1.0) * smoothstep(0.35, 1.3, distance(cameraPosition, root));
          // Xa thì thưa hơn nhưng khóm bè ra, nên bãi cỏ vẫn trông dày.
          transformed *= vec3(grow * mix(1.0, 1.7, smoothstep(${f(look.thinFrom)}, ${f(look.thinTo)}, away)), grow, grow * mix(1.0, 1.7, smoothstep(${f(look.thinFrom)}, ${f(look.thinTo)}, away)));
        }
        #include <project_vertex>`);
  });
}

export const LAWN: GrassLook = { key: "grass", ...GRASS, tuft: tuftGeometry, flowers: true };

export interface Grass { group: THREE.Group; flowers: THREE.InstancedMesh | null; update(eye: THREE.Vector3): void }

/** Rải theo từng ô bản đồ. Mỗi ô một InstancedMesh; ô sau lưng hoặc ở xa gần như không tốn gì. */
export function* createGrass(fields: GrassField[], look: GrassLook = LAWN): Slices<Grass> {
  const random = seeded(41), cells = new Map<string, { place: Place; color: THREE.Color }[]>(), spots: Place[] = [];
  for (const field of fields) {
    for (let made = 0, tries = 0; made < field.count && tries < field.count * 5; tries += 1) {
      if (tries % 400 === 399) yield;
      const { x, z } = field.pick(random);
      if (!field.open(x, z)) continue;
      made += 1;
      const [r, g, b] = field.color(x, z);
      const place: Place = { x, y: field.height(x, z) - 0.015, z, turn: random() * Math.PI * 2, scale: 0.75 + random() * 0.55 };
      const key = `${Math.floor(x / look.cell)},${Math.floor(z / look.cell)}`, item = { place, color: new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace) };
      const list = cells.get(key);
      if (list) list.push(item); else cells.set(key, [item]);
      spots.push(place);
    }
  }
  const group = new THREE.Group(), tuft = look.tuft(), material = grassMaterial(look);
  group.name = "cỏ";
  const patches: { mesh: THREE.InstancedMesh; full: number; center: THREE.Vector3; radius: number }[] = [];
  let laid = 0;
  for (const items of cells.values()) {
    if ((laid += items.length) > 500) { laid = 0; yield; }
    const geometry = new THREE.BufferGeometry(), rank = new Float32Array(items.length).map((_, i) => i / items.length);
    // Xáo trộn để bớt khóm thì thưa đều cả ô.
    for (let i = items.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    for (const name of ["position", "normal", "color"]) geometry.setAttribute(name, tuft.getAttribute(name));
    geometry.setAttribute("rank", new THREE.InstancedBufferAttribute(rank, 1));
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    placeAll(mesh, items.map(item => item.place));
    items.forEach((item, i) => mesh.setColorAt(i, item.color));
    mesh.receiveShadow = true;
    group.add(mesh);
    patches.push({ mesh, full: items.length, center: mesh.boundingSphere!.center, radius: mesh.boundingSphere!.radius });
  }
  yield;

  const flowers = look.flowers ? flowerMesh(spots, random) : null, nearFlowers = flowers && drawNear(flowers, FLOWERS.reach);
  return {
    group, flowers,
    /** Chọn số khóm cần vẽ cho từng ô theo khoảng cách gần nhất từ ô tới camera. */
    update(eye: THREE.Vector3) {
      for (const { mesh, full, center, radius } of patches) {
        const away = Math.max(0, Math.hypot(center.x - eye.x, center.z - eye.z) - radius) / viewInfo.view.value, amount = viewInfo.grass.value;
        mesh.count = away >= look.end || amount === 0 ? 0 : Math.ceil(full * Math.min(1, amount * density(away, look) + GROW));
        mesh.visible = mesh.count > 0;
      }
      nearFlowers?.(eye, viewInfo.view.value);
    },
  };
}

function flowerMesh(spots: Place[], random: Random) {
  const petals = Array.from({ length: 5 }, (_, i) => paint(new THREE.PlaneGeometry(0.058, 0.058).rotateZ(Math.PI / 4).scale(1.2, 0.8, 1).rotateX(-Math.PI / 2).rotateZ(0.35).translate(0.046, 0.012, 0).rotateY((i / 5) * Math.PI * 2).translate(0, 0.27, 0), "#ffffff"));
  const head = mergeGeometries([
    paint(new THREE.CylinderGeometry(0.008, 0.01, 0.27, 3, 1, true).translate(0, 0.135, 0), "#6aa344"),
    ...petals, paint(new THREE.OctahedronGeometry(0.026, 0).translate(0, 0.283, 0), "#ffcf4a"),
  ]);
  const step = Math.max(1, Math.floor(spots.length / VEGETATION.flowers)), chosen = spots.filter((_, i) => i % step === 0).slice(0, VEGETATION.flowers);
  const mesh = new THREE.InstancedMesh(head, evenLeaves(sway(toon({ vertexColors: true, side: THREE.DoubleSide }), 0.2)), chosen.length), color = new THREE.Color();
  placeAll(mesh, chosen.map(spot => ({ ...spot, scale: 0.8 + random() * 0.6 })));
  chosen.forEach((_, i) => mesh.setColorAt(i, color.set(COLORS.flowers[i % COLORS.flowers.length])));
  mesh.name = "hoa";
  return mesh;
}

/** Sỏi nằm dọc mép đường, vài viên lạc ra giữa đường. */
export function pebbleMesh(pick: (random: Random) => Spot, open: (x: number, z: number) => boolean, height: (x: number, z: number) => number) {
  const random = seeded(63), places: Place[] = [];
  for (let tries = 0; places.length < PEBBLES.count && tries < PEBBLES.count * 8; tries += 1) {
    const { x, z } = pick(random);
    if (!open(x, z)) continue;
    const size = lerp(PEBBLES.small, PEBBLES.large, random() ** 2.6);
    places.push({ x, y: height(x, z) + size * 0.18, z, turn: random() * Math.PI * 2, scale: size });
  }
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0).scale(1.2, 0.62, 0.9), toon({ color: "#ffffff" }), places.length), color = new THREE.Color();
  placeAll(mesh, places);
  places.forEach((_, i) => mesh.setColorAt(i, color.set(COLORS.pebbles[i % COLORS.pebbles.length])));
  mesh.receiveShadow = true;
  mesh.name = "sỏi";
  const near = drawNear(mesh, PEBBLES.reach);
  return { mesh, update: (eye: THREE.Vector3) => near(eye, viewInfo.view.value) };
}
