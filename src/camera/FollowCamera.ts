import * as THREE from "three";
import { smooth } from "../core/random";
import { CAMERA } from "../data/camera";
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
    this.angle = facing + Math.PI;
    this.tilt = CAMERA.startTilt;
    this.fresh = true;
  }

  /** Độ rõ của Lam: 1 là bình thường, 0 là camera đã sát mặt. */
  get bodyOpacity() {
    return THREE.MathUtils.smoothstep(this.distance, CAMERA.fadeEnd, CAMERA.fadeStart);
  }

  update(dt: number, feet: THREE.Vector3, look: { x: number; y: number }, gliding: boolean) {
    this.angle -= look.x;
    this.tilt = THREE.MathUtils.clamp(this.tilt + look.y, CAMERA.minTilt, CAMERA.maxTilt);

    const { camera } = this;
    const fov = gliding ? CAMERA.glideFov : CAMERA.fov;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * smooth(CAMERA.fovRate, dt);
      camera.updateProjectionMatrix();
    }

    // Ngang thì bám sát vị trí đã nội suy. Chỉ chiều cao được làm mềm, để bước bậc không xóc.
    if (this.fresh) this.height = feet.y;
    this.height += (feet.y - this.height) * smooth(CAMERA.heightRate, dt);
    this.height = THREE.MathUtils.clamp(this.height, feet.y - CAMERA.maxHeightLag, feet.y + CAMERA.maxHeightLag);
    this.pivot.set(feet.x, feet.y + CAMERA.eyeHeight, feet.z);

    this.back.set(
      Math.sin(this.angle) * Math.cos(this.tilt),
      Math.sin(this.tilt),
      Math.cos(this.angle) * Math.cos(this.tilt),
    );
    const wish = CAMERA.distance * (camera.aspect < 0.8 ? CAMERA.portraitScale : 1);
    const lag = this.height - feet.y;
    const free = this.freeDistance(wish, lag);
    if (this.fresh || free < this.distance) this.distance = free;
    else this.distance += (free - this.distance) * smooth(CAMERA.releaseRate, dt);
    this.fresh = false;

    // Độ trễ chiều cao nhỏ dần khi camera sát người, để nó không đẩy camera vào trần hay sàn.
    this.spot(this.distance, lag, camera.position);
    this.aim.copy(camera.position).sub(this.back);
    camera.lookAt(this.aim);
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
