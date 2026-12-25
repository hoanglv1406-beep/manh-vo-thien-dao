import * as THREE from "three";
import { finish } from "../../core/slices";
import { seeded } from "../../core/random";
import { PLAYER } from "../../data/player";
import { CRANKS, LAKE, LAKES, PADDIES, TERRACE_BAMBOO, TERRACE_COLORS, TERRACE_GRASS, TERRACE_ISLAND, TERRACE_POLES, TERRACE_SIGNS, TERRACE_STATIONS, TERRACE_STRINGS, TERRACE_TREES, TIERS } from "../../data/terraces";
import { COLORS, VEGETATION } from "../../data/world";
import { Batch } from "../Batch";
import { CollisionLayer, CollisionWorld } from "../Collision";
import { Fader } from "../Fade";
import { createGrass, LAWN, pebbleMesh } from "../Grass";
import { edgeWobble, groundMaterial } from "../Ground";
import { insideRim } from "../Island";
import { addLanternPoles, lanternMeshes } from "../Lanterns";
import { hideFar, type Place } from "../Place";
import { castNear } from "../Shadows";
import { addSigns, type SignSpec } from "../Signs";
import { paintedMaterial, patch } from "../toon";
import { treeMeshes } from "../Trees";
import { bambooMeshes } from "../Vegetation";
import { addTerraceBuildings, createWheels } from "./buildings";
import { createRice } from "./rice";
import { addBridgePosts } from "./ropeBridge";
import { FIELD_CAMPS, FIELD_CHESTS, FIELD_NPCS, SCARECROWS } from "../../data/fieldQuest";
import { edgeAt, groundInfo, outward, rad, roadDistance, roads, spot, steps, terraceGround, tierY } from "./shape";
import { grassy, terraceBytes, terraceGeometry } from "./terrain";
import { waterMesh } from "./water";
import { addWaterProps } from "./waterProps";
import { addQuestProps } from "./questProps";

/** Hai trạm đèn lồng, đứng quay mặt lên núi. */
export const terraceStations = TERRACE_STATIONS.map(({ id, angle, out }) => { const { x, z } = spot(angle, out); return { id, point: new THREE.Vector3(x, terraceGround(x, z) + 0.05, z), facing: outward(angle) + Math.PI }; });
export const terraceSigns: SignSpec[] = TERRACE_SIGNS.map(({ angle, out, boards }) => ({ ...spot(angle, out), turn: outward(angle), boards }));

/** Mực nước ba hồ do luật chơi quyết định; vùng chỉ đọc để vẽ. */
export interface WaterView { level(i: number): number; turning(i: number): number }
export const startingWater: WaterView = { level: i => (LAKES[i].high ? LAKE.high : LAKE.low), turning: i => (i > 2 ? 1 : 0.35) };

const seated = ({ angle, out, size = 1 }: { angle: number; out: number; size?: number }, foot: number, sink: number, turn: number): Place => {
  const { x, z } = spot(angle, out);
  let y = terraceGround(x, z);
  for (let i = 0; i < 8; i += 1) y = Math.min(y, terraceGround(x + Math.cos(i * 0.785) * foot, z + Math.sin(i * 0.785) * foot));
  return { x, y: y - sink, z, turn, scale: size };
};
export const terraceTrees = {
  oaks: TERRACE_TREES.map((plan, i) => seated({ ...plan, size: (plan.size ?? 1) * (0.88 + ((i * 5) % 7) * 0.05) }, VEGETATION.oaks.foot, VEGETATION.oaks.sink, i * 2.1)),
  bamboo: TERRACE_BAMBOO.map((plan, i) => seated({ ...plan, size: 0.9 + ((i * 3) % 5) * 0.07 }, VEGETATION.bamboo.foot, VEGETATION.bamboo.sink, i * 1.7)),
};

