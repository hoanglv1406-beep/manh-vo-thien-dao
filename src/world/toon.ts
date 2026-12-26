import * as THREE from "three";
import { FADE } from "../data/look";
import { LOOK_OF_WORLD } from "../data/world";
import { settings } from "../settings/settings";

const steps = new Uint8Array(LOOK_OF_WORLD.toonSteps);
const ramp = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
ramp.userData.shared = true;

/** Đồng hồ chung cho mọi thứ lay theo gió. */
export const windTime = { value: 0 };

/** Cập nhật một lần mỗi khung hình, dùng chung cho mọi vật liệu. */
export const viewInfo = {
  /** Ngực Lam trong hệ tọa độ của camera. */
  lam: { value: new THREE.Vector3(0, 0, -1000) },
  /** Một điểm ảnh rộng bao nhiêu mét ở cách camera 1 mét. */
  pixel: { value: 0.0011 },
  /** Độ đậm viền, mật độ cỏ, tầm nhìn: chép từ Cài đặt sang shader. 1 là 100%. */
  outline: { value: 1 },
  grass: { value: 1 },
  view: { value: 1 },
  /** 1 là đủ chi tiết cảnh, 0 là mức Thấp. */
  scenery: { value: 1 },
};

export function updateViewInfo(camera: THREE.PerspectiveCamera, lam: THREE.Vector3, pixelsHigh: number) {
  camera.updateMatrixWorld();
  viewInfo.lam.value.copy(lam).applyMatrix4(camera.matrixWorldInverse);
  viewInfo.pixel.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(1, pixelsHigh);
}

settings.watch(({ graphics }) => {
  viewInfo.outline.value = graphics.outline;
  viewInfo.grass.value = graphics.grass;
  viewInfo.view.value = graphics.view;
  viewInfo.scenery.value = Number(graphics.scenery);
});

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

/** Thêm một đoạn sửa shader. Gọi nhiều lần trên cùng vật liệu thì các đoạn cộng dồn. */
export function patch<T extends THREE.Material>(material: T, key: string, apply: (shader: Shader) => void): T {
  const before = material.onBeforeCompile, name = Object.hasOwn(material, "customProgramCacheKey") ? material.customProgramCacheKey() : "";
  material.onBeforeCompile = (shader, renderer) => { before.call(material, shader, renderer); apply(shader); };
  material.customProgramCacheKey = () => `${name}|${key}`;
  return material;
}

export function toon(options: THREE.MeshToonMaterialParameters = {}) {
  return new THREE.MeshToonMaterial({ gradientMap: ramp, ...options });
}

/**
 * Mờ dần bằng cách bỏ bớt điểm ảnh theo lưới, nên vật vẫn thuộc nhóm đục: không phải sắp xếp, không lộ mặt trong.
 * Mờ khi sát camera hoặc nằm giữa camera và Lam. each: thêm độ rõ riêng cho từng bản instanced (thuộc tính seen).
 * line: lớp viền, tan trước vật.
 */
export function fadeable<T extends THREE.Material>(material: T, { each = false, line = false } = {}): T {
  const f = (value: number) => value.toFixed(3), early = line ? FADE.lineEarly : 0;
  return patch(material, `fade-${each}-${line}`, shader => {
    shader.uniforms.lamView = viewInfo.lam;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vFadeAt;${each ? "\nattribute float seen;\nvarying float vSeen;" : ""}`)
      .replace("#include <fog_vertex>", `#include <fog_vertex>\nvFadeAt = mvPosition.xyz;${each ? "\nvSeen = seen;" : ""}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform vec3 lamView;\nvarying vec3 vFadeAt;${each ? "\nvarying float vSeen;" : ""}`)
      .replace("#include <clipping_planes_fragment>", /* glsl */ `
        #include <clipping_planes_fragment>
        {
          float along = dot(vFadeAt, lamView) / dot(lamView, lamView);
          float aside = length(vFadeAt - lamView * along);
          float keep = smoothstep(${f(FADE.nearEnd + early)}, ${f(FADE.nearStart + early)}, length(vFadeAt));
          keep = min(keep, max(smoothstep(${f(FADE.holeInner + early)}, ${f(FADE.holeOuter + early)}, aside), smoothstep(${f(FADE.holeStop)}, ${f(FADE.holeStop + 0.08)}, along)));
          ${each ? (line ? "keep *= smoothstep(0.8, 1.0, vSeen);" : "keep *= vSeen;") : ""}
          if (keep < 0.999 && keep <= fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;
        }`);
  });
}

/** Lá mỏng nhìn từ mặt sau vẫn sáng như mặt trước. Mặc định Three.js lật pháp tuyến, lá sẽ lốm đốm đen. */
export const evenLeaves = <T extends THREE.Material>(material: T) => patch(material, "even", shader => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
});

/** Vật liệu dùng chung cho mọi vùng: gỡ một vùng thì không được bỏ. */
export function shared<T extends THREE.Material>(material: T): T { material.userData.shared = true; return material; }

/** Đá, đảo: khối to, camera không chui vào được nên không cần mờ. */
export const paintedMaterial = shared(toon({ vertexColors: true }));
/** Nhà, cầu, cột, đồ gỗ. */
export const buildingMaterial = shared(fadeable(toon({ vertexColors: true })));

/** Cho vật instanced lay theo gió. Phần càng cao so với gốc càng lay nhiều. */
export function sway<T extends THREE.Material>(material: T, strength: number): T {
  return patch(material, `sway-${strength}`, shader => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float windTime;")
      .replace("#include <begin_vertex>", /* glsl */ `
        #include <begin_vertex>
        {
          vec2 at = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float lift = max(position.y, 0.0);
          float gust = sin(windTime * 1.7 + at.x * 0.22 + at.y * 0.17) + 0.45 * sin(windTime * 4.1 + at.x * 0.9 - at.y * 0.6);
          transformed.x += gust * lift * ${strength.toFixed(3)};
          transformed.z += gust * lift * ${(strength * 0.55).toFixed(3)};
        }`);
  });
}
