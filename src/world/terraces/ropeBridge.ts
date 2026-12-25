import * as THREE from "three";
import { finish } from "../../core/slices";
import { ROPE_BRIDGE as PLAN, TERRACE_ISLAND } from "../../data/terraces";
import { COLORS, VILLAGE_ISLAND } from "../../data/world";
import { Batch } from "../Batch";
import type { CollisionWorld, Toggle } from "../Collision";
import { groundHeight, insideRim } from "../Island";
import { outlineMaterial } from "../Outline";
import { fadeable, patch, toon } from "../toon";
import { terraceGround } from "./shape";

const { x, width, sag, overlap, segments, railHeight } = PLAN;
const ends = (() => {
  let north = 50, south = 70;
  while (insideRim(VILLAGE_ISLAND, x, north) < overlap) north -= 0.05;
  while (insideRim(TERRACE_ISLAND, x, south) < overlap) south += 0.05;
  return { north: new THREE.Vector3(x, groundHeight(VILLAGE_ISLAND, x, north) + 0.06, north), south: new THREE.Vector3(x, terraceGround(x, south) + 0.06, south) };
})();
/** Hai đầu cầu dây: đầu làng và đầu ruộng. */
export const ropeBridgeEnds = () => ends;
const length = ends.south.z - ends.north.z;
/** Đoạn đầu cầu không bao giờ cuộn, mét: trụ và dây neo nằm ở đây, cuộn lẫn vào sẽ bị kéo méo. */
const STUB = 0.7;
const deckY = (share: number) => THREE.MathUtils.lerp(ends.north.y, ends.south.y, share) - sag * 4 * share * (1 - share);
const at = (share: number, lift = 0, side = 0) => new THREE.Vector3(x + (side * width) / 2, deckY(share) + lift, ends.north.z + length * share);

/**
 * Cầu dây nối làng với ruộng. Lúc đầu cuộn tròn ở mép làng; open() thì trải ra, tới đâu đi được tới đó.
 * Chỉ là luật và va chạm. Hình ở RopeBridgeView.
 */
export class RopeBridge {
  /** Phần cầu đã trải, 0..1. */
  share = 0;
  opening = false;
  private readonly planks: Toggle[] = [];
  private readonly roll: Toggle;

