import * as THREE from "three";
import { LAKE, LAKES, FALLS, PADDIES, SUMMIT, TERRACE_COLORS, TERRACE_ISLAND, TIERS, type Crop } from "../../data/terraces";
import { LOOK_OF_WORLD as LOOK } from "../../data/world";
import { insideRim } from "../Island";
import { windTime } from "../toon";
import { edgeAt, rad, rimOut, spot, tierY } from "./shape";

const { dyke, foot, lip, riser, rise } = TIERS;
const FIELD: Record<Crop, number> = { none: 0, young: 0.45, green: 0.8, gold: 0.85 };

/** Dải lưới giữa hai hướng, từ khoảng cách low tới high tính theo từng hướng. */
function sheet(from: number, to: number, low: (a: number) => number, high: (a: number) => number, across: number, along: number, put: (x: number, z: number, a: number, out: number) => number) {
  const index: number[] = [];
  for (let i = 0; i <= across; i += 1) for (let j = 0; j <= along; j += 1) {
    const a = from + ((to - from) * i) / across, out = Math.min(rimOut(a) - 1, low(a) + ((high(a) - low(a)) * j) / along);
    const here = put(SUMMIT.x + Math.sin(a) * out, SUMMIT.z - Math.cos(a) * out, a, out);
    if (i === across || j === along) continue;
    // Mặt quay lên trời
    index.push(here, here + along + 1, here + 1, here + 1, here + along + 1, here + along + 2);
  }
  return index;
}

/**
 * Mọi mặt nước của vùng là một mesh: ruộng, ba hồ, dòng đổ.
 * Phản chiếu là màu trời, mây và nắng tính lại trong shader, không vẽ cảnh lần hai.
 */
export function waterMesh() {
  const points: number[] = [], index: number[] = [], kind: number[] = [], tint: number[] = [], color = new THREE.Color();
  /** pool: 0 ruộng, 1 tới 3 là hồ, 4 là dòng đổ. cover: phần mặt nước bị lúa che khi nhìn từ xa. */
  const add = (x: number, y: number, z: number, pool: number, cover: number, field: string) => {
    points.push(x, y, z);
    kind.push(pool, cover);
    color.set(field).toArray(tint, tint.length);
    return points.length / 3 - 1;
  };
  for (const { tier, from, to, crop } of PADDIES) {
    const y = tierY(tier) + TIERS.water, long = Math.ceil(((to - from) * TIERS.edges[tier]) / 120) + 1;
    index.push(...sheet(rad(from), rad(to), a => (tier === 6 ? 0 : edgeAt(tier + 1, a) + riser + foot), a => edgeAt(tier, a) - dyke, long, 1, (x, z) => add(x, y, z, 0, FIELD[crop], TERRACE_COLORS.field[crop])));
  }
  LAKES.forEach(({ tier, angle, out, wide, deep }, i) => {
    const half = wide / out, middle = rad(angle);
    index.push(...sheet(middle - half, middle + half, a => Math.max(edgeAt(tier + 1, a) + 0.05, out - deep), a => Math.min(edgeAt(tier, a) - 0.6, out + deep), 14, 5, (x, z) => add(x, tierY(tier), z, i + 1, 0, TERRACE_COLORS.deep)));
  });
  for (const { tier, angle, wide } of FALLS) {
    // Dòng đổ: một tấm rủ từ mép tầng trên xuống mặt nước tầng dưới, phồng nhẹ ra ngoài.
    const a = rad(angle), edge = edgeAt(tier, a), half = wide / 2 / edge, start = points.length / 3, parts = 4;
    const drop: [number, number][] = [[-dyke, lip * 0.5], [-0.05, lip + 0.05], [0.35, lip - 0.35], [0.66, -rise * 0.45], [0.8, -rise + 0.1]];
    for (const [off, y] of drop) for (const side of [-1, 1]) {
      const b = a + half * side * (off < 0 ? 1 : 1.12);
      add(SUMMIT.x + Math.sin(b) * (edge + off), tierY(tier) + y, SUMMIT.z - Math.cos(b) * (edge + off), 4, side * 0.5 + 0.5, "#ffffff");
    }
    for (let i = 0; i < parts; i += 1) { const at = start + i * 2; index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2); }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 2));
  shape.setAttribute("field", new THREE.Float32BufferAttribute(tint, 3));
  shape.setIndex(index);
  const levels = { value: new THREE.Vector3(...LAKES.map(({ high }) => (high ? LAKE.high : LAKE.low))) };
  const mesh = new THREE.Mesh(shape, waterMaterial(levels));
  mesh.name = "mặt nước";
  mesh.renderOrder = 1;
  shape.computeBoundingSphere();
  return { mesh, levels };
}

