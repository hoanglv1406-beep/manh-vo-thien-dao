import * as THREE from "three";
import { CAMERA } from "../data/camera";
import { SHADOW_SIZES } from "../data/look";
import { LOOK_OF_WORLD as LOOK } from "../data/world";
import { settings } from "../settings/settings";
import { shadowAcross, shadowAlong, toSun } from "../world/Shadows";

export const STEP = 1 / 60;

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
  /** Luật chơi: luôn chạy đúng 1/60 giây một bước. */
  onStep(step: (dt: number) => void): void;
  /** Hình ảnh: một lần mỗi khung hình. alpha là phần lẻ giữa hai bước luật, dùng để nội suy. */
  onFrame(frame: (dt: number, alpha: number) => void): void;
  /** Giữ vùng bóng đổ quanh một điểm. */
  focus(point: THREE.Vector3): void;
  start(): void;
  setPaused(value: boolean): void;
  readonly paused: boolean;
  /** Tốc độ thời gian, 1 là bình thường. */
  rate: number;
}

export function createStage(parent: HTMLElement): Stage {
  const canvas = document.createElement("canvas");
  canvas.className = "game-canvas";
  canvas.tabIndex = 0;
  parent.append(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const fog = scene.fog = new THREE.Fog(LOOK.fogColor, LOOK.fogNear, LOOK.fogFar);
  scene.add(new THREE.HemisphereLight(LOOK.skyLight, LOOK.groundLight, LOOK.ambientPower));

  const sun = new THREE.DirectionalLight(LOOK.sunColor, LOOK.sunPower);
  const reach = LOOK.shadowRadius;
  sun.castShadow = true;
  sun.shadow.mapSize.set(LOOK.shadowMap, LOOK.shadowMap);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 170 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.09;
  scene.add(sun, sun.target);

  let pixel = (reach * 2) / LOOK.shadowMap;
  // Dời theo từng điểm ảnh bóng trọn vẹn, nếu không mép bóng sẽ bò khi nhân vật chạy.
  const whole = (value: number) => Math.round(value / pixel) * pixel;
  function focus(point: THREE.Vector3) {
    sun.target.position.set(0, 0, 0)
      .addScaledVector(shadowAcross, whole(point.dot(shadowAcross)))
      .addScaledVector(shadowAlong, whole(point.dot(shadowAlong)))
      .addScaledVector(toSun, point.dot(toSun));
    sun.position.copy(sun.target.position).addScaledVector(toSun, 80);
  }
  focus(new THREE.Vector3());

  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far);

  // Độ nét = độ phân giải người chơi chọn × phần tự giảm. Máy yếu thì giảm độ nét thay vì giảm tốc độ khung hình.
  const finest = Math.min(window.devicePixelRatio || 1, matchMedia("(pointer: coarse)").matches ? 1.5 : 2);
  let resolution = 0, relief = 1;
  let stale = true;
  let slow = 0;

  /** Bỏ tranh bóng cũ, Three.js tự tạo lại đúng cỡ ở khung hình sau. */
  function dropShadowMap() {
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  // Mất WebGL thì bỏ ngay: để tới sau khi phục hồi mới bỏ là xóa nhầm vùng nhớ của ngữ cảnh đã chết, trình duyệt báo lỗi.
  canvas.addEventListener("webglcontextlost", dropShadowMap);

  settings.watch(({ graphics }) => {
    fog.near = LOOK.fogNear * graphics.view;
    fog.far = LOOK.fogFar * graphics.view;
    if (graphics.resolution !== resolution) {
      resolution = graphics.resolution;
      relief = 1;
      slow = 0;
      stale = true;
    }
    sun.castShadow = graphics.shadows !== "off";
    const size = graphics.shadows === "off" ? 0 : SHADOW_SIZES[graphics.shadows];
    if (size && size !== sun.shadow.mapSize.x) {
      sun.shadow.mapSize.set(size, size);
      pixel = (reach * 2) / size;
      dropShadowMap();
    }
  });
  function resize() {
    stale = false;
    const { clientWidth: width, clientHeight: height } = parent;
    if (!width || !height) return;
    renderer.setPixelRatio(finest * resolution * relief);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => { stale = true; }).observe(parent);

  const steps: ((dt: number) => void)[] = [];
  const frames: ((dt: number, alpha: number) => void)[] = [];
  let last = 0, owed = 0, paused = false;

  function tick(now: number) {
    // Thẻ trình duyệt bị ẩn rồi mở lại không được làm game chạy bù cả phút.
    const real = Math.min((now - last) / 1000, 0.1), dt = real * stage.rate;
    last = now;
    if (dt <= 0) return;
    if (!paused) {
      owed += dt;
      while (owed >= STEP) {
        for (const step of steps) step(STEP);
        owed -= STEP;
      }
    }
    if (stale) resize();
    for (const frame of frames) frame(dt, owed / STEP);
    renderer.render(scene, camera);

    // Quá nửa số khung chậm hơn 60 FPS thì mới giảm.
    slow = real > 0.0185 ? slow + 1 : Math.max(0, slow - 1);
    const chosen = finest * resolution;
    if (slow > 90 && chosen * relief > 0.8) {
      relief = Math.max(0.8 / chosen, relief * 0.9);
      slow = 0;
      stale = true;
    }
  }

  const stage: Stage = {
    scene, camera, renderer, canvas, focus, rate: 1,
    onStep: step => { steps.push(step); },
    onFrame: frame => { frames.push(frame); },
    start() { last = performance.now(); renderer.setAnimationLoop(tick); },
    setPaused(value) { paused = value; },
    get paused() { return paused; },
  };
  return stage;
}
