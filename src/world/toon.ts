import * as THREE from "three";
import { LOOK_OF_WORLD } from "../data/world";

const steps = new Uint8Array(LOOK_OF_WORLD.toonSteps);
const ramp = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

/** Đồng hồ chung cho mọi thứ lay theo gió. */
export const windTime = { value: 0 };

export function toon(options: THREE.MeshToonMaterialParameters = {}) {
  return new THREE.MeshToonMaterial({ gradientMap: ramp, ...options });
}

/** Vật liệu dùng chung cho mọi khối tĩnh có màu theo đỉnh. */
export const paintedMaterial = toon({ vertexColors: true });

/**
 * Cho vật instanced lay theo gió. Phần càng cao so với gốc càng lay nhiều;
 * hanging đảo lại cho vật treo.
 */
export function sway<T extends THREE.Material>(material: T, strength: number, { hanging = false } = {}): T {
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float windTime;")
      .replace("#include <begin_vertex>", /* glsl */ `
        #include <begin_vertex>
        {
          vec2 at = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          float lift = ${hanging ? "-min(position.y, 0.0)" : "max(position.y, 0.0)"};
          float gust = sin(windTime * 1.7 + at.x * 0.22 + at.y * 0.17) + 0.45 * sin(windTime * 4.1 + at.x * 0.9 - at.y * 0.6);
          transformed.x += gust * lift * ${strength.toFixed(3)};
          transformed.z += gust * lift * ${(strength * 0.55).toFixed(3)};
        }`);
  };
  material.customProgramCacheKey = () => `sway-${strength}-${hanging}`;
  return material;
}
