import * as THREE from "three";
import { finish, type Slices } from "../../core/slices";
import { REGIONS as RULES } from "../../data/regions";
import type { CollisionLayer, CollisionWorld } from "../Collision";
import { release } from "./release";

/** Một vùng đã dựng xong. */
export interface RegionContent {
  group: THREE.Group;
  solids: CollisionLayer;
  /** eye là camera, lam là ngực nhân vật, shade là tâm vùng bóng. */
  update?(time: number, dt: number, eye: THREE.Vector3, lam: THREE.Vector3, shade: THREE.Vector3): void;
}

/** Một vùng: nằm ở đâu, và cách dựng. Khoảng cách tính trên mặt bằng, từ mép ngoài cùng của vùng. */
export interface RegionSpec {
  id: string;
  x: number; z: number; radius: number;
  /** Độ cao mặt đất, tính được cả khi vùng chưa tải. */
  ground(x: number, z: number): number;
  raise(): Slices<RegionContent>;
  /** Hình nhẹ thay cho cả vùng khi chưa tải, nhìn từ xa. */
  far?(): THREE.Object3D;
  /** Đã tải mà camera còn cách mép vùng xa hơn chừng này mét thì vẫn vẽ hình nhẹ. Không ghi thì luôn vẽ hình chi tiết. */
  detail?: number;
}

/** away: chưa tải. building: đang dựng. warming: đã đi lại được, hình đang gửi dần lên GPU. here: đủ cả. */
export type RegionState = "away" | "building" | "warming" | "here";
interface Slot {
  spec: RegionSpec; state: RegionState;
  slices: Slices<RegionContent> | null;
  content: RegionContent | null;
  /** Mỗi vật liệu một mesh đại diện, còn chờ biên dịch. */
  raw: THREE.Mesh[];
  /** Số lượt biên dịch chưa xong. */
  compiling: number;
  /** Mesh còn chờ gửi lên GPU. */
  waiting: THREE.Mesh[];
  /** Vừa gửi ở khung trước: bật lại việc bỏ qua khi ngoài khung nhìn. */
  sent: THREE.Mesh[];
  far: THREE.Object3D | null;
  /** Camera đang xa: vẽ hình nhẹ dù đã tải. */
  distant: boolean;
}

export interface RegionsOptions {
  world: CollisionWorld;
  /** Hình của vùng được gắn vào đây. */
  scene: THREE.Object3D;
  /** Biên dịch shader trước khi hiện, để không khựng. Không có (trong test) thì hiện luôn. */
  prepare?(mesh: THREE.Object3D): Promise<unknown>;
  now?(): number;
}

const bytes = (mesh: THREE.Mesh) => Object.values(mesh.geometry.attributes).reduce((sum, { array }) => sum + (array?.byteLength ?? 0), mesh instanceof THREE.InstancedMesh ? mesh.instanceMatrix.array.byteLength : 0);

/**
 * Tải vùng khi người chơi tới gần, gỡ khi đi xa hẳn. Hai mốc lệch nhau nên đi qua đi lại ở ranh giới không tải mãi.
 * Mỗi khung hình chỉ dựng vài mili giây. Không biết gì về luật chơi: địch, rương, nhiệm vụ sống riêng.
 */
export class Regions {
  private readonly slots: Slot[];
  private readonly now: () => number;

  constructor(specs: readonly RegionSpec[], private readonly options: RegionsOptions) {
    this.slots = specs.map(spec => ({ spec, state: "away", slices: null, content: null, raw: [], compiling: 0, waiting: [], sent: [], far: null, distant: false }));
    this.now = options.now ?? (() => performance.now());
  }

  /** Độ cao mặt đất, theo vùng gần điểm này nhất. */
  readonly ground = (x: number, z: number) => this.nearest(x, z).spec.ground(x, z);
  /** Vùng gần điểm này nhất. */
  idAt(x: number, z: number) { return this.nearest(x, z).spec.id; }
  stateOf(id: string): RegionState { return this.slot(id).state; }
  /** Vùng đã tải và camera đủ gần để vẽ chi tiết. Đồ động của vùng chỉ hiện lúc này. */
  detailed(id: string) { const { state, distant } = this.slot(id); return state === "here" && !distant; }
  contentOf(id: string) { return this.slot(id).content; }

  /** Gọi mỗi khung hình. budget: được dùng bao nhiêu mili giây. */
  update(spot: { x: number; z: number }, budget: number = RULES.budget) {
    for (const slot of this.slots) {
      const away = gap(slot.spec, spot);
      if (slot.state === "away" && away < RULES.load) this.begin(slot);
      else if (slot.state !== "away" && away > RULES.unload) this.unload(slot);
      this.showFar(slot);
    }
    const until = this.now() + budget;
    for (const slot of this.slots) {
      if (slot.state === "building") { this.build(slot, until); break; }
      if (slot.state === "warming") { this.warm(slot); break; }
    }
  }

  /** Đang đứng trong một vùng chưa có đất (hồi sinh, dịch chuyển): dựng nốt ngay, chịu khựng còn hơn rơi. */
  hold(spot: { x: number; z: number }) {
    for (const slot of this.slots) if ((slot.state === "away" || slot.state === "building") && gap(slot.spec, spot) < 0) this.finishNow(slot);
  }

