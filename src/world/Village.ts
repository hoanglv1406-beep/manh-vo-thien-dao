import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PLAYER } from "../data/player";
import {
  CLIFF, COLORS, FALL, HOUSE, HOUSES, KITE_ISLAND, KITE_TOWER, LANTERN_STATION, PATHS, PATH_WIDTH, PLAZA, SPAWN, VILLAGE_ISLAND, WINDS, type IslandSpec,
} from "../data/world";
import { HIDDEN_ISLE, MIST_ISLE } from "../data/adventure";
import { GRASS } from "../data/look";
import { TEMPLE, TEMPLE_ISLE } from "../data/quest";
import { addAdventureProps } from "../adventure/props";
import { Batch, paint } from "./Batch";
import { addBridge, bridgeEnds } from "./Bridge";
import { cliffGeometry, insideCliff, onCliffTop } from "./Cliff";
import { finish } from "../core/slices";
import { CollisionLayer, CollisionWorld } from "./Collision";
import { Fader } from "./Fade";
import { createGrass, pebbleMesh, type GrassField } from "./Grass";
import { edgeWobble, grassBytes, groundMaterial } from "./Ground";
import { groundHeight, insideRim, islandGeometry } from "./Island";
import { createFlyingKites, kiteGeometry } from "./Kites";
import { addLanternPoles, lanternMeshes, type Hook } from "./Lanterns";
import { castNear } from "./Shadows";
import { hideFar } from "./Place";
import { addSigns } from "./Signs";
import { addRail, addStairs, addStiltHouse, STAIR_FOOT } from "./StiltHouse";
import { addTemple, addTempleGate } from "./Temple";
import { paintedMaterial } from "./toon";
import { treeMeshes } from "./Trees";
import { bambooMeshes, planTrees } from "./Vegetation";
import { windColumnGroup } from "./WindColumn";

const village = (x: number, z: number) => groundHeight(VILLAGE_ISLAND, x, z);
const kiteIsle = (x: number, z: number) => groundHeight(KITE_ISLAND, x, z);
/** Mọi đảo đứng được, trừ đảo làng. */
const ISLES = [KITE_ISLAND, HIDDEN_ISLE, MIST_ISLE, TEMPLE_ISLE];
/** Độ cao mặt đất của đảo gần nhất. */
export const ground = (x: number, z: number) => {
  const isle = ISLES.find(spec => insideRim(spec, x, z) > -3);
  return isle ? groundHeight(isle, x, z) : village(x, z);
};

const houses = HOUSES.map(plan => {
  const turn = Math.atan2(PLAZA.x - plan.x, PLAZA.z - plan.z), sin = Math.sin(turn), cos = Math.cos(turn);
  const foot: [number, number] = [plan.x + STAIR_FOOT.x * cos + STAIR_FOOT.z * sin, plan.z - STAIR_FOOT.x * sin + STAIR_FOOT.z * cos];
  return { ...plan, turn, sin, cos, foot };
});

/** Khoảng cách tới mép đường đất, âm là đang ở trên đường. */
const paths: [number, number][][] = [
  ...PATHS,
  ...houses.map(house => [house.foot, [house.foot[0] * 0.35 + PLAZA.x * 0.65, house.foot[1] * 0.35 + PLAZA.z * 0.65]] as [number, number][]),
  [[KITE_ISLAND.x - 13, 2], [KITE_ISLAND.x - 4, 2], [KITE_TOWER.x, KITE_TOWER.z + 6]],
];
const roadParts = paths.flatMap(path => path.slice(1).map(([bx, bz], i) => {
  const [ax, az] = path[i], dx = bx - ax, dz = bz - az;
  return { ax, az, dx, dz, long: Math.hypot(dx, dz) };
}));
const roadLength = roadParts.reduce((sum, part) => sum + part.long, 0);

function dirtDistance(x: number, z: number) {
  // Chạy cho từng điểm ảnh của tranh nền, nên so bình phương rồi mới khai căn một lần: Math.hypot chậm hơn nhiều.
  let least = Infinity;
  for (const { ax, az, dx, dz, long } of roadParts) {
    const px = x - ax, pz = z - az, along = (px * dx + pz * dz) / (long * long), t = along < 0 ? 0 : along > 1 ? 1 : along;
    const ox = px - dx * t, oz = pz - dz * t, away = ox * ox + oz * oz;
    if (away < least) least = away;
  }
  return Math.min(Math.hypot(x - PLAZA.x, z - PLAZA.z) - PLAZA.radius, Math.sqrt(least) - PATH_WIDTH);
}

