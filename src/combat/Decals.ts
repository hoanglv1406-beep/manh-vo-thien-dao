import * as THREE from "three";
import { vfxTime } from "./vfxPools";

const tint = new THREE.Color();
export const DECAL = { sector: 0, line: 1, ring: 2, fire: 3, mist: 4, target: 5, wave: 6, crack: 7, inkfire: 8, ink: 9, sun: 10 } as const;

/** Hình trên mặt đất: báo hiệu đòn, vòng nổ, vùng lửa, vùng sương, vòng khóa. Danh sách dựng lại mỗi khung hình. */
export class Decals {
  readonly mesh: THREE.InstancedMesh;
  private readonly info: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private used = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly yaw = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly normal = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  constructor(private readonly count: number, private readonly ground: (x: number, z: number) => number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.color = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    geometry.setAttribute("info", this.info);
    geometry.setAttribute("hue", this.color);
    const material = new THREE.ShaderMaterial({
      uniforms: { vfxTime }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 info; attribute vec3 hue;
        varying vec2 vAt; varying vec4 vInfo; varying vec3 vHue;
        void main() {
          vAt = position.xz; vInfo = info; vHue = hue;
          vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          // Kéo về phía camera dọc theo tia nhìn: vị trí trên màn hình không đổi, nhưng không bị cỏ và gò đất che.
          mv.xyz *= 1.0 - 0.5 / max(1.0, length(mv.xyz));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float vfxTime;
        varying vec2 vAt; varying vec4 vInfo; varying vec3 vHue;
        // vInfo: loại, nửa góc, tiến độ, độ đậm
        float wave(vec2 p) { return sin(p.x * 5.0 + vfxTime * 2.1) + sin(p.y * 6.0 - vfxTime * 1.7) + sin((p.x + p.y) * 4.0 + vfxTime * 1.3); }
        void main() {
          float r = length(vAt), kind = vInfo.x, share = vInfo.z, alpha = 0.0;
          vec3 color = vHue;
          if (kind < 0.5) {
            float side = vInfo.y - abs(atan(vAt.x, vAt.y));
            if (r > 1.0 || side < 0.0) discard;
            float rim = max(step(0.965, r), step(side * r, 0.022));
            alpha = max(rim * 0.95, r < share ? 0.5 : 0.2);
            color = mix(color, vec3(1.0, 0.85, 0.6), step(abs(r - share), 0.02));
          } else if (kind < 1.5) {
            float along = vAt.y * 0.5 + 0.5, edge = abs(vAt.x);
            alpha = max(step(0.86, edge) * 0.9, along < share ? 0.5 : 0.18) * (1.0 - smoothstep(0.75, 1.0, along));
          } else if (kind < 2.5) {
            // vInfo.y = 1: vòng co vào, đậm dần khi về tới tâm
            float width = vInfo.y > 0.5 ? 0.1 : 0.3 * (1.0 - share) + 0.02;
            alpha = step(r, share) * smoothstep(share - width, share, r) * (vInfo.y > 0.5 ? 0.95 * (1.0 - smoothstep(0.7, 1.0, share)) : 1.0 - smoothstep(0.55, 1.0, share));
            color = mix(color, vec3(1.0), smoothstep(share - width * 0.45, share, r));
          } else if (kind < 3.5) {
            float edge = 0.93 + 0.03 * wave(vAt * 2.0);
            if (r > edge) discard;
            float heat = wave(vAt * 1.6) * 0.16 + r;
            alpha = r > edge - 0.07 ? 0.95 : 0.34 + 0.3 * step(0.86, heat);
            color = mix(color, vec3(1.0, 0.86, 0.42), r > edge - 0.035 ? 1.0 : step(1.0, heat) * 0.7);
          } else if (kind < 4.5) {
            float edge = 0.94 + 0.02 * wave(vAt * 1.5);
            if (r > edge) discard;
            alpha = r > edge - 0.05 ? 0.75 : 0.2 + 0.14 * step(0.9, wave(vAt * 1.2) * 0.3 + r * 0.7);
          } else if (kind > 9.5) {
            // Quầng đèn: mặt trời tám tia quay chậm
            float ray = abs(fract(atan(vAt.x, vAt.y) * 1.27324 + vfxTime * 0.35) - 0.5) * 2.0, edge = 0.98 - 0.36 * min(1.0, ray * 1.5);
            if (r > edge) discard;
            alpha = r > edge - 0.045 ? 0.95 : abs(r - 0.5) < 0.025 ? 0.9 : r < 0.5 ? 0.16 : 0.42;
            color = mix(color, vec3(1.0, 0.98, 0.86), step(edge - 0.045, r));
          } else if (kind > 8.5) {
            // Vũng mực: mép loang không đều, vân sẫm nhạt trôi chậm
            float edge = 0.88 + 0.045 * wave(vAt * 1.7) * 0.8;
            if (r > edge) discard;
            alpha = r > edge - 0.045 ? 0.95 : 0.72;
            color = mix(color, vec3(0.42, 0.33, 0.72), r > edge - 0.045 ? 0.75 : step(1.1, wave(vAt * 2.2 + 3.0)) * 0.4);
          } else if (kind > 7.5) {
            // Lửa viền mực: ruột là lửa, mép là mực đen ăn lan ra ngoài
            float edge = 0.86 + 0.05 * wave(vAt * 2.3);
            if (r > edge) discard;
            float hot = edge - 0.16 + 0.03 * wave(vAt * 4.0);
            alpha = r > hot ? 0.9 : 0.5 + 0.3 * step(0.5, wave(vAt * 2.0));
            color = r > hot ? vec3(0.07, 0.045, 0.13) : mix(color, vec3(1.0, 0.8, 0.3), step(hot - 0.09, r));
          } else if (kind > 6.5) {
            // Vết nứt: bảy tia gãy khúc, to ở giữa nhọn ở đầu
            float turn = atan(vAt.x, vAt.y) * 1.1141 + sin(r * 11.0) * 0.16 + sin(r * 23.0) * 0.07;
            float off = abs(fract(turn) - 0.5) / 1.1141 * r, ray = fract(sin(floor(turn) * 12.99) * 43758.5);
            float thin = 0.075 * (1.0 - r / (0.7 + 0.3 * ray));
            if (r > share || off > thin && r > 0.13) discard;
            alpha = 0.92;
            color = mix(color, vec3(1.0, 0.72, 0.42), step(thin * 0.62, off) * step(0.13, r));
          } else if (kind > 5.5) {
            // Sóng chuông: vòng dày cố định theo mét (vInfo.y là phần bán kính), mép ngoài sáng nhất, phía trong tan dần
            float inside = (1.0 - r) / vInfo.y;
            if (r > 1.0 || inside > 2.6) discard;
            alpha = inside < 1.0 ? 0.95 : 0.5 * (1.0 - (inside - 1.0) / 1.6);
            color = mix(color, vec3(1.0, 0.97, 0.8), step(inside, 0.3));
          } else {
            float angle = atan(vAt.x, vAt.y) + vfxTime * 1.4;
            float arcs = step(0.35, abs(fract(angle / 1.5708) - 0.5) * 2.0);
            alpha = step(r, 1.0) * step(0.8, r) * arcs * 0.95;
          }
          if (alpha * vInfo.w < 0.01) discard;
          gl_FragColor = vec4(color, alpha * vInfo.w);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.name = "hình trên đất";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  begin() { this.used = 0; }

  /** at là chỗ bàn chân. half: nửa góc hình quạt. width, long: nửa cạnh theo hai chiều, hình tròn thì bằng nhau. */
  add(kind: number, at: THREE.Vector3, facing: number, width: number, long: number, color: THREE.ColorRepresentation, { half = 0, share = 1, alpha = 1 } = {}) {
    if (this.used >= this.count) return;
    const i = this.used++, { x, z } = at, e = 0.6, here = this.ground(x, z);
    // Nằm theo độ dốc của đất. Đứng trên sàn nhà, cầu, tháp thì nằm phẳng.
    if (Math.abs(here - at.y) < 0.35) this.normal.set(this.ground(x - e, z) - this.ground(x + e, z), 2 * e, this.ground(x, z - e) - this.ground(x, z + e)).normalize();
    else this.normal.copy(this.up);
    this.turn.setFromUnitVectors(this.up, this.normal).multiply(this.yaw.setFromAxisAngle(this.up, facing));
    this.at.set(x, Math.max(at.y, here) + 0.07, z);
    this.mesh.setMatrixAt(i, this.matrix.compose(this.at, this.turn, this.size.set(width, 1, long)));
    this.info.setXYZW(i, kind, half, share, alpha);
    tint.set(color).toArray(this.color.array, i * 3);
  }

  end() {
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
    if (!this.used) return;
    this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = this.color.needsUpdate = true;
  }
}
