import * as THREE from "three";
import { SUMMIT, TERRACE_COLORS, TIERS } from "../../data/terraces";
import { COLORS } from "../../data/world";
import { noiseTexture } from "../noise";
import { toSun } from "../Shadows";
import { patch } from "../toon";

/**
 * Bờ dốc là đất nện: tầng đất dày mỏng không đều, đá cuội lẫn trong đất, chân ẩm có rêu, cỏ rủ lởm chởm từ mép trên.
 * Vân lấy theo quãng đường dọc bờ, hai cỡ nhiễu lệch nhau nên không thấy chỗ lặp.
 *
 * Sáng tối ở đây không theo nấc như mọi vật khác. Bờ uốn quanh núi nên gần như vuông góc với tia nắng ở một hướng (khoảng 24 độ),
 * tô theo nấc thì đúng chỗ đó đang sáng rồi tối sầm thành một vạch đứng. Vì vậy độ sáng của bờ chuyển dần theo góc nắng.
 */
export function banked<T extends THREE.Material>(material: T): T {
  const [light, middle, dark] = TERRACE_COLORS.bank.map(color => new THREE.Color(color)), f = (value: number) => value.toFixed(3), { lip, rise, edges } = TIERS;
  return patch(material, "bank", shader => {
    Object.assign(shader.uniforms, {
      bankLight: { value: light }, bankMiddle: { value: middle }, bankDark: { value: dark }, bankMoss: { value: new THREE.Color(COLORS.grass[2]) }, bankStone: { value: new THREE.Color(COLORS.rock[2]) },
      bankNoise: { value: noiseTexture() }, bankSun: { value: toSun }, bankEdges: { value: [...edges] },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFace;\nvarying vec2 vBank;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvFace = normal;\nvBank = vec2(atan(position.x - ${f(SUMMIT.x)}, ${f(SUMMIT.z)} - position.z), position.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */ `
        #include <common>
        varying vec3 vFace; varying vec2 vBank;
        uniform vec3 bankLight; uniform vec3 bankMiddle; uniform vec3 bankDark; uniform vec3 bankMoss; uniform vec3 bankStone; uniform vec3 bankSun;
        uniform sampler2D bankNoise; uniform float bankEdges[${edges.length}];`)
      .replace("#include <color_fragment>", /* glsl */ `
        #include <color_fragment>
        {
          // Quãng dọc bờ và độ sâu dưới mép trên, mét. Đạo hàm lấy trước khi rẽ nhánh, để mặt cỏ khỏi phải đọc tranh nhiễu.
          float tier = clamp(ceil((vBank.y - ${f(lip + 0.02)}) / ${f(rise)}), 0.0, ${f(edges.length - 1)});
          vec2 spot = vec2(vBank.x * bankEdges[int(tier)], ${f(lip)} + tier * ${f(rise)} - vBank.y);
          vec2 gx = vec2(dFdx(vBank.x) * bankEdges[int(tier)], -dFdx(vBank.y)), gy = vec2(dFdy(vBank.x) * bankEdges[int(tier)], -dFdy(vBank.y));
          #define BANK_TAP(size, shift) textureGrad(bankNoise, spot * (size) + (shift), gx * (size), gy * (size))
          if (vFace.y < 0.6) {
            vec4 broad = BANK_TAP(vec2(0.053, 0.17), vec2(0.0)), grain = BANK_TAP(vec2(0.31, 0.44), vec2(0.4, 0.13));
            float layer = BANK_TAP(vec2(0.017, 0.27), vec2(0.21, (broad.r - 0.5) * 0.55)).g + (grain.g - 0.5) * 0.12;
            vec3 soil = mix(bankDark, bankMiddle, smoothstep(0.39, 0.45, layer));
            soil = mix(soil, bankLight, smoothstep(0.53, 0.59, layer));
            soil *= mix(0.94, 1.04, smoothstep(0.42, 0.56, grain.g));
            // Đá cuội lẫn trong đất, thành từng đám chứ không rải đều. Nửa trên viên đá sáng hơn
            vec2 cobble = vec2(0.23, 0.42), bend = vec2(grain.r * 0.05, broad.g * 0.06);
            vec4 rock = BANK_TAP(cobble, bend);
            float has = smoothstep(0.8, 0.86, rock.a * 0.62 + broad.g * 0.62), over = rock.b - BANK_TAP(cobble, bend + vec2(0.0, 0.025)).b;
            soil = mix(soil, bankDark * 0.82, has * smoothstep(0.3, 0.36, rock.b));
            soil = mix(soil, bankStone * mix(0.76, 1.02, smoothstep(-0.03, 0.05, over)) * (0.88 + 0.2 * rock.a), has * smoothstep(0.38, 0.44, rock.b));
            // Chân bờ ẩm, có rêu bám từng mảng
            float high = ${f(rise)} - spot.y + (grain.r - 0.5) * 0.7;
            soil *= mix(0.8, 1.0, smoothstep(0.1, 0.55, high));
            soil = mix(soil, bankMoss * 0.82, 0.6 * smoothstep(0.52, 0.6, grain.r) * (1.0 - smoothstep(0.35, 0.8, high)));
            // Cỏ rủ ở mép trên, chỗ dài chỗ ngắn
            float slow = textureGrad(bankNoise, vec2(spot.x * 0.09, 0.71), vec2(gx.x * 0.09, 0.0), vec2(gy.x * 0.09, 0.0)).r, tooth = textureGrad(bankNoise, vec2(spot.x * 0.83, 0.37), vec2(gx.x * 0.83, 0.0), vec2(gy.x * 0.83, 0.0)).g;
            float fringe = 0.06 + 0.75 * max(0.0, slow - 0.28) + 0.6 * (tooth - 0.42), soft = max(fwidth(vBank.y), 0.012);
            soil = mix(soil * 0.84, soil, smoothstep(0.0, 0.16, spot.y - fringe));
            diffuseColor.rgb = mix(bankMoss, soil, smoothstep(fringe - soft, fringe + soft, spot.y));
          }
        }`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        #include <normal_fragment_maps>
        #if NUM_DIR_LIGHTS > 0
          if (vFace.y < 0.6) normal = directionalLights[0].direction;
        #endif`)
      .replace("#include <lights_fragment_end>", /* glsl */ `
        #include <lights_fragment_end>
        if (vFace.y < 0.6) {
          float sunny = smoothstep(-0.02, 0.6, dot(normalize(vFace), bankSun));
          reflectedLight.directDiffuse *= sunny;
          reflectedLight.indirectDiffuse *= mix(1.34, 1.0, sunny);
        }`);
  });
}