/** Khoảng cách tới mép đường nhìn thấy, đã tính chỗ lồi lõm. */
const roadEdge = (x: number, z: number) => dirtDistance(x, z) + edgeWobble(x, z);

/** Một điểm ngẫu nhiên quanh mép đường, lệch vào trong hay ra ngoài tối đa reach mét. */
function nearRoad(random: () => number, reach: number) {
  const off = (random() * 2 - 1) * reach;
  if (random() < 0.16) {
    const angle = random() * Math.PI * 2, far = PLAZA.radius + off;
    return { x: PLAZA.x + Math.cos(angle) * far, z: PLAZA.z + Math.sin(angle) * far };
  }
  // Chọn đoạn theo chiều dài, nên đường dài không bị thưa.
  let left = random() * roadLength;
  for (const { ax, az, dx, dz, long } of roadParts) {
    left -= long;
    if (left > 0) continue;
    const t = random(), side = (random() < 0.5 ? -1 : 1) * (PATH_WIDTH + off);
    return { x: ax + dx * t - (dz / long) * side, z: az + dz * t + (dx / long) * side };
  }
  return { x: PLAZA.x, z: PLAZA.z };
}

function nearHouse(x: number, z: number, margin: number) {
  return houses.some(house => {
    const dx = x - house.x, dz = z - house.z;
    const lx = dx * house.cos - dz * house.sin, lz = dx * house.sin + dz * house.cos;
    return Math.abs(lx) < HOUSE.width / 2 + margin && lz > -HOUSE.depth / 2 - margin && lz < HOUSE.depth / 2 + HOUSE.veranda + margin * 0.6;
  });
}

function open(x: number, z: number, margin: number) {
  if (dirtDistance(x, z) < margin * 0.6 || nearHouse(x, z, margin) || insideCliff(x, z, margin)) return false;
  if (Math.abs(x - KITE_TOWER.x) < KITE_TOWER.size / 2 + margin && Math.abs(z - KITE_TOWER.z - 1.5) < KITE_TOWER.size / 2 + 2 + margin) return false;
  if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < margin * 1.5) return false;
  return WINDS.every(wind => Math.hypot(x - wind.x, z - wind.z) > wind.radius * 0.6 + margin);
}

export type Village = ReturnType<typeof buildVillage>;

// Id đi vào bản lưu nên không đổi. Trạm đầu là chỗ về khi chưa ghé trạm nào.
const stations = ([["lang", LANTERN_STATION], ["den", TEMPLE.station]] as const).map(([id, { x, z, facing }]) => ({ id, point: new THREE.Vector3(x, ground(x, z) + 0.05, z), facing }));

/** Phần của làng mà luật chơi cần, có ngay cả khi vùng chưa tải. */
export const VILLAGE = {
  updrafts: WINDS, killY: FALL.killY, facing: SPAWN.facing, spawn: new THREE.Vector3(SPAWN.x, village(SPAWN.x, SPAWN.z) + 0.05, SPAWN.z),
  station: stations[0], stations,
};

/** Cả làng dựng liền một mạch cùng một thế giới riêng: cho test, vì trong game thì RegionManager lo việc này. */
export function buildVillage() {
  const world = new CollisionWorld(PLAYER.move.walkableNormalY), content = finish(raiseVillage());
  world.attach(content.solids);
  return { ...VILLAGE, ...content, world };
}

/**
 * Toàn bộ làng: hình ảnh và khối va chạm. Không cần trình duyệt, nên test chạy trên đúng bản đồ thật.
 * Cây CC0 được nạp riêng theo trees, nhưng thân cây đã có va chạm từ đây.
 * Mỗi yield là một chỗ nghỉ: khi tải nền thì phần còn lại để khung hình sau.
 */
