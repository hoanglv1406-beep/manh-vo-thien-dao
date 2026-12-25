import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "../core/random";
import { CLOUDS, COLORS, FAR_ISLETS, LOOK_OF_WORLD as LOOK } from "../data/world";
import { settings } from "../settings/settings";
import { paint } from "./Batch";
import { groundHeight, insideRim, islandGeometry } from "./Island";
import { paintedMaterial, toon } from "./toon";

/** Vòm trời, mây trôi, biển mây bên dưới và các đảo xa. Không có va chạm. */
export function createSky() {
  const group = new THREE.Group();
  group.name = "bầu trời";
  const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(LOOK.skyTop) }, horizon: { value: new THREE.Color(LOOK.skyHorizon) },
      below: { value: new THREE.Color(LOOK.skyBelow) }, toSun: { value: new THREE.Vector3(...LOOK.sunFrom).normalize() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 below; uniform vec3 toSun; varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = mix(horizon, top, pow(clamp(dir.y, 0.0, 1.0), 0.55));
        color = mix(color, below, smoothstep(0.0, -0.25, dir.y));
        float sun = dot(dir, toSun);
        color = mix(color, vec3(1.0, 0.98, 0.88), smoothstep(0.9972, 0.9978, sun));
        color += vec3(0.16, 0.12, 0.04) * pow(max(sun, 0.0), 24.0);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  // Vẽ sau cùng: phần trời bị nhà và cây che thì khỏi tô.
  dome.renderOrder = 2;
  dome.frustumCulled = false;
  group.add(dome);

  const random = seeded(CLOUDS.seed), puffs: THREE.BufferGeometry[] = [];
  for (const [x, y, z, r] of [[0, 0, 0, 1], [1.05, -0.12, 0.1, 0.72], [-1.1, -0.1, -0.05, 0.78], [0.45, 0.25, -0.35, 0.7], [-0.45, 0.18, 0.4, 0.66], [1.8, -0.28, 0, 0.42], [-1.85, -0.26, 0.1, 0.46]]) {
    puffs.push(new THREE.IcosahedronGeometry(r, 1).scale(1, 0.62, 0.9).translate(x, y, z).deleteAttribute("uv"));
  }
  const clouds = new THREE.InstancedMesh(mergeGeometries(puffs), toon({ color: COLORS.cloud, emissive: "#9fb8bd", emissiveIntensity: 0.55 }), CLOUDS.below + CLOUDS.above);
  const drifts: { matrix: THREE.Matrix4; ball: THREE.Sphere }[] = [];
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < clouds.count; i += 1) {
    const low = i < CLOUDS.below, angle = random() * Math.PI * 2;
    const far = low ? 60 + random() * 230 : 110 + random() * 190, size = low ? 11 + random() * 17 : 7 + random() * 10;
    matrix.compose(
      new THREE.Vector3(Math.cos(angle) * far, low ? -62 - random() * 26 : 38 + random() * 45, Math.sin(angle) * far),
      turn.setFromAxisAngle(up, random() * Math.PI * 2), new THREE.Vector3(size, size * (low ? 0.6 : 0.75), size));
    drifts.push({ matrix: matrix.clone(), ball: new THREE.Sphere(new THREE.Vector3().setFromMatrixPosition(matrix), size * 2.4) });
  }
  clouds.frustumCulled = false;
  group.add(clouds);

  // Xếp từ gần ra xa: tầm nhìn ngắn thì chỉ vẽ phần đầu, khỏi vẽ đảo đã chìm hẳn trong sương.
  const far: THREE.BufferGeometry[] = [], ends: { away: number; vertices: number }[] = [];
  const distance = (spec: { x: number; z: number; radius: number }) => Math.hypot(spec.x, spec.z) - spec.radius;
  for (const spec of [...FAR_ISLETS].sort((a, b) => distance(a) - distance(b))) {
    const { top, under } = islandGeometry(spec);
    far.push(paint(top, COLORS.grass[1]), under);
    for (let i = 0; i < 9; i += 1) {
      const angle = random() * Math.PI * 2, out = random() * spec.radius * 0.8, x = spec.x + Math.cos(angle) * out, z = spec.z + Math.sin(angle) * out;
      if (insideRim(spec, x, z) < 1) continue;
      const tall = 4 + random() * 4;
      far.push(paint(new THREE.IcosahedronGeometry(tall * 0.45, 1).translate(x, groundHeight(spec, x, z) + tall * 0.55, z), COLORS.leaves[i % 3]));
    }
    ends.push({ away: distance(spec), vertices: far.reduce((sum, part) => sum + part.getAttribute("position").count, 0) });
  }
  const islets = new THREE.Mesh(mergeGeometries(far), paintedMaterial);
  islets.name = "đảo xa";
  // Đảo xếp theo khoảng cách tới tâm bản đồ, nên cộng thêm chừng nào người chơi ra xa tâm chừng ấy.
  let roam = 80;
  const range = () => {
    const seen = ends.filter(({ away }) => away < LOOK.fogFar * settings.value.graphics.view + roam);
    islets.geometry.setDrawRange(0, seen.at(-1)?.vertices ?? 0);
  };
  settings.watch(range);
  group.add(islets);

  const frustum = new THREE.Frustum(), sight = new THREE.Matrix4(), ball = new THREE.Sphere();
  return {
    group,
    /** Gọi sau khi camera đã ở vị trí mới. */
    update(time: number, camera: THREE.PerspectiveCamera) {
      dome.position.copy(camera.position);
      // Sang vùng khác thì mây dời theo từng bước dài, lúc đó đám cũ đã chìm trong sương.
      const { x, z } = camera.position, out = Math.max(80, Math.ceil(Math.hypot(x, z) / 40) * 40);
      if (out !== roam) { roam = out; range(); }
      if (Math.hypot(x - clouds.position.x, z - clouds.position.z) > 240) clouds.position.set(Math.round(x / 80) * 80, 0, Math.round(z / 80) * 80);
      clouds.rotation.y = time * CLOUDS.spin;
      clouds.updateMatrixWorld();
      // Mây chiếm nhiều tam giác mà phần lớn ở sau lưng: chỉ gửi những đám trong khung nhìn.
      frustum.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      clouds.count = 0;
      for (const drift of drifts) if (frustum.intersectsSphere(ball.copy(drift.ball).applyMatrix4(clouds.matrixWorld))) clouds.setMatrixAt(clouds.count++, drift.matrix);
      clouds.instanceMatrix.needsUpdate = true;
    },
  };
}
