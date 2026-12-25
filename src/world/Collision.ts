import * as THREE from "three";
import { Octree } from "three/addons/math/Octree.js";
import type { Capsule } from "three/addons/math/Capsule.js";
import { finish, type Slices } from "../core/slices";
import { capsuleTriangleDepth } from "./capsuleHit";

export interface SolidOptions {
  /** Lam leo được mặt này. Chỉ dùng cho vách đá. */
  climbable?: boolean;
  /** Che được camera. Tắt cho vật mảnh (cột, thân cây, lan can) để camera không nhảy mỗi khi lướt qua. */
  camera?: boolean;
}

/** Khối bật tắt được lúc đang chơi: cầu ẩn, cổng. Ít tam giác nên xét thẳng, không cần cây. */
export interface Toggle {
  on: boolean;
  /** Dời khối tới khung mới, tính từ hình gốc lúc tạo. */
  place(frame: THREE.Matrix4): void;
}
interface ToggleShape extends Toggle { triangles: THREE.Triangle[]; box: THREE.Box3; camera: boolean }

export interface Contacts {
  walkable: boolean;
  wall: boolean;
}

const up = new THREE.Vector3(0, 1, 0);
const ray = new THREE.Ray();
const triangles: THREE.Triangle[] = [];
const edgeA = new THREE.Vector3();
const edgeB = new THREE.Vector3();
const push = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);

type RayHit = { distance: number; triangle: THREE.Triangle; position: THREE.Vector3 };

function trianglesOf(geometry: THREE.BufferGeometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry, points = flat.getAttribute("position"), list: THREE.Triangle[] = [];
  for (let i = 0; i < points.count; i += 3) {
    const triangle = new THREE.Triangle(
      new THREE.Vector3().fromBufferAttribute(points, i),
      new THREE.Vector3().fromBufferAttribute(points, i + 1),
      new THREE.Vector3().fromBufferAttribute(points, i + 2),
    );
    // Tam giác dẹt không có pháp tuyến, sẽ làm hỏng phép đẩy ra.
    if (triangle.getArea() >= 1e-6) list.push(triangle);
  }
  return list;
}

/** Nơi nhận khối va chạm: cả thế giới, hoặc lớp riêng của một vùng. */
export interface Solids { add(geometry: THREE.BufferGeometry, options?: SolidOptions): void }
type Kind = "solid" | "climb" | "sight";

/** Cây nhiều tam giác hơn chừng này thì chia từng lát. */
const SLICE = 700;
/** Nới khung bao tam giác chừng này mét, để sai số không loại nhầm tam giác chạm mép ô. */
const SLACK = 1e-6;

/** Tám ô con của một ô, cùng thứ tự với Octree.split của Three.js. */
function partsOf(tree: Octree): Octree[] {
  const { box, trianglesPerLeaf, maxLevel } = tree as Octree & { box: THREE.Box3 };
  const half = new THREE.Vector3().subVectors(box.max, box.min).multiplyScalar(0.5), parts: Octree[] = [];
  for (let x = 0; x < 2; x += 1) for (let y = 0; y < 2; y += 1) for (let z = 0; z < 2; z += 1) {
    const corner = box.min.clone().add(new THREE.Vector3(x, y, z).multiply(half)), part = new Octree(new THREE.Box3(corner, corner.clone().add(half)));
    Object.assign(part, { trianglesPerLeaf, maxLevel });
    parts.push(part);
  }
  return parts;
}

/** Bỏ tam giác vào mọi ô con nó chạm. Đa số nằm hẳn về một phía của ô, loại bằng vài phép so rồi mới tới phép thử đầy đủ. */
function share(triangle: THREE.Triangle, parts: Octree[]) {
  const { a, b, c } = triangle;
  const lowX = Math.min(a.x, b.x, c.x) - SLACK, lowY = Math.min(a.y, b.y, c.y) - SLACK, lowZ = Math.min(a.z, b.z, c.z) - SLACK;
  const topX = Math.max(a.x, b.x, c.x) + SLACK, topY = Math.max(a.y, b.y, c.y) + SLACK, topZ = Math.max(a.z, b.z, c.z) + SLACK;
  for (const part of parts) {
    const { min, max } = part.box!;
    if (topX < min.x || lowX > max.x || topY < min.y || lowY > max.y || topZ < min.z || lowZ > max.z) continue;
    if (part.box!.intersectsTriangle(triangle)) part.triangles.push(triangle);
  }
}

