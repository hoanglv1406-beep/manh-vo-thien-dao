import * as THREE from "three";
import { Octree } from "three/addons/math/Octree.js";
import type { Capsule } from "three/addons/math/Capsule.js";
import { capsuleTriangleDepth } from "./capsuleHit";

export interface SolidOptions {
  /** Lam leo được mặt này. Chỉ dùng cho vách đá. */
  climbable?: boolean;
  /** Che được camera. Tắt cho vật mảnh (cột, thân cây, lan can) để camera không nhảy mỗi khi lướt qua. */
  camera?: boolean;
}

/** Khối bật tắt được lúc đang chơi: cầu ẩn, cổng. Ít tam giác nên xét thẳng, không cần cây. */
export interface Toggle { on: boolean }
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

/**
 * Thế giới rắn: các khối kín, có bề dày, mặt trước quay ra ngoài.
 * Ba cây tam giác: mọi thứ chặn người, thứ leo được, thứ che camera.
 */
export class CollisionWorld {
  private readonly solid = new Octree();
  private readonly climb = new Octree();
  private readonly sight = new Octree();
  private readonly toggles: ToggleShape[] = [];

  constructor(private readonly walkableNormalY: number) {
    for (const tree of [this.solid, this.climb, this.sight]) tree.maxLevel = 9;
  }

  /** Thêm khối bật tắt được, gọi được cả sau build(). Mặt trước vẫn phải quay ra ngoài như mọi khối khác. */
  addToggle(geometry: THREE.BufferGeometry, { camera = true, on = false }: { camera?: boolean; on?: boolean } = {}): Toggle {
    const triangles = trianglesOf(geometry), box = new THREE.Box3();
    for (const { a, b, c } of triangles) box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    const toggle = { on, triangles, box, camera };
    this.toggles.push(toggle);
    return toggle;
  }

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

  build() {
    for (const tree of [this.solid, this.climb, this.sight]) if (tree.triangles.length) tree.build();
  }

  /**
   * Đẩy viên nang ra khỏi mọi thứ rắn và bỏ phần vận tốc đang đâm vào.
   * Sàn chỉ đẩy thẳng đứng, nên đứng trên dốc không bị trôi. Khi đang đứng, tường chỉ đẩy ngang,
   * nên chạy vào mặt quá dốc không bị nhấc lên.
   */
  resolve(capsule: Capsule, velocity: THREE.Vector3 | null, grounded: boolean, out: Contacts): Contacts {
    out.walkable = out.wall = false;
    for (let round = 0; round < 8; round += 1) {
      triangles.length = 0;
      this.solid.getCapsuleTriangles(capsule, triangles);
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

  private cast(tree: Octree, origin: THREE.Vector3, direction: THREE.Vector3, reach: number, normal?: THREE.Vector3): number {
    ray.origin.copy(origin);
    ray.direction.copy(direction);
    let hit = tree.rayIntersect(ray) as RayHit | false | undefined;
    if (tree !== this.climb) for (const toggle of this.toggles) {
      if (!toggle.on || (tree === this.sight && !toggle.camera) || !ray.intersectsBox(toggle.box)) continue;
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
    return this.cast(this.solid, origin, direction, reach, normal);
  }
  climbRay(origin: THREE.Vector3, direction: THREE.Vector3, reach: number, normal?: THREE.Vector3) {
    return this.cast(this.climb, origin, direction, reach, normal);
  }
  sightRay(origin: THREE.Vector3, direction: THREE.Vector3, reach: number) {
    return this.cast(this.sight, origin, direction, reach);
  }
}