  /** Dựng xong cả vùng, dùng sau màn mờ hoặc thẻ chờ. breathe: chờ một nhịp để trang kịp vẽ. */
  async arrive(id: string, breathe: () => Promise<unknown>) {
    const slot = this.slot(id);
    this.begin(slot);
    while (slot.state === "building") { this.build(slot, this.now() + RULES.hurry); await breathe(); }
    while (slot.state === "warming" && (slot.raw.length || slot.compiling)) { this.compile(slot, slot.raw.length); await breathe(); }
    this.reveal(slot);
    this.showFar(slot);
  }

  animate(time: number, dt: number, eye: THREE.Vector3, lam: THREE.Vector3, shade: THREE.Vector3) {
    for (const slot of this.slots) {
      const { content, state, spec } = slot;
      if (spec.detail !== undefined && spec.far) {
        slot.distant = gap(spec, eye) > spec.detail + (slot.distant ? -RULES.slack : RULES.slack);
        // Đang gửi dần lên GPU thì vẫn để hiện, vì lúc đó hình nhìn xa còn che ở cùng chỗ.
        if (content) content.group.visible = state !== "here" || !slot.distant;
        this.showFar(slot);
      }
      if (content?.group.visible && (state === "warming" || state === "here")) content.update?.(time, dt, eye, lam, shade);
    }
  }

  private slot(id: string) { return this.slots.find(({ spec }) => spec.id === id)!; }
  private nearest(x: number, z: number) {
    let [best] = this.slots;
    if (this.slots.length > 1) for (const slot of this.slots) if (gap(slot.spec, { x, z }) < gap(best.spec, { x, z })) best = slot;
    return best;
  }

  private begin(slot: Slot) {
    if (slot.state !== "away") return;
    slot.slices = slot.spec.raise();
    slot.state = "building";
  }

  private build(slot: Slot, until: number) {
    while (slot.slices) {
      const { done, value } = slot.slices.next();
      if (done) { this.attach(slot, value); return; }
      if (this.now() >= until) return;
    }
  }

  private finishNow(slot: Slot) {
    this.begin(slot);
    if (slot.slices) this.attach(slot, finish(slot.slices));
    this.reveal(slot);
    this.showFar(slot);
  }

  private attach(slot: Slot, content: RegionContent) {
    const { world, scene, prepare } = this.options;
    const meshes: THREE.Mesh[] = [], seen = new Set<THREE.Material>();
    world.attach(content.solids);
    content.group.traverse(object => { if ("isMesh" in object || "isLine" in object) { meshes.push(object as THREE.Mesh); object.layers.disableAll(); } });
    scene.add(content.group);
    const raw = meshes.filter(({ material }) => [material].flat().some(each => !seen.has(each) && seen.add(each)));
    Object.assign(slot, { slices: null, content, state: "warming", raw, compiling: 0, waiting: meshes });
    if (!prepare) this.reveal(slot);
  }

  /** Biên dịch count vật liệu. Dồn cả vùng vào một khung thì khựng gần 100 ms. Hỏng thì vẫn hiện, chỉ là có thể khựng một nhịp. */
  private compile(slot: Slot, count: number) {
    const { content } = slot, done = () => { if (slot.content === content) slot.compiling -= 1; };
    for (const mesh of slot.raw.splice(0, count)) {
      slot.compiling += 1;
      void this.options.prepare!(mesh).then(done, done);
    }
  }

  /** Mỗi khung gửi một ít dữ liệu lên GPU. Tắt việc bỏ qua khi ngoài khung nhìn, nếu không Three.js chưa gửi gì cả. */
  private warm(slot: Slot) {
    for (const mesh of slot.sent.splice(0)) mesh.frustumCulled = true;
    if (slot.raw.length) this.compile(slot, 1);
    if (slot.raw.length || slot.compiling) return;
    if (!slot.waiting.length) { slot.state = "here"; return; }
    for (let sent = 0, count = 0; slot.waiting.length && sent < RULES.upload && count < RULES.meshes; count += 1) {
      const mesh = slot.waiting.pop()!;
      sent += bytes(mesh);
      mesh.layers.enable(0);
      if (mesh.frustumCulled) { mesh.frustumCulled = false; slot.sent.push(mesh); }
    }
  }

  /** Hiện hết ngay. */
  private reveal(slot: Slot) {
    if (slot.state !== "warming") return;
    slot.content!.group.traverse(object => object.layers.enable(0));
    for (const mesh of slot.sent.splice(0)) mesh.frustumCulled = true;
    Object.assign(slot, { raw: [], waiting: [], state: "here" });
  }

  private unload(slot: Slot) {
    slot.slices?.return?.(undefined as never);
    if (slot.content) { this.options.world.detach(slot.content.solids); release(slot.content.group); }
    Object.assign(slot, { state: "away", slices: null, content: null, raw: [], compiling: 0, waiting: [], sent: [] });
  }

  private showFar(slot: Slot) {
    const { spec, state } = slot;
    if (!spec.far) return;
    const needed = state !== "here" || slot.distant;
    if (needed && !slot.far) this.options.scene.add(slot.far = spec.far());
    // Vùng có hai mức hình thì giữ lại để đổi qua đổi lại khỏi dựng; vùng khác thì bỏ hẳn.
    if (slot.far) slot.far.visible = needed;
    if (!needed && slot.far && spec.detail === undefined) { release(slot.far); slot.far = null; }
  }
}

const gap = ({ x, z, radius }: RegionSpec, spot: { x: number; z: number }) => Math.hypot(spot.x - x, spot.z - z) - radius;