export function* raiseVillage() {
  const world = new CollisionLayer();
  const group = new THREE.Group();
  group.name = "làng diều";
  const fader = new Fader();

  // Đảo
  for (const [spec, pixels] of [[VILLAGE_ISLAND, 640], [KITE_ISLAND, 256]] as const) {
    const { top, under } = islandGeometry(spec);
    const surface = new THREE.Mesh(top, yield* groundMaterial(spec, dirtDistance, pixels));
    const rock = new THREE.Mesh(under, paintedMaterial);
    surface.name = "mặt đảo";
    rock.name = "đá dưới đảo";
    surface.receiveShadow = true;
    // Vẽ sau nhà, cây, cỏ: chỗ đất bị che khỏi phải tính màu.
    surface.renderOrder = 1;
    group.add(surface, rock);
    world.add(top);
    yield;
    world.add(under);
    yield;
  }

  // Đảo nhỏ và đảo đền: tô màu theo đỉnh, tất cả là một mesh
  const isles = [HIDDEN_ISLE, MIST_ISLE, TEMPLE_ISLE].flatMap(spec => {
    const { top, under } = islandGeometry(spec);
    world.add(top);
    world.add(under);
    return [paintGrass(top, spec), under];
  });
  const small = new THREE.Mesh(mergeGeometries(isles), paintedMaterial);
  small.name = "đảo nhỏ";
  small.receiveShadow = true;
  group.add(small);
  yield;

  // Vách đá
  const cliffShape = cliffGeometry();
  const cliff = new THREE.Mesh(cliffShape, paintedMaterial);
  cliff.name = "vách đá";
  cliff.castShadow = cliff.receiveShadow = true;
  group.add(cliff);
  world.add(cliffShape, { climbable: true });
  yield;

  // Nhà, cầu, tháp, đồ đạc
  const batch = new Batch(world), temple = new Batch(world), hooks: Hook[] = [];
  for (const house of houses) {
    batch.at(house.x, village(house.x, house.z), house.z, house.turn, () => { hooks.push(...addStiltHouse(batch, house.roof, COLORS.cloth[house.cloth])); });
    yield;
  }
  for (const add of [() => addBridge(batch), () => addKiteTower(batch), () => addProps(batch), () => addSigns(batch, ground), () => addAdventureProps(batch, ground), () => addTempleGate(batch)]) {
    add();
    yield;
  }
  addTemple(temple);
  yield;
  const lanterns = lanternMeshes(addLanternPoles(batch, ground, hooks), fader);
  yield;
  group.add(yield* batch.group("nhà, cầu, đồ gỗ"), yield* temple.group("đền", false), ...lanterns);

  // Cây cỏ
  const trees = yield* planTrees(open, world);
  yield* world.build();
  const disc = (cx: number, cz: number, radius: number) => (random: () => number) => {
    const angle = random() * Math.PI * 2, far = Math.sqrt(random()) * radius;
    return { x: cx + Math.cos(angle) * far, z: cz + Math.sin(angle) * far };
  };
  const from = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  const onVillage = (x: number, z: number) => insideRim(VILLAGE_ISLAND, x, z) > 0.4 && !nearHouse(x, z, -0.2) && !insideCliff(x, z, 0.15);
  const onKiteIsle = (x: number, z: number) => insideRim(KITE_ISLAND, x, z) > 0.4;
  const onLand = (x: number, z: number) => onVillage(x, z) || onKiteIsle(x, z);
  const landColor = (x: number, z: number) => grassBytes(onKiteIsle(x, z) ? KITE_ISLAND : VILLAGE_ISLAND, x, z), cliffColor = [1, 3, 5].map(i => parseInt(COLORS.grass[0].slice(i, i + 2), 16));
  const fields: GrassField[] = [
    { count: GRASS.village, pick: disc(VILLAGE_ISLAND.x, VILLAGE_ISLAND.z, 40), height: village, color: landColor, open: (x, z) => onVillage(x, z) && roadEdge(x, z) > 0.04 },
    { count: GRASS.kite, pick: disc(KITE_ISLAND.x, KITE_ISLAND.z, 15), height: kiteIsle, color: landColor, open: (x, z) => onKiteIsle(x, z) && roadEdge(x, z) > 0.04 },
    ...[HIDDEN_ISLE, MIST_ISLE].map((isle): GrassField => ({
      count: Math.round(GRASS.perMeter * isle.radius ** 2), pick: disc(isle.x, isle.z, isle.radius), height: ground,
      color: (x, z) => grassBytes(isle, x, z), open: (x, z) => insideRim(isle, x, z) > 0.4,
    })),
    {
      count: Math.round(GRASS.perMeter * 0.45 * TEMPLE_ISLE.radius ** 2), pick: disc(TEMPLE_ISLE.x, TEMPLE_ISLE.z, TEMPLE_ISLE.radius), height: ground, color: (x, z) => grassBytes(TEMPLE_ISLE, x, z),
      open: (x, z) => insideRim(TEMPLE_ISLE, x, z) > 0.4 && Math.hypot(x - TEMPLE.court.x, z - TEMPLE.court.z) > TEMPLE.court.radius + 0.6,
    },
    {
      count: GRASS.cliff, pick: disc(CLIFF.x, CLIFF.z, CLIFF.radiusX), open: onCliffTop, color: () => cliffColor,
      height: (x, z) => 20 - (world.hit("solid", from.set(x, 20, z), down)?.distance ?? 0),
    },
    // Cỏ lấn qua mép đường
    { count: GRASS.edge, pick: random => nearRoad(random, 0.5), height: ground, color: landColor, open: (x, z) => onLand(x, z) && roadEdge(x, z) > -0.13 && roadEdge(x, z) < 0.3 },
  ];
  const grass = yield* createGrass(fields);
  const pebbles = pebbleMesh(random => nearRoad(random, 0.75), (x, z) => onLand(x, z) && roadEdge(x, z) < 0.12, ground);
  group.add(grass.group, grass.flowers!, pebbles.mesh);
  yield;
  const bamboo = bambooMeshes(trees.bamboo);
  yield;
  const woods = [...bamboo, ...yield* treeMeshes(trees.oaks, fader)], shades = woods.filter(mesh => mesh.castShadow).map(castNear);
  group.add(...woods, ...shades.map(shade => shade.twin), windColumnGroup(WINDS));

  const kites = createFlyingKites((x, z, kind) => (kind === "tower" ? kiteIsle(x, z) + KITE_TOWER.floor + KITE_TOWER.pole : ground(x, z)) + (kind === "tower" ? 0 : 0.4));
  group.add(kites.group);

  yield;
  const nearOnly = hideFar(group);
  return {
    group, solids: world, trees, fader,
    /** eye là camera, lam là ngực Lam, shade là tâm vùng bóng. */
    update(time: number, dt: number, eye: THREE.Vector3, lam: THREE.Vector3, shade = lam) {
      for (const each of shades) each.update(shade);
      nearOnly(eye);
      kites.update(time);
      grass.update(eye);
      pebbles.update(eye);
      fader.update(dt, eye, lam);
    },
  };
}

