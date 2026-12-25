import * as THREE from "three";
import { BULL_DUEL, FLOOD } from "../data/bull";
import { LOOK_OF_WORLD as LOOK } from "../data/world";
import { windTime } from "../world/toon";

/** Bán kính vũng bùn trâu nằm lúc chưa ngập, và lúc ngập kín sân. */
const POOL = 5.2, FULL = 17.6;

/** Mặt bùn trong đầm: một tấm tròn, loang rộng và dâng lên khi ngập, hóa thành nước trong khi trâu tỉnh. */
export function createMire() {
  const c = (hex: string) => ({ value: new THREE.Color(hex) });
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), windTime, reach: { value: POOL }, high: { value: 0 }, clean: { value: 0 }, mud: c("#5b4031"), mudLight: c("#8a6547"), mudDark: c("#3f2b24"), top: c(LOOK.skyTop), horizon: c(LOOK.skyHorizon), shallow: c("#7fb9ae") };
  const shape = new THREE.RingGeometry(0.01, FULL, 56, 7).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, uniforms,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float high;
      varying vec3 vAt; varying vec2 vFlat;
      void main() {
        vec3 at = position;
        // Mép ngoài hạ xuống chìm vào đất, để không lộ cạnh ở lối vào
        at.y += 0.03 + high * (1.0 - smoothstep(15.2, 17.5, length(position.xz))) - 0.06 * step(17.5, length(position.xz));
        vFlat = position.xz;
        vec4 world = modelMatrix * vec4(at, 1.0);
        vAt = world.xyz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float windTime; uniform float reach; uniform float clean; uniform vec3 mud; uniform vec3 mudLight; uniform vec3 mudDark; uniform vec3 top; uniform vec3 horizon; uniform vec3 shallow;
      varying vec3 vAt; varying vec2 vFlat;
      void main() {
        float r = length(vFlat), a = atan(vFlat.x, vFlat.y);
        float edge = reach + 0.32 * sin(a * 5.0 + 1.0) + 0.2 * sin(a * 9.0 + windTime * 0.6) + 0.1 * sin(a * 17.0);
        if (r > edge) discard;
        // Bùn: vân cuộn chậm, vài mảng sáng tối tách bạch
        vec2 p = vFlat * 0.55;
        p += 0.7 * vec2(sin(p.y * 1.7 + windTime * 0.35), cos(p.x * 1.5 - windTime * 0.3));
        float curl = sin(p.x * 2.1 + sin(p.y * 1.9 + windTime * 0.25)) * sin(p.y * 2.4 + sin(p.x * 1.3));
        vec3 dirt = mix(mud, mudLight, smoothstep(0.42, 0.47, curl) * 0.75);
        dirt = mix(dirt, mudDark, smoothstep(0.4, 0.45, -curl) * 0.7);
        // Nước trong: soi trời như ruộng
        vec3 look = normalize(vAt - cameraPosition), back = vec3(look.x, abs(look.y), look.z);
        vec3 water = mix(shallow, mix(horizon, top, pow(back.y, 0.55)), 0.4 + 0.5 * pow(1.0 - back.y, 1.7));
        water += 0.12 * smoothstep(0.86, 0.9, sin(p.x * 3.4 + sin(p.y * 2.2 + windTime * 0.7) * 1.4 + windTime * 0.5) * sin(p.y * 5.0 - windTime * 0.6));
        vec3 color = mix(dirt, water, clean);
        float rim = smoothstep(edge - 0.34, edge - 0.26, r);
        color = mix(color, mix(mudLight * 1.25, vec3(1.0), clean), rim * 0.8);
        gl_FragColor = vec4(color, mix(0.95, 0.88, clean) * (1.0 - 0.25 * rim));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  mesh.position.set(BULL_DUEL.center.x, BULL_DUEL.floor, BULL_DUEL.center.z);
  mesh.name = "mặt bùn trong đầm";
  mesh.renderOrder = 2;
  return {
    mesh,
    /** flood: 0 khô, 1 ngập. clean: 0 là bùn, 1 là nước trong. */
    update(flood: number, clean: number) {
      // Nước trong thì đầm rộng thêm một chút, còn chỗ khô quanh bờ.
      const pool = POOL + clean * 3.2;
      uniforms.reach.value = pool + (FULL + 0.6 - pool) * THREE.MathUtils.smoothstep(flood, 0, 0.5);
      uniforms.high.value = flood * FLOOD.depth;
      uniforms.clean.value = clean;
    },
  };
}
