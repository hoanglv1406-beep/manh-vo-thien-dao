import * as THREE from "three";
import { PATH_EDGE } from "../data/look";
import { COLORS, type IslandSpec } from "../data/world";
import type { Slices } from "../core/slices";
import { insideRim } from "./Island";
import { patch, toon } from "./toon";

const { smoothstep, clamp } = THREE.MathUtils;
const bytes = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const [GRASS, LIGHT, DARK] = COLORS.grass.map(bytes), RIM = bytes(COLORS.rim);

/** Mép đường lượn và lởm chởm bao nhiêu. Bản GLSL ở dưới phải giống hệt, vì cỏ và sỏi đặt theo bản này. */
export const edgeWobble = (x: number, z: number) =>
  0.13 * Math.sin(x * 1.9 + z * 0.7) + 0.1 * Math.sin(z * 2.7 - x * 1.1) + 0.05 * Math.sin(x * 6.3 + z * 4.1) + 0.032 * Math.sin(z * 11 - x * 7.3);
const WOBBLE = /* glsl */ `
  float edgeWobble(vec2 p) {
    return 0.13 * sin(p.x * 1.9 + p.y * 0.7) + 0.1 * sin(p.y * 2.7 - p.x * 1.1) + 0.05 * sin(p.x * 6.3 + p.y * 4.1) + 0.032 * sin(p.y * 11.0 - p.x * 7.3);
  }`;

/** Màu cỏ của mặt đất tại một điểm, sRGB 0-255. Gốc cỏ dùng đúng màu này nên liền với đất. */
export function grassBytes(spec: IslandSpec, x: number, z: number, out: number[] = []) {
  const wave = Math.sin(x * 0.33 + 1.3 * Math.sin(z * 0.21)) + Math.sin(z * 0.41 + 1.1 * Math.sin(x * 0.27));
  const light = smoothstep(wave, 0.45, 1.05), dark = smoothstep(-wave, 0.5, 1.1);
  const rim = 1 - smoothstep(insideRim(spec, x, z), 0.8, 1.7);
  for (let i = 0; i < 3; i += 1) {
    const grass = GRASS[i] + (LIGHT[i] - GRASS[i]) * light + (DARK[i] - GRASS[i]) * dark;
    out[i] = grass + (RIM[i] - grass) * rim;
  }
  return out;
}

/** Màu mặt đất tại một điểm, ghi ba số 0-255 vào out. */
type Tint = (x: number, z: number, out: number[]) => unknown;

/** Tranh nền: màu cỏ ở RGB, khoảng cách tới mép đường ở A. Đường được vẽ trong shader nên luôn sắc nét. */
function* groundTexture(spec: IslandSpec, dirt: (x: number, z: number) => number, pixels: number, tint: Tint): Slices<THREE.DataTexture> {
  const data = new Uint8Array(pixels * pixels * 4), size = spec.radius * 2.4, color: number[] = [];
  for (let row = 0; row < pixels; row += 1) {
    if (row % 8 === 7) yield;
    for (let column = 0; column < pixels; column += 1) {
      const x = spec.x + ((column + 0.5) / pixels - 0.5) * size, z = spec.z + ((row + 0.5) / pixels - 0.5) * size;
      const at = (row * pixels + column) * 4;
      tint(x, z, color);
      for (let i = 0; i < 3; i += 1) data[at + i] = color[i];
      data[at + 3] = 255 * clamp(dirt(x, z) / PATH_EDGE.range / 2 + 0.5, 0, 1);
    }
  }
  const texture = new THREE.DataTexture(data, pixels, pixels);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function* groundMaterial(spec: IslandSpec, dirt: (x: number, z: number) => number, pixels: number, tint: Tint = (x, z, out) => grassBytes(spec, x, z, out)): Slices<THREE.Material> {
  const material = toon({ map: yield* groundTexture(spec, dirt, pixels, tint) });
  return patch(material, "ground", shader => {
    const colors = { road: COLORS.dirt[0], roadDark: COLORS.dirt[1], roadSoil: COLORS.pathSoil, stone: COLORS.rock[2] };
    for (const [name, color] of Object.entries(colors)) shader.uniforms[name] = { value: new THREE.Color(color) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */ `
        #include <common>
        varying vec2 vGround;
        uniform vec3 road; uniform vec3 roadDark; uniform vec3 roadSoil; uniform vec3 stone;
        ${WOBBLE}
        vec2 scatter(vec2 cell) { return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453); }`)
      .replace("#include <map_fragment>", /* glsl */ `
        #include <map_fragment>
        {
          float edge = (sampledDiffuseColor.a * 2.0 - 1.0) * ${PATH_EDGE.range.toFixed(2)} + edgeWobble(vGround);
          float soft = max(fwidth(edge) * 0.8, 0.004);
          vec3 ground = road;
          // Mảng đất sậm, mép cũng sắc
          float blot = sin(vGround.x * 2.3 + sin(vGround.y * 1.1)) * sin(vGround.y * 2.1 + sin(vGround.x * 1.7));
          float blotSoft = max(fwidth(blot), 0.01);
          ground = mix(ground, roadDark, smoothstep(0.68 - blotSoft, 0.68 + blotSoft, blot) * 0.6);
          // Sỏi nhỏ chìm trong đường, nhỏ hơn một điểm ảnh thì tự tan
          vec2 cell = floor(vGround * 3.4), spot = scatter(cell);
          vec2 off = fract(vGround * 3.4) - (0.25 + 0.5 * spot);
          float grain = length(off * vec2(1.0, 1.35)), size = 0.07 + 0.12 * fract(spot.x * 7.0), grainSoft = max(fwidth(grain), 0.01);
          float has = step(0.62, spot.y) * (1.0 - smoothstep(0.1, 0.35, grainSoft));
          ground = mix(ground, mix(stone, roadSoil, smoothstep(-0.02, 0.06, off.y + 0.02)), has * 0.8 * (1.0 - smoothstep(size - grainSoft, size + grainSoft, grain)));
          // Bờ đất ẩm sát mép, và gờ cỏ sậm bên ngoài
          ground = mix(ground, roadSoil, smoothstep(-${PATH_EDGE.soil.toFixed(3)} - soft, -${PATH_EDGE.soil.toFixed(3)} + soft, edge));
          vec3 lawn = diffuseColor.rgb * mix(0.8, 1.0, smoothstep(${PATH_EDGE.lip.toFixed(3)} - soft, ${PATH_EDGE.lip.toFixed(3)} + soft, edge));
          diffuseColor.rgb = mix(ground, lawn, smoothstep(-soft, soft, edge));
        }`);
  });
}
