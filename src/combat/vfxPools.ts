import * as THREE from "three";

/** Đồng hồ riêng của hiệu ứng: đứng lại khi tạm dừng. */
export const vfxTime = { value: 0 };

const tint = new THREE.Color();
const NEVER = -1000;

/** Vệt chém: một dải cong quét từ đầu này sang đầu kia rồi tan. Mặt phẳng của dải là xz, hướng về +z. */
export class Slashes {
  readonly mesh: THREE.InstancedMesh;
  private readonly info: THREE.InstancedBufferAttribute;
  private readonly shape: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private next = 0;
  private busyUntil = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly angles = new THREE.Euler();
  private readonly one = new THREE.Vector3(1, 1, 1);

  constructor(private readonly count: number) {
    const steps = 26, points: number[] = [], index: number[] = [];
    for (let i = 0; i <= steps; i += 1) {
      points.push(i / steps, 0, 0, i / steps, 1, 0);
      if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(index);
    const slot = (name: string, size: number) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      geometry.setAttribute(name, attribute);
      return attribute;
    };
    this.info = slot("info", 2);
    this.shape = slot("shape", 4);
    this.color = slot("hue", 3);
    for (let i = 0; i < count; i += 1) this.info.setXY(i, NEVER, 1);
    const material = new THREE.ShaderMaterial({
      uniforms: { vfxTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float vfxTime;
        attribute vec2 info; attribute vec4 shape; attribute vec3 hue;
        varying vec2 vAt; varying float vAge; varying vec3 vHue;
        void main() {
          vAge = (vfxTime - info.x) / info.y;
          vAt = position.xy;
          vHue = hue;
          float angle = mix(-shape.x, shape.x, position.x) * shape.w;
          float grow = 0.86 + 0.2 * smoothstep(0.0, 1.0, vAge);
          float radius = mix(shape.y, shape.z, position.y) * grow;
          vec3 p = vec3(sin(angle) * radius, 0.0, cos(angle) * radius);
          gl_Position = vAge < 0.0 || vAge > 1.0 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying float vAge; varying vec3 vHue;
        void main() {
          float head = smoothstep(0.0, 0.4, vAge) * 1.08;
          float trail = smoothstep(head - 1.0, head, vAt.x) * step(vAt.x, head);
          // Hai đầu vệt nhọn lại như lưỡi liềm
          float thick = pow(max(0.0, sin(clamp(vAt.x / max(head, 0.01), 0.0, 1.0) * 3.14159)), 0.55) * (1.0 - 0.75 * smoothstep(0.35, 1.0, vAge));
          float inside = smoothstep(1.0 - thick, 1.0 - thick + 0.12, vAt.y);
          float alpha = trail * inside * (1.0 - smoothstep(0.55, 1.0, vAge));
          if (alpha < 0.02) discard;
          vec3 color = mix(vHue, vec3(1.0), smoothstep(0.45, 0.8, vAt.y) * 0.85);
          gl_FragColor = vec4(color, min(1.0, alpha * 1.35));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.name = "vệt chém";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  /** half: nửa góc quét. way: 1 quét từ phải sang trái, -1 ngược lại. roll nghiêng mặt phẳng quanh hướng chém. */
  add(at: THREE.Vector3, facing: number, { inner = 0.9, outer = 2.3, half = 1.2, roll = 0, pitch = 0, way = 1, life = 0.26, color = "#ffffff" as THREE.ColorRepresentation, delay = 0 }) {
    const i = this.next = (this.next + 1) % this.count;
    this.mesh.setMatrixAt(i, this.matrix.compose(at, this.turn.setFromEuler(this.angles.set(pitch, facing, roll, "YXZ")), this.one));
    this.info.setXY(i, vfxTime.value + delay, life);
    this.shape.setXYZW(i, half, inner, outer, way);
    tint.set(color).toArray(this.color.array, i * 3);
    this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = this.shape.needsUpdate = this.color.needsUpdate = true;
    this.busyUntil = Math.max(this.busyUntil, vfxTime.value + delay + life);
  }

  update() { this.mesh.visible = vfxTime.value <= this.busyUntil; }
}

/** puff: cụm khói. spark: đốm sáng. shard: mảnh vỡ xoay. eclipse: đĩa đen viền sáng khép dần. rainbow: vòng cung bảy màu. */
const PUFF = { puff: 0, spark: 1, shard: 2, eclipse: 3, rainbow: 4 };
export interface PuffOptions { size?: number; life?: number; gravity?: number; drag?: number; kind?: keyof typeof PUFF; color?: THREE.ColorRepresentation; delay?: number; alpha?: number }

/** Hạt: cụm khói tròn và tàn lửa. Quỹ đạo tính trên GPU, CPU chỉ ghi lúc sinh ra. */
export class Puffs {
  readonly mesh: THREE.Mesh;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly speed: THREE.InstancedBufferAttribute;
  private readonly info: THREE.InstancedBufferAttribute;
  private readonly more: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private next = 0;
  private busyUntil = 0;

  constructor(private readonly count: number) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.instanceCount = count;
    const slot = (name: string, size: number) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      geometry.setAttribute(name, attribute);
      return attribute;
    };
    this.from = slot("born", 3);
    this.speed = slot("speed", 3);
    this.info = slot("info", 3);
    this.more = slot("more", 4);
    this.color = slot("hue", 3);
    for (let i = 0; i < count; i += 1) this.info.setXYZ(i, NEVER, 1, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { vfxTime }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float vfxTime;
        attribute vec3 born; attribute vec3 speed; attribute vec3 info; attribute vec4 more; attribute vec3 hue;
        varying vec2 vAt; varying float vAge; varying vec3 vHue; varying float vSpark; varying float vAlpha;
        void main() {
          float t = vfxTime - info.x;
          vAge = t / info.y;
          vAt = position.xy;
          vHue = hue;
          vSpark = more.z;
          vAlpha = more.w;
          float drag = max(more.y, 0.01);
          vec3 p = born + speed * (1.0 - exp(-drag * t)) / drag;
          p.y -= 0.5 * more.x * t * t;
          float grow = mix(0.45, 1.0, 1.0 - pow(1.0 - clamp(vAge, 0.0, 1.0), 3.0));
          float size = info.z * (vSpark < 0.5 ? grow : vSpark < 1.5 ? 1.0 - vAge : vSpark < 2.5 ? 1.0 : min(1.0, vAge * 7.0 + 0.2));
          float spin = vSpark > 1.5 && vSpark < 2.5 ? t * 9.0 + born.x * 7.0 : 0.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          mv.xy += mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy * size;
          gl_Position = vAge < 0.0 || vAge > 1.0 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying float vAge; varying vec3 vHue; varying float vSpark; varying float vAlpha;
        void main() {
          float r = length(vAt);
          if (vSpark > 1.5) {
            float gone = 1.0 - smoothstep(0.75, 1.0, vAge), alpha = 1.0;
            vec3 color = vHue;
            if (vSpark < 2.5) {
              // Mảnh vỡ: tam giác lệch, nửa sáng nửa tối
              if (vAt.y < -0.6 || vAt.y > 0.9 - abs(vAt.x - 0.2) * 1.8) discard;
              color *= vAt.x > 0.1 ? 0.72 : 1.05;
            } else if (vSpark < 3.5) {
              // Mặt trời bị che: đĩa đen trượt vào giữa vầng sáng, viền mỏng dần rồi lóe
              float shut = smoothstep(0.0, 0.7, vAge), disc = length(vAt - vec2(0.55 * (1.0 - shut), 0.3 * (1.0 - shut)));
              float rays = 0.66 + 0.1 * sin(atan(vAt.y, vAt.x) * 12.0) * step(0.6, shut);
              if (disc < 0.5) color = vec3(0.045, 0.03, 0.09);
              else if (r < 0.56) color = vec3(1.0, 0.97, 0.82);
              else { alpha = r < rays ? 0.75 : 0.35 * (1.0 - smoothstep(rays, 1.0, r)); }
            } else {
              // Cầu vồng: mọc từ chân bên trái sang bên phải
              float band = (r - 0.66) / 0.3, along = atan(vAt.y, -vAt.x) / 3.14159;
              if (vAt.y < 0.0 || band < 0.0 || band > 1.0 || along > vAge * 3.0) discard;
              float step6 = floor(band * 6.0);
              color = step6 < 1.0 ? vec3(0.45, 0.32, 0.9) : step6 < 2.0 ? vec3(0.2, 0.5, 0.95) : step6 < 3.0 ? vec3(0.25, 0.75, 0.38) : step6 < 4.0 ? vec3(1.0, 0.82, 0.25) : step6 < 5.0 ? vec3(1.0, 0.5, 0.18) : vec3(0.95, 0.24, 0.24);
              alpha = 0.85 * smoothstep(0.0, 0.18, vAt.y);
            }
            gl_FragColor = vec4(color, vAlpha * alpha * gone);
            #include <colorspace_fragment>
            return;
          }
          // Khói bị ăn mòn dần từ một phía, nên tan thành mảnh chứ không chỉ mờ đi
          float bite = smoothstep(0.25, 1.0, vAge);
          float hole = length(vAt - vec2(0.35, 0.45)) ;
          float shape = vSpark > 0.5 ? step(r, 1.0) : step(r, 1.0) * step(bite * 1.75, hole + 0.02);
          if (shape < 0.5) discard;
          float shade = vSpark > 0.5 ? 1.0 : mix(0.8, 1.0, step(-0.15, dot(vAt, vec2(-0.45, 0.75))));
          vec3 color = vSpark > 0.5 ? mix(vHue, vec3(1.0, 0.98, 0.9), step(r, 0.45)) : vHue * shade;
          gl_FragColor = vec4(color, vAlpha * (vSpark > 0.5 ? 1.0 : 1.0 - smoothstep(0.7, 1.0, vAge)));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = "khói và tàn lửa";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }

  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, { size = 0.3, life = 0.6, gravity = 0, drag = 2, kind = "puff", color = "#ffffff", delay = 0, alpha = 1 }: PuffOptions = {}) {
    const i = this.next = (this.next + 1) % this.count;
    this.from.setXYZ(i, x, y, z);
    this.speed.setXYZ(i, vx, vy, vz);
    this.info.setXYZ(i, vfxTime.value + delay, life, size);
    this.more.setXYZW(i, gravity, drag, PUFF[kind], alpha);
    tint.set(color).toArray(this.color.array, i * 3);
    this.from.needsUpdate = this.speed.needsUpdate = this.info.needsUpdate = this.more.needsUpdate = this.color.needsUpdate = true;
    this.busyUntil = Math.max(this.busyUntil, vfxTime.value + delay + life);
  }

  update() { this.mesh.visible = vfxTime.value <= this.busyUntil; }
}

/** Gờ sáng dựng đứng chạy theo sóng chuông: cho thấy phải nhảy cao chừng nào. */
export class WaveWalls {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();

  constructor(count: number, low = "#ffce7c", high = "#fff9dd") {
    const material = new THREE.ShaderMaterial({
      uniforms: { low: { value: new THREE.Color(low) }, high: { value: new THREE.Color(high) } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying float vHigh; varying float vAround;
        void main() { vHigh = position.y; vAround = atan(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 low; uniform vec3 high;
        varying float vHigh; varying float vAround;
        void main() {
          float top = 0.82 + 0.12 * sin(vAround * 24.0) + 0.06 * sin(vAround * 41.0 + 2.0);
          if (vHigh > top) discard;
          float rim = step(top - 0.14, vHigh);
          gl_FragColor = vec4(mix(low, high, max(rim, 1.0 - vHigh * 2.2)), rim > 0.5 ? 0.95 : 0.62 - vHigh * 0.3);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), material, count);
    this.mesh.name = "sóng chuông";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.count = 0;
  }
  set(index: number, at: THREE.Vector3, radius: number, height: number) { this.mesh.setMatrixAt(index, this.matrix.makeScale(radius, height, radius).setPosition(at)); }
  end(count: number) {
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