/** Ra đúng cây mà Octree.split của Three.js dựng, chỉ nhanh hơn. */
function split(tree: Octree, level: number) {
  const { triangles, trianglesPerLeaf, maxLevel } = tree, parts = partsOf(tree);
  for (let triangle = triangles.pop(); triangle; triangle = triangles.pop()) share(triangle, parts);
  for (const part of parts) {
    const { length } = part.triangles;
    if (length > trianglesPerLeaf && level < maxLevel) split(part, level + 1);
    if (length) tree.subTrees.push(part);
  }
}

/** Như split, nhưng dừng lại giữa chừng được. */
function* splitSlowly(tree: Octree, level: number): Slices<void> {
  const { triangles, trianglesPerLeaf, maxLevel } = tree;
  if (triangles.length <= SLICE) { split(tree, level); return; }
  const parts = partsOf(tree);
  for (let triangle = triangles.pop(), count = 1; triangle; triangle = triangles.pop(), count += 1) {
    share(triangle, parts);
    if (count % SLICE === 0) yield;
  }
  for (const part of parts) {
    const { length } = part.triangles;
    if (length > trianglesPerLeaf && level < maxLevel) { yield* splitSlowly(part, level + 1); yield; }
    if (length) tree.subTrees.push(part);
  }
}

/** Khối tĩnh của một vùng: ba cây tam giác cho thứ chặn người, thứ leo được, thứ che camera. Gỡ vùng thì bỏ cả lớp. */
export class CollisionLayer implements Solids {
  readonly solid = new Octree();
  readonly climb = new Octree();
  readonly sight = new Octree();

  constructor() { for (const tree of this.trees) tree.maxLevel = 9; }
  private get trees() { return [this.solid, this.climb, this.sight]; }

  add(geometry: THREE.BufferGeometry, { climbable = false, camera = true }: SolidOptions = {}) {
    for (const triangle of trianglesOf(geometry)) {
      this.solid.addTriangle(triangle);
      if (climbable) this.climb.addTriangle(triangle);
      if (camera) this.sight.addTriangle(triangle);
    }
  }

  /** Hộp có tâm đáy ở (x, y, z), xoay quanh trục đứng. */
  box(size: { x: number; y: number; z: number; width: number; height: number; depth: number; turn?: number }, options?: SolidOptions) {
    const geometry = new THREE.BoxGeometry(size.width, size.height, size.depth);
    turn.setFromAxisAngle(up, size.turn ?? 0);
    this.add(geometry.applyMatrix4(matrix.compose(push.set(size.x, size.y + size.height / 2, size.z), turn, one)), options);
  }

  *build(): Slices<void> {
    for (const tree of this.trees) {
      if (!tree.triangles.length) continue;
      tree.calcBox();
      yield* splitSlowly(tree, 0);
      yield;
    }
  }

  /** Mặt gần nhất trên tia, null nếu không trúng. */
  hit(kind: Kind, origin: THREE.Vector3, direction: THREE.Vector3): RayHit | null {
    const tree = this[kind];
    ray.origin.copy(origin);
    ray.direction.copy(direction);
    return tree.subTrees.length && ray.intersectsBox(tree.box!) ? (tree.rayIntersect(ray) as RayHit | false | undefined) || null : null;
  }
}

/**
 * Thế giới rắn: các khối kín, có bề dày, mặt trước quay ra ngoài.
 * Mỗi vùng đang tải góp một lớp; khối bật tắt được nằm riêng, vì chúng thuộc về luật chơi chứ không thuộc vùng nào.
 */
export class CollisionWorld implements Solids {
  private readonly base = new CollisionLayer();
  private readonly layers: CollisionLayer[] = [this.base];
  private readonly toggles: ToggleShape[] = [];

  constructor(private readonly walkableNormalY: number) {}

  attach(layer: CollisionLayer) { this.layers.push(layer); }
  detach(layer: CollisionLayer) { const at = this.layers.indexOf(layer); if (at > 0) this.layers.splice(at, 1); }

  /** Thêm khối bật tắt được, gọi được bất cứ lúc nào. Mặt trước vẫn phải quay ra ngoài như mọi khối khác. */
  addToggle(geometry: THREE.BufferGeometry, { camera = true, on = false }: { camera?: boolean; on?: boolean } = {}): Toggle {
    const local = trianglesOf(geometry), toggle: ToggleShape = {
      on, camera, triangles: local.map(each => each.clone()), box: new THREE.Box3(),
      place(frame) {
        toggle.box.makeEmpty();
        toggle.triangles.forEach(({ a, b, c }, i) => {
          a.copy(local[i].a).applyMatrix4(frame);
          b.copy(local[i].b).applyMatrix4(frame);
          c.copy(local[i].c).applyMatrix4(frame);
          toggle.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
        });
      },
    };
    toggle.place(new THREE.Matrix4());
    this.toggles.push(toggle);
    return toggle;
  }

