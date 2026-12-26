import * as THREE from "three";
import { WAKES } from "../../data/scenery";

const NEVER = -1000;

/** Vòng gợn trên mặt nước, loang ra rồi tan. Dựng sẵn một nhóm, lúc chơi chỉ ghi số; không ai lội thì không tốn lệnh vẽ nào. */
export class Wakes {
  readonly mesh: THREE.Mesh;
  private readonly born: THREE.InstancedBufferAttribute;
  private readonly info: THREE.InstancedBufferAttribute;
  private readonly clock = { value: 0 };
  private next = 0;
  private busyUntil = NEVER;

  constructor(private readonly count = WAKES.count) {
    const shape = new THREE.InstancedBufferGeometry(), slot = (name: string) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      shape.setAttribute(name, attribute);
      return attribute;
    };
    shape.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3));
    shape.setIndex([0, 1, 2, 0, 2, 3]);
    shape.instanceCount = count;
    this.born = slot("born");
    this.info = slot("info");
    for (let i = 0; i < count; i += 1) this.info.setXYZ(i, NEVER, 1, 0);
    this.mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
      uniforms: { clock: this.clock }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float clock;
        attribute vec3 born; attribute vec3 info;
        varying vec2 vAt; varying float vAge; varying float vBold;
        void main() {
          vAge = (clock - info.x) / info.y;
          vAt = position.xz;
          vBold = min(1.0, info.z);
          vec3 at = born + position * info.z;
          gl_Position = vAge < 0.0 || vAge > 1.0 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(at, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying float vAge; varying float vBold;
        void main() {
          float r = length(vAt), grow = 1.0 - (1.0 - vAge) * (1.0 - vAge), thick = 0.018 + 0.035 * (1.0 - vAge), soft = fwidth(r) + 0.004;
          // Hai vòng nối nhau, vòng sau nhỏ và mờ hơn
          float first = 1.0 - smoothstep(thick - soft, thick + soft, abs(r - grow * 0.9));
          float second = 1.0 - smoothstep(thick * 0.7 - soft, thick * 0.7 + soft, abs(r - grow * 0.55));
          float alpha = max(first, second * 0.6) * (1.0 - vAge) * (0.45 + 0.25 * vBold);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(0.93, 1.0, 0.99, alpha);
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = "gợn nước";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
  }

  /** size: bán kính lúc loang hết, mét. */
  add(x: number, y: number, z: number, size: number, life = WAKES.life) {
    const i = this.next = (this.next + 1) % this.count;
    this.born.setXYZ(i, x, y + 0.02, z);
    this.info.setXYZ(i, this.clock.value, life, size);
    this.born.needsUpdate = this.info.needsUpdate = true;
    this.busyUntil = Math.max(this.busyUntil, this.clock.value + life);
  }

  update(dt: number) {
    this.clock.value += dt;
    this.mesh.visible = this.clock.value <= this.busyUntil;
  }
}

interface Walker { x: number; z: number; moved: number; still: number; pace: number; wet: boolean }
export interface WadeNews { ring: number; /** Tốc độ đang lội, m/s. */ pace: number; /** Vừa bước hoặc nhảy xuống nước. */ entered: boolean }

/** Ai đang lội, đi được bao xa: tính ra lúc nào thì thêm một vòng gợn. Không đụng hình nên thử được trong Node. */
export class Wading {
  private readonly walkers = new Map<object, Walker>();
  private readonly news: WadeNews = { ring: 0, pace: 0, entered: false };

  /** wet: bàn chân đang ở trong nước. Trả về null khi không lội. */
  step(who: object, x: number, z: number, wet: boolean, dt: number): WadeNews | null {
    const last = this.walkers.get(who);
    if (!last) { this.walkers.set(who, { x, z, moved: 0, still: 0, pace: 0, wet }); return null; }
    const away = Math.hypot(x - last.x, z - last.z), jump = away > 3, before = last.wet, { news } = this;
    last.x = x; last.z = z; last.wet = wet;
    if (!wet || jump || dt <= 0) { last.moved = last.still = 0; last.pace = 0; return null; }
    last.pace += (away / dt - last.pace) * Math.min(1, dt * 12);
    last.moved += away;
    last.still += dt;
    news.pace = last.pace;
    news.entered = !before;
    news.ring = 0;
    if (!before || last.moved > WAKES.stride || last.still > WAKES.rest) {
      news.ring = last.moved > WAKES.stride || !before ? Math.min(1.1, 0.7 + last.pace * 0.065) : 0.6;
      last.moved = last.still = 0;
    }
    return news;
  }

  forget(alive: (who: object) => boolean) { for (const who of this.walkers.keys()) if (!alive(who)) this.walkers.delete(who); }
}
