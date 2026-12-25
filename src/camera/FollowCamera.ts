import * as THREE from "three";
import { angleDelta, smooth } from "../core/random";
import { CAMERA } from "../data/camera";
import { settings } from "../settings/settings";
import type { CollisionWorld } from "../world/Collision";

const CORNERS = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

/** Camera góc nhìn thứ ba. Không nằm sau vật cản, không giật khi lách ra. */
export class FollowCamera {
  /** Góc ngang. Truyền vào PlayerController.step để "tới trước" là đi ra xa người xem. */
  angle = 0;
  tilt: number = CAMERA.startTilt;
  /** Khoảng cách thật hiện tại tới đầu Lam. */
  distance: number = CAMERA.distance;
  readonly pivot = new THREE.Vector3();

  /** Góc mà người chơi đã xoay tới. angle và tilt đuổi theo, nhanh chậm tùy độ mượt trong Cài đặt. */
  private wishAngle = 0;
  private wishTilt: number = CAMERA.startTilt;
  private reach: number = CAMERA.distance;
  private widen = 0;
  private shaking = 0;
  /** 0 là sau lưng, 1 là đã lên vai để ngắm. */
  private shoulder = 0;
  /** Lúc ngắm thì ngẩng lên chừng này so với góc đang nhìn, để tâm ngắm không chỉ xuống đất. Thôi ngắm thì trả lại. */
  private raise = 0;
  /** Camera còn cách chỗ mới chừng này sau cú dịch chuyển. */
  private readonly behindBy = new THREE.Vector3();
  private time = 0;
  private height = 0;
  private fresh = true;
  private readonly back = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly above = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly from = new THREE.Vector3();

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly world: CollisionWorld) {}

  /** Đứng ngay sau lưng, dùng khi bắt đầu hoặc hồi sinh. */
  behind(facing: number) {
    this.angle = this.wishAngle = facing + Math.PI;
    this.tilt = this.wishTilt = CAMERA.startTilt;
    this.fresh = true;
    this.shoulder = 0;
    this.behindBy.setScalar(0);
  }

  /** Người chơi vừa dịch chuyển: bám theo mượt thay vì nhảy tới. */
  slide(from: THREE.Vector3, to: THREE.Vector3) { this.behindBy.add(from).sub(to); }

  /** Rung nhẹ. power từ 0 tới 1. Không làm gì nếu người chơi đã tắt rung. */
  shake(power: number) {
    if (settings.value.graphics.shake) this.shaking = Math.max(this.shaking, Math.min(1, power));
  }

  /** Độ rõ của Lam: 1 là bình thường, 0 là camera đã sát mặt. */
  get bodyOpacity() {
    return THREE.MathUtils.smoothstep(this.distance, CAMERA.fadeEnd, CAMERA.fadeStart);
  }

  /** target: mục tiêu đang khóa. Camera tự xoay để nhân vật đứng giữa nó và người xem. aiming: đang giương cung. */
  update(dt: number, feet: THREE.Vector3, look: { x: number; y: number }, gliding: boolean, target: THREE.Vector3 | null = null, aiming = false) {
    const { controls, graphics } = settings.value, { camera } = this;
    this.wishAngle -= look.x;
    this.wishTilt = THREE.MathUtils.clamp(this.wishTilt + look.y, CAMERA.minTilt, CAMERA.maxTilt);
    if (target) {
      const x = feet.x - target.x, z = feet.z - target.z;
      // Sát quá thì góc tới mục tiêu quay loạn, nên bám chậm lại.
      this.wishAngle += angleDelta(this.wishAngle, Math.atan2(x, z)) * smooth(CAMERA.lockRate * Math.min(1, Math.hypot(x, z) / 2.5), dt);
    }
    // look là quãng đường nên cộng thẳng. Chỉ phần đuổi theo mới tính theo thời gian, và không làm mất quãng đường nào.
    const follow = controls.smoothing > 0 ? smooth(1 / (controls.smoothing * CAMERA.smoothTime), dt) : 1;
    this.angle += (this.wishAngle - this.angle) * follow;
    this.tilt += (this.wishTilt - this.tilt) * follow;

    if (aiming && this.shoulder === 0) this.raise = Math.max(0, this.tilt - CAMERA.aim.tilt);
    this.shoulder += ((aiming ? 1 : 0) - this.shoulder) * smooth(CAMERA.aim.rate, dt);
    if (!aiming && this.shoulder < 0.002) this.shoulder = 0;
    this.behindBy.multiplyScalar(1 - smooth(CAMERA.catchRate, dt));
    if (this.behindBy.lengthSq() < 1e-4) this.behindBy.setScalar(0);
    this.widen += ((aiming ? CAMERA.aim.narrow : gliding ? CAMERA.glideWiden : 0) - this.widen) * smooth(aiming || this.shoulder > 0 ? CAMERA.aim.rate : CAMERA.fovRate, dt);
    if (Math.abs(camera.fov - graphics.fov - this.widen) > 0.01) {
      camera.fov = graphics.fov + this.widen;
      camera.updateProjectionMatrix();
    }

    // Ngang thì bám sát vị trí đã nội suy. Chỉ chiều cao được làm mềm, để bước bậc không xóc.
    if (this.fresh) this.height = feet.y;
    this.height += (feet.y - this.height) * smooth(CAMERA.heightRate, dt);
    this.height = THREE.MathUtils.clamp(this.height, feet.y - CAMERA.maxHeightLag, feet.y + CAMERA.maxHeightLag);
    this.pivot.set(feet.x, feet.y + CAMERA.eyeHeight, feet.z).add(this.behindBy);
    if (this.shoulder > 0) this.leanOut();

    const tilt = Math.max(CAMERA.minTilt, this.tilt - this.raise * this.shoulder);
    this.back.set(
      Math.sin(this.angle) * Math.cos(tilt),
      Math.sin(tilt),
      Math.cos(this.angle) * Math.cos(tilt),
    );
    if (this.fresh) this.reach = controls.distance;
    this.reach += (controls.distance - this.reach) * smooth(CAMERA.zoomRate, dt);
    const wish = THREE.MathUtils.lerp(this.reach * (camera.aspect < 0.8 ? CAMERA.portraitScale : 1), CAMERA.aim.distance, this.shoulder);
    const lag = this.height - feet.y;
    const free = this.freeDistance(wish, lag);
    if (this.fresh || free < this.distance) this.distance = free;
    else this.distance += (free - this.distance) * smooth(CAMERA.releaseRate, dt);
    this.fresh = false;

    // Độ trễ chiều cao nhỏ dần khi camera sát người, để nó không đẩy camera vào trần hay sàn.
    this.spot(this.distance, lag, camera.position);
    this.aim.copy(camera.position).sub(this.back);
    camera.lookAt(this.aim);

    if (this.shaking > 0 && graphics.shake) {
      // Chỉ xoay chứ không dời chỗ, nên rung không đẩy camera vào tường.
      this.time += dt;
      const turn = CAMERA.shake.angle * this.shaking ** 2, t = this.time * CAMERA.shake.speed;
      camera.rotateX(Math.sin(t) * turn);
      camera.rotateZ(Math.sin(t * 0.83 + 1.7) * turn);
      this.shaking = Math.max(0, this.shaking - CAMERA.shake.decay * dt);
    } else this.shaking = 0;
  }

  /** Dời điểm nhìn sang vai phải, dừng lại trước tường. */
  private leanOut() {
    const { side, up } = CAMERA.aim;
    this.pivot.y += up * this.shoulder;
    this.right.set(Math.cos(this.angle), 0, -Math.sin(this.angle));
    const wall = this.world.sightRay(this.pivot, this.right, side + CAMERA.wallMargin);
    this.pivot.addScaledVector(this.right, Math.min(side, wall < 0 ? side : Math.max(0, wall - CAMERA.wallMargin)) * this.shoulder);
  }

  private spot(distance: number, lag: number, out: THREE.Vector3) {
    out.copy(this.pivot).addScaledVector(this.back, distance);
    out.y += lag * Math.min(1, distance / CAMERA.distance);
    return out;
  }

  /**
   * Khoảng trống từ đầu Lam ra sau: 5 tia song song, một ở tâm và bốn ở góc khung nhìn.
   * Phải song song: nếu chụm về một điểm thì khi camera sát người, góc hình vẫn cắt vào tường.
   */
  private freeDistance(wish: number, lag: number): number {
    const { camera } = this;
    const nearY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.near;
    const halfY = nearY + CAMERA.cornerMargin;
    const halfX = nearY * camera.aspect + CAMERA.cornerMargin;
    this.right.set(Math.cos(this.angle), 0, -Math.sin(this.angle));
    this.above.crossVectors(this.back, this.right);

    const line = this.spot(wish, lag, this.aim).sub(this.pivot);
    const length = line.length();
    line.divideScalar(length);
    let free = wish;
    for (const [x, y] of CORNERS) {
      this.from.copy(this.pivot).addScaledVector(this.right, x * halfX).addScaledVector(this.above, y * halfY);
      const hit = this.world.sightRay(this.from, line, length + CAMERA.wallMargin);
      if (hit >= 0) free = Math.min(free, ((hit - CAMERA.wallMargin) / length) * wish);
    }
    return Math.max(CAMERA.minDistance, free);
  }
}