  add(geometry: THREE.BufferGeometry, options?: SolidOptions) { this.base.add(geometry, options); }
  box(size: Parameters<CollisionLayer["box"]>[0], options?: SolidOptions) { this.base.box(size, options); }
  /** Chỉ cần khi thêm khối thẳng vào thế giới (khu thử bằng khối). Lớp của vùng thì tự dựng xong mới gắn vào. */
  build() { finish(this.base.build()); }

  /**
   * Đẩy viên nang ra khỏi mọi thứ rắn và bỏ phần vận tốc đang đâm vào.
   * Sàn chỉ đẩy thẳng đứng, nên đứng trên dốc không bị trôi. Khi đang đứng, tường chỉ đẩy ngang,
   * nên chạy vào mặt quá dốc không bị nhấc lên.
   */
  resolve(capsule: Capsule, velocity: THREE.Vector3 | null, grounded: boolean, out: Contacts): Contacts {
    out.walkable = out.wall = false;
    for (let round = 0; round < 8; round += 1) {
      triangles.length = 0;
      for (const { solid } of this.layers) solid.getCapsuleTriangles(capsule, triangles);
      for (const toggle of this.toggles) if (toggle.on && capsule.intersectsBox(toggle.box)) triangles.push(...toggle.triangles);
      let depth = 1e-4;
      let found = false;
      for (const triangle of triangles) {
        const sunk = capsuleTriangleDepth(capsule, triangle, edgeA);
        if (sunk > depth) {
          depth = sunk;
          push.copy(edgeA);
          found = true;
        }
      }
      if (!found) break;

      if (push.y > this.walkableNormalY) {
        out.walkable = true;
        capsule.translate(edgeA.set(0, depth / push.y, 0));
        if (velocity && velocity.y < 0) velocity.y = 0;
        continue;
      }
      out.wall = true;
      if (grounded && Math.abs(push.y) < 0.95) {
        const flat = Math.hypot(push.x, push.z);
        depth /= flat;
        push.set(push.x / flat, 0, push.z / flat);
      }
      capsule.translate(edgeA.copy(push).multiplyScalar(depth));
      if (velocity) velocity.addScaledVector(push, -Math.min(0, velocity.dot(push)));
    }
    return out;
  }

  private cast(kind: Kind, origin: THREE.Vector3, direction: THREE.Vector3, reach: number, normal?: THREE.Vector3): number {
    let hit: RayHit | null = null;
    for (const layer of this.layers) {
      const found = layer.hit(kind, origin, direction);
      if (found && (!hit || found.distance < hit.distance)) hit = found;
    }
    if (kind !== "climb") for (const toggle of this.toggles) {
      if (!toggle.on || (kind === "sight" && !toggle.camera)) continue;
      ray.origin.copy(origin);
      ray.direction.copy(direction);
      if (!ray.intersectsBox(toggle.box)) continue;
      for (const triangle of toggle.triangles) {
        const at = ray.intersectTriangle(triangle.a, triangle.b, triangle.c, true, edgeB), distance = at ? at.distanceTo(origin) : Infinity;
        if (at && (!hit || distance < hit.distance)) hit = { distance, triangle, position: at };
      }
    }
    if (!hit || hit.distance > reach) return -1;
    if (normal) {
      edgeA.subVectors(hit.triangle.b, hit.triangle.a);
      edgeB.subVectors(hit.triangle.c, hit.triangle.a);
      normal.crossVectors(edgeA, edgeB).normalize();
    }
    return hit.distance;
  }

  /** Các hàm dò trả về khoảng cách, hoặc -1 nếu không trúng gì. direction phải dài 1. */
  solidRay(origin: THREE.Vector3, direction: THREE.Vector3, reach: number, normal?: THREE.Vector3) {
    return this.cast("solid", origin, direction, reach, normal);
  }
  climbRay(origin: THREE.Vector3, direction: THREE.Vector3, reach: number, normal?: THREE.Vector3) {
    return this.cast("climb", origin, direction, reach, normal);
  }
  sightRay(origin: THREE.Vector3, direction: THREE.Vector3, reach: number) {
    return this.cast("sight", origin, direction, reach);
  }
}
