import * as THREE from "three";
import { OUTLINE } from "../data/look";
import { addHull, buildingOutline } from "./Outline";
import { buildingMaterial } from "./toon";
import type { SolidOptions, Solids } from "./Collision";
import type { Slices } from "../core/slices";

/** Va chạm của vật mảnh và người: chắn người chơi nhưng không chắn camera. */
export const THIN = { camera: false } as const;

export interface PartOptions { rx?: number; ry?: number; rz?: number; solid?: SolidOptions | false }

const tint = new THREE.Color();
/** Cạnh ô chia mesh, mét. Chia nhỏ để phần sau lưng camera không phải vẽ. */
const CELL = 38;

/** Tô một màu cho cả khối và bỏ những thuộc tính không dùng, để gộp được với nhau. */
export function paint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  tint.set(color);
  const count = flat.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) tint.toArray(colors, i * 3);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  for (const name of Object.keys(flat.attributes)) if (!["position", "normal", "color"].includes(name)) flat.deleteAttribute(name);
  return flat;
}

/** Như mergeGeometries cho các khối không có index và cùng ba số mỗi đỉnh, nghỉ sau từng thuộc tính. */
function* mergeSlowly(parts: readonly THREE.BufferGeometry[], names: readonly string[]): Slices<THREE.BufferGeometry> {
  const merged = new THREE.BufferGeometry(), count = parts.reduce((sum, part) => sum + part.getAttribute("position").count, 0);
  for (const name of names) {
    const all = new Float32Array(count * 3);
    let at = 0;
    for (const part of parts) { const { array } = part.getAttribute(name); all.set(array, at); at += array.length; }
    merged.setAttribute(name, new THREE.BufferAttribute(all, 3));
    yield;
  }
  return merged;
}

/**
 * Gom mọi khối tĩnh thành vài mesh theo ô bản đồ, kèm lớp viền. Khối nào có solid thì hình dạng của chính nó
 * cũng là khối va chạm, nên cái nhìn thấy và cái chạm vào luôn khớp nhau.
 */
export class Batch {
  private readonly parts: { geometry: THREE.BufferGeometry; line: boolean }[] = [];
  private frame = new THREE.Matrix4();

  constructor(private readonly world: Solids) {}

  /** Số đỉnh đã gom. Không chia ô thì khối gộp giữ đúng thứ tự thêm vào, nên biết được phần nào nằm ở đâu. */
  get points() { return this.parts.reduce((sum, { geometry }) => sum + geometry.getAttribute("position").count, 0); }

  /** Mọi thứ thêm trong build được đặt theo gốc (x, y, z), xoay turn quanh trục đứng. */
  at(x: number, y: number, z: number, turn: number, build: () => void) {
    const outer = this.frame;
    this.frame = outer.clone().multiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
    build();
    this.frame = outer;
  }

  /** Điểm trong khung hiện tại, tính ra tọa độ thế giới. */
  point(x: number, y: number, z: number) { return new THREE.Vector3(x, y, z).applyMatrix4(this.frame); }

  put(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, solid: SolidOptions | false = false, line = true) {
    const part = paint(geometry, color).applyMatrix4(this.frame);
    this.parts.push({ geometry: part, line });
    if (solid) this.world.add(part, solid);
  }

  /** Khối đã có màu theo đỉnh, giữ nguyên màu. */
  putPainted(geometry: THREE.BufferGeometry) { this.parts.push({ geometry: geometry.applyMatrix4(this.frame), line: true }); }

  /** Khối chỉ để va chạm, không hiện hình. */
  ghost(geometry: THREE.BufferGeometry, options: SolidOptions = {}) {
    this.world.add(geometry.applyMatrix4(this.frame), options);
  }

  /** Hộp có tâm ở (x, y, z). */
  box(width: number, height: number, depth: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, options: PartOptions = {}) {
    // Khối mảnh cả hai chiều thì không viền.
    const middle = [width, height, depth].sort((a, b) => a - b)[1];
    this.put(boxGeometry(width, height, depth, x, y, z, options), color, options.solid ?? false, middle >= OUTLINE.minPart);
  }
  ghostBox(width: number, height: number, depth: number, x: number, y: number, z: number, options: PartOptions & SolidOptions = {}) {
    this.ghost(boxGeometry(width, height, depth, x, y, z, options), options);
  }

  /** Cột tròn, đáy ở (x, y, z). */
  post(radius: number, height: number, x: number, y: number, z: number, color: THREE.ColorRepresentation, { top = radius, sides = 7, solid = false as SolidOptions | false } = {}) {
    this.put(new THREE.CylinderGeometry(top, radius, height, sides).translate(x, y + height / 2, z), color, solid, radius * 2 >= OUTLINE.minPart);
  }

  /** Thanh nối hai điểm. */
  beam(from: THREE.Vector3, to: THREE.Vector3, thickness: number, color: THREE.ColorRepresentation, sides = 5) {
    const along = new THREE.Vector3().subVectors(to, from);
    const geometry = new THREE.CylinderGeometry(thickness, thickness, along.length(), sides);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
    geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
    this.put(geometry, color, false, thickness * 2 >= OUTLINE.minPart);
  }

  /** split = false: cả khối là một mesh, cho nơi luôn được nhìn trọn từ xa. */
  *group(name: string, split = true): Slices<THREE.Group> {
    const cells = new Map<string, typeof this.parts>(), center = new THREE.Vector3(), group = new THREE.Group();
    for (const part of this.parts) {
      part.geometry.computeBoundingBox();
      part.geometry.boundingBox!.getCenter(center);
      const key = split ? `${Math.floor(center.x / CELL)},${Math.floor(center.z / CELL)}` : "", list = cells.get(key);
      if (list) list.push(part); else cells.set(key, [part]);
    }
    for (const parts of cells.values()) {
      const mesh = new THREE.Mesh(yield* mergeSlowly(parts.map(part => part.geometry), ["position", "normal", "color"]), buildingMaterial);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      yield;
      const lined: THREE.BufferGeometry[] = [];
      let fresh = 0;
      for (const { geometry, line } of parts) {
        if (!line) continue;
        lined.push(addHull(geometry));
        if ((fresh += geometry.getAttribute("position").count) > 1500) { fresh = 0; yield; }
      }
      if (!lined.length) continue;
      yield;
      const outline = new THREE.Mesh(yield* mergeSlowly(lined, ["position", "color", "hull"]), buildingOutline);
      // Cả khối đã xa hơn tầm thấy được viền thì khỏi gửi lên GPU.
      outline.userData.reach = OUTLINE.reach;
      group.add(outline);
      yield;
    }
    group.name = name;
    return group;
  }
}

function boxGeometry(width: number, height: number, depth: number, x: number, y: number, z: number, { rx = 0, ry = 0, rz = 0 }: PartOptions) {
  return new THREE.BoxGeometry(width, height, depth).applyMatrix4(
    new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
}