function waterMaterial(levels: { value: THREE.Vector3 }) {
  const c = (hex: string) => ({ value: new THREE.Color(hex) });
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), windTime, levels, toSun: { value: new THREE.Vector3(...LOOK.sunFrom).normalize() },
      top: c(LOOK.skyTop), horizon: c(LOOK.skyHorizon), shallow: c(TERRACE_COLORS.shallow), deep: c(TERRACE_COLORS.deep),
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec2 kind; attribute vec3 field;
      uniform vec3 levels;
      varying vec3 vAt; varying vec2 vKind; varying vec3 vField;
      void main() {
        vec3 at = position;
        if (kind.x > 0.5 && kind.x < 3.5) at.y += kind.x < 1.5 ? levels.x : kind.x < 2.5 ? levels.y : levels.z;
        vAt = at; vKind = kind; vField = field;
        vec4 mvPosition = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float windTime; uniform vec3 toSun; uniform vec3 top; uniform vec3 horizon; uniform vec3 shallow; uniform vec3 deep;
      varying vec3 vAt; varying vec2 vKind; varying vec3 vField;
      float puff(vec2 p) {
        return sin(p.x * 1.1 + sin(p.y * 0.8)) * sin(p.y * 1.3 + sin(p.x * 0.7 + 1.7)) + 0.5 * sin(p.x * 2.7 - p.y * 1.9) * sin(p.y * 2.3 + 0.6);
      }
      void main() {
        vec4 color;
        if (vKind.x > 3.5) {
          // Dòng đổ: vệt trắng chạy xuống
          float lane = vKind.y * 9.0, streak = sin(lane * 2.1) * 0.5 + 0.5;
          float run = sin(vAt.y * 5.0 + windTime * 9.0 + floor(lane) * 2.4) * 0.5 + 0.5;
          float edge = smoothstep(0.0, 0.16, vKind.y) * smoothstep(1.0, 0.84, vKind.y);
          color = vec4(mix(shallow, vec3(1.0), step(0.42, streak * 0.55 + run * 0.6)), 0.82 * edge);
        } else {
          vec3 eye = vAt - cameraPosition;
          float away = length(eye);
          vec3 look = eye / away;
          // Gợn nhỏ, tan dần ở xa để không lấm tấm
          float calm = 1.0 - smoothstep(14.0, 70.0, away);
          vec2 p = vAt.xz;
          vec2 ripple = vec2(sin(p.x * 2.1 + p.y * 1.3 + windTime * 1.3) + 0.6 * sin(p.x * 4.7 - p.y * 3.1 - windTime * 2.1), sin(p.y * 2.4 - p.x * 0.9 - windTime * 1.1) + 0.6 * sin(p.y * 5.3 + p.x * 2.2 + windTime * 1.8));
          vec3 up = normalize(vec3(ripple.x * 0.022 * calm, 1.0, ripple.y * 0.022 * calm));
          vec3 back = reflect(look, up);
          back.y = abs(back.y);
          vec3 sky = mix(horizon, top, pow(clamp(back.y, 0.0, 1.0), 0.55));
          // Mây trôi soi bóng: chiếu tia phản xạ lên một trần mây
          vec2 over = back.xz / (back.y + 0.16) * 2.2 + p * 0.018 + windTime * 0.02;
          sky = mix(sky, vec3(1.0), smoothstep(0.42, 0.62, puff(over)) * smoothstep(0.03, 0.2, back.y) * 0.9);
          float sun = max(dot(back, toSun), 0.0);
          float mirror = 0.46 + 0.5 * pow(1.0 - clamp(-look.y, 0.0, 1.0), 1.7);
          vec3 body = vKind.x > 0.5 ? mix(deep, shallow, 0.35) : shallow;
          color.rgb = mix(body, sky, mirror) + vec3(1.0, 0.95, 0.75) * (smoothstep(0.9965, 0.998, sun) * calm + 0.18 * pow(sun, 28.0));
          // Vệt gợn sáng kiểu hoạt hình
          float glint = sin(p.x * 1.7 + sin(p.y * 1.1 + windTime * 0.7) * 1.4 + windTime * 0.5) * sin(p.y * 2.9 + sin(p.x * 0.9) - windTime * 0.6);
          color.rgb += 0.13 * calm * smoothstep(0.86, 0.9, glint);
          color.a = mix(vKind.x > 0.5 ? 0.86 : 0.62, 0.97, mirror);
          // Ở xa khóm lúa thưa đi, mặt ruộng mang dần màu lúa
          float grown = vKind.y * smoothstep(24.0, 72.0, away);
          color = mix(color, vec4(vField * 0.9, 1.0), grown);
        }
        gl_FragColor = color;
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Chỗ dòng nước đổ xuống, để đặt bọt và sau này gắn tiếng. */
export const fallFeet = FALLS.map(({ tier, angle }) => { const at = spot(angle, edgeAt(tier, rad(angle)) + 0.9); return { ...at, y: tierY(tier - 1) + TIERS.water }; }).filter(({ x, z }) => insideRim(TERRACE_ISLAND, x, z) > 0);
