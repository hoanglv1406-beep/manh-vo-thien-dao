import * as THREE from "three";
import { seeded } from "../../core/random";
import { LAKE, LAKES, FALLS, PADDIES, SUMMIT, TERRACE_COLORS, TIERS } from "../../data/terraces";
import { LOOK_OF_WORLD as LOOK } from "../../data/world";
import { noiseTexture } from "../noise";
import { viewInfo, windTime } from "../toon";
import { edgeAt, groundInfo, rad, rimOut, terraceGround, tierY } from "./shape";
import { fieldTint } from "./tones";

const { dyke, foot, lip, riser, rise } = TIERS;
/** Phần mặt nước bị lúa che khi nhìn từ xa. */
const COVER = { none: 0, young: 0.55, green: 0.8, gold: 0.85 };
/** Loại mặt trong mesh: 0 ruộng, 1 tới 3 là hồ, rồi dòng đổ, vũng bọt dưới chân thác, hơi nước. */
const FALL = 4, POOL = 5, MIST = 6;
const between = (from: number, to: number, parts: number) => Array.from({ length: parts + 1 }, (_, i) => from + ((to - from) * i) / parts);

/** Lưới giữa các hướng turns, mỗi hàng rows là một khoảng cách tính theo hướng. */
function sheet(turns: readonly number[], rows: readonly ((a: number) => number)[], put: (x: number, z: number, row: number) => number) {
  const index: number[] = [], along = rows.length - 1;
  turns.forEach((a, i) => rows.forEach((row, j) => {
    const out = Math.min(rimOut(a) - 1, row(a)), here = put(SUMMIT.x + Math.sin(a) * out, SUMMIT.z - Math.cos(a) * out, j);
    if (i === turns.length - 1 || j === along) return;
    // Mặt quay lên trời
    index.push(here, here + along + 1, here + 1, here + 1, here + along + 1, here + along + 2);
  }));
  return index;
}

/** Từng thác: hướng, mép tầng trên, nửa bề ngang, và vũng nước dưới chân (nửa ngang, từ đâu tới đâu tính từ mép). */
const falls = FALLS.map(({ tier, angle, wide }) => { const a = rad(angle), edge = edgeAt(tier, a); return { tier, a, edge, half: wide / 2, pool: { half: wide * 0.72 + 0.35, from: riser - 0.05, to: riser + 1.5 + wide * 0.55 } }; });

/** Đang ở gần vũng dưới chân thác tới đâu: dưới 1 là trong vũng. Cỏ không mọc ở đó. */
export function plunge(x: number, z: number) {
  const dx = x - SUMMIT.x, dz = SUMMIT.z - z, out = Math.sqrt(dx * dx + dz * dz), turn = Math.atan2(dx, dz);
  let least = 9;
  for (const { a, edge, pool: { half, from, to } } of falls) {
    const side = ((turn - a) * edge) / half, along = (out - edge - from) / (to - from);
    if (Math.abs(side) > 2 || along < -0.4 || along > 2) continue;
    least = Math.min(least, Math.sqrt(side * side + along * along));
  }
  return least;
}

/**
 * Mọi mặt nước của vùng là một mesh: ruộng, ba hồ, thác cùng bọt và hơi nước.
 * Phản chiếu là màu trời, mây và nắng tính lại trong shader, không vẽ cảnh lần hai.
 */