/** Màu cỏ theo từng đỉnh, cùng công thức với tranh nền của đảo lớn. */
function paintGrass(top: THREE.BufferGeometry, spec: IslandSpec) {
  const flat = paint(top, "#ffffff"), points = flat.getAttribute("position"), colors = flat.getAttribute("color"), tint = new THREE.Color(), bytes: number[] = [];
  for (let i = 0; i < points.count; i += 1) {
    grassBytes(spec, points.getX(i), points.getZ(i), bytes);
    tint.setRGB(bytes[0] / 255, bytes[1] / 255, bytes[2] / 255, THREE.SRGBColorSpace);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  return flat;
}

function addKiteTower(batch: Batch) {
  const { x, z, size, floor, pole } = KITE_TOWER, half = size / 2;
  batch.at(x, kiteIsle(x, z), z, 0, () => {
    for (const px of [-half + 0.2, half - 0.2]) for (const pz of [-half + 0.2, half - 0.2]) {
      batch.post(0.17, floor + 0.8, px, -0.8, pz, COLORS.woodDark, { solid: { camera: false } });
    }
    batch.box(size, 0.26, size, 0, floor - 0.13, 0, COLORS.wood, { solid: {} });
    for (let i = 0; i < 9; i += 1) batch.box(size / 9 - 0.05, 0.03, size, -half + (size * (i + 0.5)) / 9, floor + 0.005, 0, COLORS.plank[i % 3]);
    const edge = half - 0.07, gate = 0.8;
    addRail(batch, -edge, -edge, edge, -edge, floor);
    addRail(batch, -edge, -edge, -edge, edge, floor);
    addRail(batch, edge, -edge, edge, edge, floor);
    addRail(batch, -edge, edge, -gate, edge, floor);
    addRail(batch, gate, edge, edge, edge, floor);
    addStairs(batch, 0, half + 0.05, floor, 3.9, 1.5, 11);
    batch.post(0.14, pole, 0, floor, -0.9, COLORS.bamboo, { top: 0.08, solid: { camera: false } });
    for (let i = 1; i < 6; i += 1) batch.box(0.7, 0.42, 0.03, 0.42, floor + 2.6 + i * 1.05, -0.9, COLORS.cloth[i % 5]);
  });
}

/** Đồ làng nghề: giàn phơi diều, bàn vót tre, cờ gió trên đỉnh vách, đá ven đường. */
function addProps(batch: Batch) {
  const rack = (x: number, z: number, turn: number, first: number) => batch.at(x, village(x, z), z, turn, () => {
    for (const side of [-1.7, 1.7]) batch.post(0.07, 2.7, side, -0.4, 0, COLORS.wood, { solid: { camera: false } });
    batch.beam(new THREE.Vector3(-1.95, 2.15, 0), new THREE.Vector3(1.95, 2.15, 0), 0.05, COLORS.bamboo);
    for (let i = 0; i < 3; i += 1) {
      const kite = kiteGeometry(i % 2 ? "moon" : "leaf", 0.5, [(first + i) % 5, (first + i + 2) % 5], false);
      batch.putPainted(kite.translate(-1.1 + i * 1.1, 1.58, 0.06));
    }
  });
  rack(-8.8, 5.4, 1.2, 0);
  rack(9.2, 9.6, -2.1, 2);
  rack(-6, 13.6, 2.5, 1);

  batch.at(-5.2, village(-5.2, 0.6), 0.6, 0.6, () => {
    batch.box(1.9, 0.09, 0.85, 0, 0.78, 0, COLORS.woodLight, { solid: { camera: false } });
    for (const x of [-0.8, 0.8]) for (const z of [-0.3, 0.3]) batch.box(0.09, 0.8, 0.09, x, 0.38, z, COLORS.woodDark);
    batch.box(0.62, 0.02, 0.5, -0.45, 0.835, 0, COLORS.cloth[0], { ry: 0.3 });
    for (let i = 0; i < 5; i += 1) batch.beam(new THREE.Vector3(0.1, 0.85, -0.25 + i * 0.09), new THREE.Vector3(0.85, 0.85, -0.2 + i * 0.09), 0.017, COLORS.bamboo, 4);
    batch.post(0.22, 0.46, -1.5, 0, 0.2, COLORS.woodLight, { sides: 9, solid: { camera: false } });
  });

  // Đánh dấu bãi lượn trên đỉnh vách
  for (const [x, z, color] of [[-3.4, -20.6, 0], [3.4, -20.6, 1]] as const) {
    batch.post(0.07, 4.2, x, CLIFF.height - 0.5, z, COLORS.bamboo, { solid: { camera: false } });
    batch.box(1.15, 0.62, 0.03, x + 0.62, CLIFF.height + 3.25, z, COLORS.cloth[color]);
    batch.box(0.75, 0.42, 0.03, x + 0.42, CLIFF.height + 2.65, z, COLORS.cloth[3]);
  }

  // Đá: khối nhìn thấy cũng là khối va chạm
  const { west, east } = bridgeEnds();
  for (const [x, z, size, tone] of [
    [-10.5, -13.2, 1, 0], [9.5, -14.6, 1.3, 1], [16.6, -17.4, 0.8, 2], [22.4, -18.6, 0.7, 0], [-30, -8, 1.4, 2], [28, 12, 1.1, 1], [-26, 18, 1.2, 0], [6, 31, 1, 2],
    [west.x - 1, 4.6, 0.7, 0], [west.x - 0.6, -0.8, 0.6, 2], [east.x + 1.2, 4.4, 0.7, 1], [64, 8, 1, 0], [78, 5, 1.2, 2],
  ] as const) {
    const rock = new THREE.DodecahedronGeometry(size, 0).scale(1.15, 0.72, 0.95).rotateY(size * 5 + x).translate(x, ground(x, z) + size * 0.22, z);
    batch.put(rock, COLORS.rock[tone], { camera: size > 0.9 });
  }
}