  constructor(world: CollisionWorld) {
    for (let i = 0; i < segments; i += 1) {
      const from = at(i / segments), to = at((i + 1) / segments), slope = Math.atan2(to.y - from.y, to.z - from.z), long = from.distanceTo(to) + 0.12;
      const middle = new THREE.Matrix4().makeRotationX(-slope).setPosition((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
      const deck = new THREE.BoxGeometry(width + 0.3, PLAN.slab, long).translate(0, -PLAN.slab / 2, 0).applyMatrix4(middle);
      this.planks.push(world.addToggle(deck));
      for (const side of [-1, 1]) this.planks.push(world.addToggle(new THREE.BoxGeometry(0.16, railHeight, long).translate((side * width) / 2, railHeight / 2, 0).applyMatrix4(middle), { camera: false }));
    }
    this.roll = world.addToggle(new THREE.BoxGeometry(width, 1.9, 1.7).translate(x, ends.north.y + 0.95, ends.north.z + STUB + 0.2), { camera: false, on: true });
  }

  /** Bắt đầu trải. Trả về false nếu đã trải rồi. */
  open() { if (this.opening || this.share > 0) return false; this.opening = true; return true; }
  /** Đặt thẳng trạng thái, dùng khi mở bản lưu. */
  set(open: boolean) { this.share = open ? 1 : 0; this.opening = false; this.apply(); }
  /** Trả về true đúng một lần, lúc cầu vừa trải xong. */
  step(dt: number) {
    if (!this.opening) return false;
    this.share = Math.min(1, this.share + dt / PLAN.time);
    this.opening = this.share < 1;
    this.apply();
    return !this.opening;
  }
  private apply() {
    this.roll.on = this.share <= 0;
    this.planks.forEach((plank, i) => { plank.on = (Math.floor(i / 3) + 1) / segments <= this.share + 1e-6; });
  }
}

/** Trụ gỗ ở một đầu cầu, buộc dây và treo dải lụa. */
export function addBridgePosts(batch: Batch, end: "north" | "south") {
  const { y, z } = ends[end], out = end === "north" ? 1 : -1;
  for (const side of [-1, 1]) {
    const px = x + side * (width / 2 + 0.05);
    batch.post(0.15, 3.3, px, y - 0.9, z, COLORS.woodDark, { top: 0.12, solid: { camera: false } });
    batch.post(0.19, 0.12, px, y + 2.34, z, COLORS.wood);
    batch.beam(new THREE.Vector3(px, y + 2.1, z), new THREE.Vector3(px + side * 0.5, y - 0.2, z - out * 1.7), 0.03, COLORS.rope, 4);
    for (const lift of [railHeight, railHeight * 0.5]) batch.beam(new THREE.Vector3(px - 0.17, y + lift, z), new THREE.Vector3(px + 0.17, y + lift, z), 0.05, COLORS.rope, 6);
    batch.box(0.2, 0.85, 0.02, px, y + 1.78, z - out * 0.14, COLORS.cloth[side > 0 ? 0 : 2]);
  }
  batch.beam(new THREE.Vector3(x - width / 2 - 0.35, y + 2.2, z), new THREE.Vector3(x + width / 2 + 0.35, y + 2.2, z), 0.08, COLORS.wood);
}

/** Uốn phần chưa trải thành một cuộn tròn nằm ở đầu phần đã trải. */
function rolling<T extends THREE.Material>(material: T, share: { value: number }): T {
  const f = (value: number) => value.toFixed(4);
  return patch(material, "roll", shader => {
    shader.uniforms.unrolled = share;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", /* glsl */ `
        #include <common>
        uniform float unrolled;
        float deckY(float s) { return mix(${f(ends.north.y)}, ${f(ends.south.y)}, s) - ${f(sag * 4)} * s * (1.0 - s); }`)
      .replace("#include <begin_vertex>", /* glsl */ `
        #include <begin_vertex>
        {
          float s = (position.z - ${f(ends.north.z)}) / ${f(length)}, over = (s - unrolled) * ${f(length)};
          if (over > 0.0 && unrolled < 1.0) {
            float left = (1.0 - unrolled) * ${f(length)};
            // Lớp ngoài cùng là phần sắp trải ra, càng vào trong bán kính càng nhỏ.
            float wide = 0.34 + 0.013 * left, r = 0.34 + 0.013 * (left - over), turn = over / wide;
            float lift = position.y - deckY(clamp(s, 0.0, 1.0));
            float reach = max(0.05, r - lift * 0.12);
            transformed.z = ${f(ends.north.z)} + unrolled * ${f(length)} + sin(turn) * reach + 0.15;
            transformed.y = deckY(unrolled) + wide - cos(turn) * reach;
          }
        }`);
  });
}

export class RopeBridgeView {
  readonly group = new THREE.Group();
  private readonly share = { value: 0 };
  private readonly mesh: THREE.Mesh;
  private readonly line: THREE.Mesh;
  /** Số đỉnh của ván và trụ. */
  private readonly solid: number;

  constructor(private readonly bridge: RopeBridge) {
    // Ván và trụ gộp trước, dây và cọc gộp sau: ở xa chỉ vẽ phần đầu.
    const batch = new Batch({ add() {} }), planks = Math.round(length / PLAN.plank);
    addBridgePosts(batch, "north");
    for (let i = 0; i < planks; i += 1) {
      const share = (i + 0.5) / planks, here = at(share), ahead = at(share + 0.01), slope = Math.atan2(ahead.y - here.y, ahead.z - here.z);
      batch.box(width + (i % 3) * 0.09, 0.09, (length / planks) * 0.84, here.x + ((i * 5) % 4 - 1.5) * 0.02, here.y - 0.045, here.z, COLORS.plank[(i * 7) % 3], { rx: -slope });
    }
    this.solid = batch.points;
    const posts = Math.round(length / 2.3);
    for (const side of [-1, 1]) {
      for (let i = 1; i < posts; i += 1) { const foot = at(i / posts, 0, side); batch.post(0.045, railHeight + 0.25, foot.x, foot.y - 0.2, foot.z, COLORS.wood, { sides: 5 }); }
      for (let i = 0; i < posts; i += 1) for (const lift of [railHeight, railHeight * 0.5]) {
        const here = at(i / posts, lift, side), next = at((i + 1) / posts, lift, side), middle = here.clone().lerp(next, 0.5);
        middle.y -= 0.1;
        batch.beam(here, middle, 0.028, COLORS.rope, 4);
        batch.beam(middle, next, 0.028, COLORS.rope, 4);
      }
      // Hai dây chịu lực dưới sàn
      for (let i = 0; i < segments; i += 1) batch.beam(at(i / segments, -0.16, side * 0.82), at((i + 1) / segments, -0.16, side * 0.82), 0.055, COLORS.rope, 5);
    }
    const [mesh, line] = finish(batch.group("", false)).children as THREE.Mesh[];
    mesh.material = rolling(fadeable(toon({ vertexColors: true })), this.share);
    line.material = rolling(outlineMaterial(), this.share);
    mesh.customDepthMaterial = rolling(new THREE.MeshDepthMaterial(), this.share);
    // Cuộn vào thì hình nhỏ hơn khối gốc, nên khung bao cũ vẫn trùm kín.
    this.mesh = mesh;
    this.line = line;
    this.group.name = "cầu dây";
    this.group.add(mesh, line);
  }

  update(eye: THREE.Vector3) {
    this.share.value = Math.max(STUB / length, this.bridge.share);
    const near = THREE.MathUtils.clamp(eye.z, ends.north.z, ends.north.z + length * Math.max(0.02, this.bridge.share));
    const close = Math.hypot(eye.x - x, eye.y - ends.north.y, eye.z - near) < 45;
    this.line.visible = close;
    this.mesh.geometry.setDrawRange(0, close ? Infinity : this.solid);
  }
}
