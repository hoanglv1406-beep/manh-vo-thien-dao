import * as THREE from "three";
import type { Hero } from "../player/HeroRig";
import { LOOK_OF_WORLD as LOOK } from "../data/world";

const SIZE = 144;

export const createPicture = () => {
  const picture = document.createElement("canvas");
  picture.width = picture.height = SIZE;
  return picture;
};

/** Chân dung mọi người, chép được ra nhiều chỗ. Vẽ lại một lần thì mọi chỗ đều mới theo. */
export class Faces {
  private readonly shown = new Map<HTMLCanvasElement, string>();
  constructor(private readonly heroes: readonly { id: string; hero: Hero; back: string; picture: HTMLCanvasElement }[]) {}
  canvas() { return createPicture(); }
  /** Hiện mặt của id lên canvas này, từ giờ cho tới khi đổi sang người khác. */
  put(canvas: HTMLCanvasElement, id: string) {
    if (this.shown.get(canvas) === id) return;
    this.shown.set(canvas, id);
    this.copy(canvas, id);
  }
  /** Gọi ngay trước một khung hình. */
  paint(renderer: THREE.WebGLRenderer) {
    drawPortraits(renderer, this.heroes);
    for (const [canvas, id] of this.shown) this.copy(canvas, id);
  }
  private copy(canvas: HTMLCanvasElement, id: string) {
    const source = this.heroes.find(hero => hero.id === id);
    if (source) canvas.getContext("2d")!.drawImage(source.picture, 0, 0);
  }
}

/**
 * Chân dung vẽ từ chính model, nên luôn khớp với nhân vật. Mượn canvas của game ở cỡ nhỏ rồi trả lại,
 * nên phải gọi ngay trước một khung hình. Gọi lại khi trình duyệt vừa mất rồi phục hồi WebGL.
 */
function drawPortraits(renderer: THREE.WebGLRenderer, heroes: readonly { hero: Hero; back: string; picture: HTMLCanvasElement }[]) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 10), sun = new THREE.DirectionalLight(LOOK.sunColor, LOOK.sunPower), head = new THREE.Vector3();
  sun.position.set(1.2, 2, 2.4);
  scene.add(sun, new THREE.HemisphereLight(LOOK.skyLight, LOOK.groundLight, LOOK.ambientPower));
  const ratio = renderer.getPixelRatio(), size = renderer.getSize(new THREE.Vector2()), shadows = renderer.shadowMap.enabled;
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.shadowMap.enabled = false;
  for (const { hero, back, picture } of heroes) {
    const { group } = hero, { parent, visible } = group, at = group.position.clone(), turn = group.quaternion.clone();
    scene.background = new THREE.Color(back);
    scene.add(group);
    group.visible = true;
    group.position.set(0, 0, 0);
    group.quaternion.identity();
    group.updateMatrixWorld(true);
    hero.joints.head.getWorldPosition(head);
    camera.position.set(head.x + 0.42, head.y + 0.26, head.z + 1.5);
    camera.lookAt(head.x, head.y + 0.19, head.z);
    renderer.render(scene, camera);
    // Phải chép ngay trong cùng lượt vẽ, sau đó trình duyệt xóa vùng nhớ của canvas.
    picture.getContext("2d")!.drawImage(renderer.domElement, 0, 0);
    if (parent) parent.add(group); else scene.remove(group);
    group.visible = visible;
    group.position.copy(at);
    group.quaternion.copy(turn);
  }
  renderer.shadowMap.enabled = shadows;
  renderer.setPixelRatio(ratio);
  renderer.setSize(size.x, size.y, false);
}
