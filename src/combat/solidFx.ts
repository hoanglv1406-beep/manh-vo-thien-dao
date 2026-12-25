import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "../world/Batch";
import { addHull, outlineMaterial } from "../world/Outline";
import { toon } from "../world/toon";

/** Khối nhỏ dựng sẵn, danh sách ghi lại mỗi khung hình như Decals: begin → put... → end. */
class Pool {
  readonly group = new THREE.Group();
  private readonly meshes: THREE.InstancedMesh[] = [];
  private used = 0;
  protected readonly matrix = new THREE.Matrix4();
  protected readonly turn = new THREE.Quaternion();
  protected readonly size = new THREE.Vector3();
  protected readonly at = new THREE.Vector3();

  constructor(private readonly count: number, name: string, parts: [THREE.BufferGeometry, THREE.Material][]) {
    for (const [geometry, material] of parts) {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      // Hai lớp (thân và viền) dùng chung một mảng vị trí.
      if (this.meshes.length) mesh.instanceMatrix = this.meshes[0].instanceMatrix;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.count = 0;
      mesh.name = name;
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }
  begin() { this.used = 0; }
  protected write() { if (this.used < this.count) this.meshes[0].setMatrixAt(this.used++, this.matrix.compose(this.at, this.turn, this.size)); }
  end() {
    for (const mesh of this.meshes) { mesh.count = this.used; mesh.visible = this.used > 0; }
    if (this.used) this.meshes[0].instanceMatrix.needsUpdate = true;
  }
}

/** Khối gốm nung: tường của Thạch, cột trồi lên, mảnh che quanh người. Rộng 1, cao 1, dày 1, đáy ở gốc. */
export class ClayBlocks extends Pool {
  private readonly angles = new THREE.Euler();
  constructor(count: number) {
    const slab = (wide: number, low: number, high: number, deep: number, color: string) => paint(new THREE.BoxGeometry(wide, high - low, deep).translate(0, (low + high) / 2, 0), color);
    const top = new THREE.CylinderGeometry(0.36, 0.67, 0.1, 4).rotateY(Math.PI / 4).translate(0, 0.95, 0);
    const solid = mergeGeometries([
      slab(0.94, 0, 0.62, 0.9, "#b9643a"), slab(0.98, 0.62, 0.7, 0.98, "#7d3a26"), slab(0.92, 0.7, 0.9, 0.9, "#cf7f4a"), paint(top, "#3d8a75"),
      // Men ngọc chảy xuống mặt trước và mặt sau
      ...[-1, 1].flatMap(side => [paint(new THREE.BoxGeometry(0.16, 0.24, 0.05).translate(-0.22, 0.79, side * 0.46), "#3d8a75"), paint(new THREE.BoxGeometry(0.13, 0.36, 0.05).translate(0.16, 0.73, side * 0.46), "#3d8a75")]),
    ].map(part => (part.index ? part.toNonIndexed() : part)))!;
    const line = paint(addHull(solid.clone()), "#2f1a1c");
    super(count, "khối gốm", [[solid, toon({ vertexColors: true })], [line, outlineMaterial()]]);
    (this.group.children[0] as THREE.Mesh).castShadow = true;
  }
  /** (x, y, z) là giữa đáy. */
  put(x: number, y: number, z: number, facing: number, wide: number, high: number, deep: number, lean = 0) {
    this.at.set(x, y, z);
    this.turn.setFromEuler(this.angles.set(lean, facing, lean * 0.6, "YXZ"));
    this.size.set(wide, high, deep);
    this.write();
  }
}

const AHEAD = new THREE.Vector3(0, 0, 1);

/** Mũi tên sáng, cả tên bay lẫn mưa tên. Mũi ở gốc, đuôi sáng kéo về phía sau. */
export class LightBolts extends Pool {
  constructor(count: number) {
    const part = (geometry: THREE.BufferGeometry, color: string) => { const made = paint(geometry, color); return made.index ? made.toNonIndexed() : made; };
    const geometry = mergeGeometries([
      part(new THREE.ConeGeometry(0.06, 0.24, 6).rotateX(Math.PI / 2).translate(0, 0, -0.12), "#fffdf0"),
      part(new THREE.CylinderGeometry(0.022, 0.022, 0.7, 5).rotateX(Math.PI / 2).translate(0, 0, -0.55), "#ffe27a"),
      part(new THREE.ConeGeometry(0.045, 1.1, 5).rotateX(-Math.PI / 2).translate(0, 0, -1.4), "#ffc94a"),
    ])!;
    super(count, "tên sáng", [[geometry, new THREE.MeshBasicMaterial({ vertexColors: true })]]);
  }
  put(at: THREE.Vector3, way: THREE.Vector3, size = 1, long = size) {
    this.at.copy(at);
    this.turn.setFromUnitVectors(AHEAD, way);
    this.size.set(size, size, long);
    this.write();
  }
}