export function* waterMesh() {
  const points: number[] = [], index: number[] = [], kind: number[] = [], field: number[] = [], floor: number[] = [], color = new THREE.Color();
  /** extra: phần bị lúa che, hoặc số riêng của hạt hơi nước. bed: độ cao đáy, để biết nước sâu bao nhiêu. */
  const add = (x: number, y: number, z: number, type: number, extra: number, info: readonly number[], bed = 0) => {
    points.push(x, y, z);
    kind.push(type, extra);
    field.push(info[0], info[1], info[2]);
    floor.push(bed);
    return points.length / 3 - 1;
  };
  for (const { tier, from, to, crop } of PADDIES) {
    // Ruộng nông đều nhau, nên độ sâu ở đây là quãng tới bờ: nhạt ở mép, đậm dần vào giữa.
    const y = tierY(tier) + TIERS.water, edge = TIERS.edges[tier], shore = 1.6, side = shore / edge, low = (a: number) => edgeAt(tier + 1, a) + riser + foot, high = (a: number) => edgeAt(tier, a) - dyke;
    const turns = [rad(from), ...between(rad(from) + side, rad(to) - side, Math.max(1, Math.ceil(((to - from) * edge) / 170))), rad(to)], tint = color.set(fieldTint(tier, crop)).toArray();
    let column = -1;
    index.push(...sheet(turns, [low, a => low(a) + shore, a => high(a) - shore, high], (x, z, row) => {
      if (row === 0) column += 1;
      const border = row === 0 || row === 3 || column === 0 || column === turns.length - 1;
      return add(x, y, z, 0, COVER[crop], tint, border ? y + 0.2 : y - 0.85);
    }));
  }
  yield;
  LAKES.forEach(({ tier, angle, out, wide, deep }, i) => {
    const half = wide / out, middle = rad(angle), low = (a: number) => Math.max(edgeAt(tier + 1, a) + 0.05, out - deep), high = (a: number) => Math.min(edgeAt(tier, a) - 0.6, out + deep), parts = 6;
    index.push(...sheet(between(middle - half, middle + half, 16), Array.from({ length: parts + 1 }, (_, j) => (a: number) => low(a) + ((high(a) - low(a)) * j) / parts), (x, z) => add(x, tierY(tier), z, i + 1, 0, [0, 0, 0], terraceGround(x, z))));
  });
  yield;
  for (const [i, { tier, a, edge, half, pool }] of falls.entries()) addFall(i, tier, a, edge, half, pool);
  // Hơi nước vẽ sau cùng, đè lên mọi mặt nước
  const random = seeded(63);
  for (const { a, edge, half } of falls) for (let i = 0; i < 7; i += 1) {
    const turn = a + ((random() - 0.5) * 2.3 * half) / edge, out = edge + riser + 0.35 + random() * 0.75, x = SUMMIT.x + Math.sin(turn) * out, z = SUMMIT.z - Math.cos(turn) * out, y = groundInfo(x, z).y + 0.15, seed = (i + random()) / 7, size = 0.55 + random() * 0.4 + half * 0.22;
    const [first] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => add(x, y, z, MIST, seed, [u, v, size]));
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  function addFall(i: number, tier: number, a: number, edge: number, half: number, pool: (typeof falls)[number]["pool"]) {
    const top = tierY(tier), below = groundInfo(SUMMIT.x + Math.sin(a) * (edge + 0.9), SUMMIT.z - Math.cos(a) * (edge + 0.9)).y - top, across = 4;
    // Tràn qua mép bờ, uốn xuống rồi rơi, xa dần vách để không lẫn vào đất đá.
    const drop: [number, number][] = [[-0.95, lip - 0.08], [-0.5, lip + 0.04], [0.02, lip + 0.05], [0.3, lip - 0.2], [0.6, -rise * 0.42], [0.86, below + 0.02]];
    let long = 0;
    drop.forEach(([off, y], row) => {
      if (row) long += Math.hypot(off - drop[row - 1][0], y - drop[row - 1][1]);
      for (let j = 0; j <= across; j += 1) {
        const u = j / across, swell = (1 - (u * 2 - 1) ** 2) * (off > 0.1 ? 0.13 : 0), b = a + ((u * 2 - 1) * half * (0.92 + Math.max(0, off) * 0.24)) / edge, out = edgeAt(tier, b) + off + swell;
        const here = add(SUMMIT.x + Math.sin(b) * out, top + y, SUMMIT.z - Math.cos(b) * out, FALL, i * 0.37, [u, long, half * 2]);
        if (row < drop.length - 1 && j < across) index.push(here, here + 1, here + across + 1, here + 1, here + across + 2, here + across + 1);
      }
    });
    const wide = 6, deep = 4;
    for (let row = 0; row <= deep; row += 1) for (let j = 0; j <= wide; j += 1) {
      const s = (j / wide) * 2 - 1, o = row / deep, b = a + (s * pool.half) / edge, out = edge + pool.from + (pool.to - pool.from) * o, x = SUMMIT.x + Math.sin(b) * out, z = SUMMIT.z - Math.cos(b) * out, { y, wet, tier: here, bank } = groundInfo(x, z);
      const at = add(x, bank ? top + below + 0.04 : Math.max(y + 0.045, wet > 0 ? tierY(here) + TIERS.water + 0.03 : -1000), z, POOL, i * 0.37, [s, o, 0]);
      if (row < deep && j < wide) index.push(at, at + 1, at + wide + 1, at + 1, at + wide + 2, at + wide + 1);
    }
  }

  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 2));
  shape.setAttribute("field", new THREE.Float32BufferAttribute(field, 3));
  shape.setAttribute("bed", new THREE.Float32BufferAttribute(floor, 1));
  shape.setIndex(index);
  const levels = { value: new THREE.Vector3(...LAKES.map(({ high }) => (high ? LAKE.high : LAKE.low))) };
  const mesh = new THREE.Mesh(shape, waterMaterial(levels));
  mesh.name = "mặt nước";
  mesh.renderOrder = 1;
  shape.computeBoundingSphere();
  return { mesh, levels };
}