/** Bờ dốc là đất nện có vân ngang, cỏ rủ từ mép trên. Tính theo pháp tuyến nên sắc nét mà không cần tranh nền to hơn. */
function banked<T extends THREE.Material>(material: T): T {
  const [light, middle, dark] = TERRACE_COLORS.bank.map(color => new THREE.Color(color)), moss = new THREE.Color(COLORS.grass[2]);
  return patch(material, "bank", shader => {
    Object.assign(shader.uniforms, { bankLight: { value: light }, bankMiddle: { value: middle }, bankDark: { value: dark }, bankMoss: { value: moss } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vBank;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBank = vec2(normal.y, position.y);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vBank;\nuniform vec3 bankLight; uniform vec3 bankMiddle; uniform vec3 bankDark; uniform vec3 bankMoss;")
      .replace("#include <color_fragment>", /* glsl */ `
        #include <color_fragment>
        if (vBank.x < 0.6) {
          float along = vGround.x + vGround.y * 0.6, wave = 0.05 * sin(along * 2.3) + 0.035 * sin(along * 5.9 + 1.0);
          float up = vBank.y + wave, soft = max(fwidth(up), 0.004);
          float band = fract(up * 1.35);
          vec3 soil = mix(bankMiddle, bankLight, smoothstep(0.5 - soft * 1.35, 0.5 + soft * 1.35, band));
          soil = mix(soil, bankDark, smoothstep(0.86 - soft * 1.35, 0.86 + soft * 1.35, band));
          // Cỏ rủ răng cưa ở mép trên từng tầng
          float below = ${TIERS.lip.toFixed(2)} + ceil((vBank.y - ${TIERS.lip.toFixed(2)} - 0.02) / ${TIERS.rise.toFixed(2)}) * ${TIERS.rise.toFixed(2)} - vBank.y;
          float fringe = 0.26 + 0.16 * abs(fract(along * 1.9) * 2.0 - 1.0) + 0.1 * sin(along * 3.1);
          diffuseColor.rgb = mix(bankMoss, soil, smoothstep(fringe - soft, fringe + soft, below));
        }`);
  });
}

/** Lá sen và búp sen trên những thửa để trống. */
function addLotus(batch: Batch) {
  const random = seeded(91);
  for (const { tier, from, to, crop } of PADDIES) {
    if (crop !== "none" || tier === 4 && from > 20) continue;
    for (let i = 0; i < 12; i += 1) {
      const angle = from + (to - from) * (0.08 + random() * 0.84), out = edgeAt(tier + 1, rad(angle)) + 2.4 + random() * (TIERS.edges[tier] - TIERS.edges[tier + 1] - 6), { x, z } = spot(angle, out);
      if (groundInfo(x, z).wet < 1) continue;
      const y = tierY(tier) + TIERS.water, size = 0.26 + random() * 0.24;
      batch.put(new THREE.CircleGeometry(size, 9, random() * 6, 5.9).rotateX(-Math.PI / 2).translate(x, y + 0.03 + random() * 0.03, z), i % 3 ? "#5fae5a" : "#7cc46a", false, false);
      if (i % 4 === 1) {
        batch.beam(new THREE.Vector3(x + size, y - 0.1, z), new THREE.Vector3(x + size + 0.05, y + 0.4, z), 0.014, "#6aa344", 4);
        batch.put(new THREE.SphereGeometry(0.1, 6, 5).scale(1, 1.45, 1).translate(x + size + 0.05, y + 0.5, z), "#f39ab8", false, false);
      }
    }
  }
}

/** Đá ven đường, ven hồ: khối nhìn thấy cũng là khối va chạm. */
function addRocks(batch: Batch) {
  const random = seeded(29);
  for (let made = 0, tries = 0; made < 26 && tries < 900; tries += 1) {
    const angle = -130 + random() * 260, out = 22 + random() * 76, { x, z } = spot(angle, out), size = 0.35 + random() * 0.75;
    if (!clearGround(x, z, size + 0.9)) continue;
    made += 1;
    batch.put(new THREE.DodecahedronGeometry(size, 0).scale(1.15, 0.72, 0.95).rotateY(random() * 6).translate(x, terraceGround(x, z) + size * 0.2, z), COLORS.rock[made % 4], { camera: size > 0.9 });
  }
}

/** Chỗ dành cho rương, người, bù nhìn và địch. */
const kept = [
  ...FIELD_CHESTS.map(({ x, z }) => ({ x, z, room: 1.6 })), ...FIELD_NPCS.map(({ angle, out }) => ({ ...spot(angle, out), room: 1.6 })),
  ...SCARECROWS.map(({ angle, out }) => ({ ...spot(angle, out), room: 0.6 })), ...FIELD_CAMPS.flatMap(({ foes }) => foes.map(({ x, z }) => ({ x, z, room: 1.4 }))),
];

/** Chỗ đất khô, trống: xa đường, bậc đá, chân bờ dốc, cây và mọi đồ dựng. */
export function clearGround(x: number, z: number, margin: number) {
  if (insideRim(TERRACE_ISLAND, x, z) < margin + 0.8 || roadDistance(x, z) < margin) return false;
  const { tier } = groundInfo(x, z);
  for (let i = 0; i < 8; i += 1) { const around = groundInfo(x + Math.cos(i * 0.785) * margin, z + Math.sin(i * 0.785) * margin); if (around.tier !== tier || around.bank || around.wet || around.lake) return false; }
  if (steps.some(step => Math.hypot(step.foot.x - x, step.foot.z - z) < margin + 2.4)) return false;
  if (CRANKS.some(({ angle, out }) => { const crank = spot(angle, out); return Math.hypot(crank.x - x, crank.z - z) < margin + 2; })) return false;
  if (kept.some(at => Math.hypot(at.x - x, at.z - z) < margin + at.room)) return false;
  return [...terraceTrees.oaks, ...terraceTrees.bamboo].every(tree => Math.hypot(tree.x - x, tree.z - z) > margin + 1) && tier < 6;
}

/** Vùng dựng liền một mạch cùng thế giới riêng, cho test. */
export function buildTerraces() {
  const world = new CollisionWorld(PLAYER.move.walkableNormalY), content = finish(raiseTerraces());
  world.attach(content.solids);
  return { ...content, world };
}

/** Toàn bộ ruộng bậc thang: hình ảnh và va chạm. Chạy được trong Node. Mỗi yield là một chỗ nghỉ. */
export function* raiseTerraces(view: WaterView = startingWater) {
  const world = new CollisionLayer(), group = new THREE.Group(), fader = new Fader();
  group.name = "ruộng bậc thang";
  const { top, under, dark } = terraceGeometry();
  yield;
  const surface = new THREE.Mesh(top, banked(yield* groundMaterial(TERRACE_ISLAND, roadDistance, 896, terraceBytes))), rock = new THREE.Mesh(under, paintedMaterial);
  surface.name = "mặt ruộng";
  rock.name = "đá dưới ruộng";
  surface.receiveShadow = surface.castShadow = true;
  surface.onBeforeShadow = () => top.setDrawRange(0, dark);
  surface.onAfterShadow = () => top.setDrawRange(0, Infinity);
  surface.renderOrder = 1;
  group.add(surface, rock);
  world.add(top);
  yield;
  world.add(under);
  yield;

  const batch = new Batch(world), hooks = addTerraceBuildings(batch);
  yield;
  addBridgePosts(batch, "south");
  addSigns(batch, terraceGround, terraceSigns);
  addWaterProps(batch);
  addQuestProps(batch);
  addLotus(batch);
  addRocks(batch);
  yield;
  const lanterns = lanternMeshes(addLanternPoles(batch, terraceGround, hooks, TERRACE_POLES.map(({ angle, out }) => spot(angle, out)), TERRACE_STRINGS), fader);
  yield;
  group.add(yield* batch.group("nhà, chòi, bậc đá"), ...lanterns);
  for (const { x, y, z, scale } of terraceTrees.oaks) world.add(new THREE.CylinderGeometry(0.42 * scale, 0.42 * scale, 4, 8).translate(x, y + 1.9, z), { camera: false });
  for (const { x, y, z } of terraceTrees.bamboo) world.add(new THREE.CylinderGeometry(0.55, 0.55, 4, 8).translate(x, y + 1.9, z), { camera: false });
  yield* world.build();

  const edge = (x: number, z: number) => roadDistance(x, z) + edgeWobble(x, z);
  const grass = yield* createGrass([{
    count: TERRACE_GRASS.count, height: terraceGround, color: (x, z) => terraceBytes(x, z), open: (x, z) => grassy(x, z) && edge(x, z) > 0.04,
    pick: random => { const angle = random() * Math.PI * 2, far = Math.sqrt(random()) * 66; return { x: TERRACE_ISLAND.x + Math.cos(angle) * far, z: TERRACE_ISLAND.z + Math.sin(angle) * far }; },
  }], { ...LAWN, cell: TERRACE_GRASS.cell });
  const rice = yield* createRice();
  const pebbles = pebbleMesh(random => {
    const line = roads[Math.floor(random() * roads.length)], i = Math.floor(random() * (line.length - 1)), t = random();
    return { x: line[i].x + (line[i + 1].x - line[i].x) * t + (random() - 0.5) * 2.6, z: line[i].z + (line[i + 1].z - line[i].z) * t + (random() - 0.5) * 2.6 };
  }, (x, z) => grassy(x, z) && edge(x, z) < 0.12, terraceGround);
  group.add(grass.group, grass.flowers!, rice.group, pebbles.mesh);
  yield;
  const bamboo = bambooMeshes(terraceTrees.bamboo);
  yield;
  const woods = [...bamboo, ...yield* treeMeshes(terraceTrees.oaks, fader)], shades = woods.filter(mesh => mesh.castShadow).map(castNear);
  group.add(...woods, ...shades.map(shade => shade.twin));
  const water = waterMesh(), wheels = createWheels();
  group.add(water.mesh, ...wheels.meshes);
  yield;
  const nearOnly = hideFar(group);
  return {
    group, solids: world, fader,
    update(_time: number, dt: number, eye: THREE.Vector3, lam: THREE.Vector3, shade = lam) {
      for (const each of shades) each.update(shade);
      nearOnly(eye);
      grass.update(eye);
      rice.update(eye);
      pebbles.update(eye);
      fader.update(dt, eye, lam);
      water.levels.value.set(view.level(0), view.level(1), view.level(2));
      wheels.update(dt, i => view.turning(i));
    },
  };
}