function waterMaterial(levels: { value: THREE.Vector3 }) {
  const c = (hex: string) => ({ value: new THREE.Color(hex) }), { mirror } = TERRACE_COLORS;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), windTime, levels, scenery: viewInfo.scenery, lamView: viewInfo.lam, noise: { value: noiseTexture() }, toSun: { value: new THREE.Vector3(...LOOK.sunFrom).normalize() },
      top: c(mirror.high), horizon: c(mirror.low), cloud: c(mirror.cloud), shore: c(TERRACE_COLORS.shore), shallow: c(TERRACE_COLORS.shallow), deep: c(TERRACE_COLORS.deep),
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      attribute vec2 kind; attribute vec3 field; attribute float bed;
      uniform vec3 levels; uniform float windTime; uniform float scenery;
      varying vec3 vAt; varying vec2 vKind; varying vec3 vField; varying float vDeep;
      void main() {
        vec3 at = position;
        if (kind.x > 0.5 && kind.x < 3.5) at.y += kind.x < 1.5 ? levels.x : kind.x < 2.5 ? levels.y : levels.z;
        vKind = kind; vField = field; vDeep = at.y - bed;
        vec4 mvPosition;
        if (kind.x > 5.5) {
          // Hơi nước: tấm quay mặt về camera, bốc lên, nở ra rồi tan
          float life = fract(windTime * 0.24 + kind.y);
          at.y += life * 1.25;
          mvPosition = viewMatrix * vec4(at, 1.0);
          mvPosition.xy += field.xy * field.z * mix(0.55, 1.35, life);
          vDeep = life;
        } else mvPosition = viewMatrix * vec4(at, 1.0);
        vAt = at;
        gl_Position = projectionMatrix * mvPosition;
        // Mức Thấp: không gửi hơi nước
        if (kind.x > 5.5 && scenery < 0.5) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform float windTime; uniform float scenery; uniform vec3 lamView; uniform sampler2D noise; uniform vec3 toSun; uniform vec3 top; uniform vec3 horizon; uniform vec3 cloud; uniform vec3 shore; uniform vec3 shallow; uniform vec3 deep;
      varying vec3 vAt; varying vec2 vKind; varying vec3 vField; varying float vDeep;
      vec4 stream() {
        // Dòng đổ: hai lớp vệt trắng trôi khác tốc độ, trắng dần về phía chân
        float u = vField.x, v = vField.y, wide = vField.z;
        vec2 lane = vec2(u * wide * 0.5 + vKind.y, v * 0.13);
        float slow = texture2D(noise, lane - vec2(0.0, windTime * 0.34)).g, quick = texture2D(noise, lane * vec2(2.3, 1.7) - vec2(0.3, windTime * 0.62)).g;
        float flow = slow * 0.55 + quick * 0.45, fallen = smoothstep(0.5, 3.0, v);
        float white = smoothstep(0.5, 0.56, flow + 0.13 * fallen + 0.1 * (1.0 - smoothstep(0.1, 0.35, abs(v - 1.0))));
        vec3 color = mix(mix(shallow, horizon, 0.55 + 0.35 * slow), vec3(1.0), white * 0.94);
        float side = min(u, 1.0 - u) * wide;
        float alpha = smoothstep(0.02, 0.16, side - 0.2 * (quick - 0.35)) * mix(0.78, 0.97, white) * smoothstep(0.05, 0.5, v);
        return vec4(color, alpha);
      }
      vec4 froth() {
        // Bọt sôi ở chân thác, loang thành vòng rồi tan vào nước
        vec2 p = vec2(vField.x, max(0.0, vField.y - 0.08));
        float r = length(p), grain = texture2D(noise, vAt.xz * 0.33 + vec2(vKind.y, -windTime * 0.05)).g, bubble = texture2D(noise, vAt.xz * 0.21 - windTime * 0.035).b;
        float foam = smoothstep(0.0, 0.07, 0.56 - r + (grain - 0.5) * 0.85 + 0.03 * sin(windTime * 2.3 + vAt.x * 3.0));
        float rings = smoothstep(0.72, 0.95, sin(r * 13.0 - windTime * 3.4 + grain * 3.0)) * (1.0 - smoothstep(0.5, 0.95, r));
        float white = max(foam * (0.8 + 0.2 * smoothstep(0.25, 0.5, bubble)), rings * 0.6);
        return vec4(mix(shallow * 1.12, vec3(1.0), white), max(foam * 0.93, max(rings * 0.55, 0.62 * (1.0 - smoothstep(0.55, 0.98, r + (grain - 0.5) * 0.3)))));
      }
      vec4 still() {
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
        vec3 sky = mix(horizon, top, pow(clamp(back.y, 0.0, 1.0), 0.6));
        // Mây soi bóng: chiếu tia phản xạ lên một trần mây, lấy hai lớp nhiễu mềm nên không có mép cứng
        vec2 over = back.xz / (back.y + 0.3) * 0.17 + p * 0.0035 + windTime * vec2(0.0035, 0.002);
        float puff = texture2D(noise, over).r * 0.68 + texture2D(noise, over * 2.3 + 0.37).r * 0.32;
        sky = mix(sky, cloud, smoothstep(0.42, 0.66, puff) * smoothstep(0.02, 0.3, back.y) * 0.8);
        float depth = max(vDeep, 0.0), sunk = smoothstep(0.25, 2.3, depth), wade = smoothstep(0.0, 0.75, depth);
        float mirror = 0.3 + 0.48 * pow(1.0 - clamp(-look.y, 0.0, 1.0), 1.8);
        // Nông thì trong và ngả vàng đất, sâu dần thì xanh ngọc rồi xanh đậm
        vec3 body = mix(mix(shore, shallow, wade), deep, sunk);
        float sun = max(dot(back, toSun), 0.0);
        vec4 color = vec4(mix(body, sky, mirror * mix(0.72, 1.0, wade)), 0.0);
        color.rgb += vec3(1.0, 0.95, 0.75) * (0.8 * smoothstep(0.9965, 0.998, sun) * calm + 0.1 * pow(sun, 28.0));
        // Vệt gợn sáng, và mép nước liếm bờ
        float glint = sin(p.x * 1.7 + sin(p.y * 1.1 + windTime * 0.7) * 1.4 + windTime * 0.5) * sin(p.y * 2.9 + sin(p.x * 0.9) - windTime * 0.6);
        color.rgb += 0.1 * calm * smoothstep(0.8, 0.84, glint) * (1.0 - smoothstep(0.84, 0.9, glint));
        float torn = texture2D(noise, p * 0.21 + windTime * 0.012).g;
        float lick = smoothstep(0.0, 0.02, vDeep) * (1.0 - smoothstep(0.02, 0.07, vDeep + 0.16 * (torn - 0.42)));
        color.rgb = mix(color.rgb, vec3(0.95, 1.0, 0.98), lick * 0.38 * calm);
        // Lấp lánh: vài đốm nhỏ nhấp nháy, nhiều hơn ở phía có nắng
        if (scenery > 0.5) {
          vec2 cell = floor(p * 1.25), in_ = fract(p * 1.25) - 0.5;
          float one = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453), two = fract(one * 57.31);
          in_ += (vec2(one, two) - 0.5) * 0.5;
          float wink = pow(max(0.0, sin(windTime * (1.1 + 1.5 * two) + one * 40.0)), 24.0) * step(0.5, two);
          float star = max(1.0 - length(in_) * 16.0, 0.0) + max(1.0 - abs(in_.x * in_.y) * 1500.0, 0.0) * max(1.0 - length(in_) * 7.0, 0.0);
          color.rgb += vec3(1.0, 0.98, 0.9) * min(star, 1.0) * wink * (0.35 + 0.65 * smoothstep(0.3, 0.9, sun)) * wade * (1.0 - smoothstep(16.0, 42.0, away));
        }
        color.a = mix(mix(0.1, 0.84, wade), 0.97, max(mirror * wade, sunk * 0.85));
        color.a = max(color.a, lick * 0.45) * smoothstep(-0.01, 0.05, vDeep);
        // Ở xa khóm lúa thưa đi, mặt ruộng mang dần màu lúa
        return mix(color, vec4(vField * 0.9, 1.0), (vKind.x < 0.5 ? vKind.y : 0.0) * smoothstep(24.0, 72.0, away));
      }
      void main() {
        vec4 color;
        if (vKind.x > 5.5) {
          float r = length(vField.xy), grain = texture2D(noise, vField.xy * 0.13 + vKind.y).r;
          color = vec4(vec3(0.97, 1.0, 1.0), (1.0 - smoothstep(0.1, 0.95, r + (grain - 0.5) * 0.5)) * sin(vDeep * 3.14159) * 0.3);
        } else if (vKind.x > 4.5) color = froth();
        else if (vKind.x > 3.5) color = stream();
        else color = still();
        if (vKind.x > 3.5) {
          // Thác, bọt, hơi nước tan đi khi áp sát camera hoặc nằm giữa camera và người chơi
          vec3 at = (viewMatrix * vec4(vAt, 1.0)).xyz;
          float along = dot(at, lamView) / dot(lamView, lamView), aside = length(at - lamView * along);
          color.a *= smoothstep(1.5, 4.5, length(at)) * (1.0 - 0.9 * step(0.0, along) * (1.0 - smoothstep(0.8, 0.95, along)) * (1.0 - smoothstep(0.9, 1.7, aside)));
        }
        if (color.a < 0.004) discard;
        gl_FragColor = color;
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
