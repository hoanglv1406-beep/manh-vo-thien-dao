import * as THREE from "three";
import { OUTLINE } from "../data/look";
import { settings } from "../settings/settings";
import { fadeable, patch, viewInfo } from "./toon";

/** Tắt viền trong Cài đặt thì không gửi lớp viền lên GPU nữa. */
export function hideWithoutOutline<T extends THREE.Material>(material: T): T {
  settings.watch(({ graphics }) => { material.visible = graphics.outline > 0; });
  return material;
}

/**
 * Hướng phồng ra của lớp viền. Khối nhiều cạnh có mỗi mặt một pháp tuyến, phồng theo đó thì viền rách ở góc,
 * nên các đỉnh trùng chỗ phải dùng chung một hướng: tổng các pháp tuyến khác nhau tại điểm đó.
 */
export function addHull(geometry: THREE.BufferGeometry) {
  const points = geometry.getAttribute("position"), normals = geometry.getAttribute("normal"), count = points.count;
  const seen = new Map<string, THREE.Vector3[]>(), keys: string[] = [], hull = new Float32Array(count * 3), sum = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    const key = `${Math.round(points.getX(i) * 1000)},${Math.round(points.getY(i) * 1000)},${Math.round(points.getZ(i) * 1000)}`;
    const normal = new THREE.Vector3().fromBufferAttribute(normals, i), list = seen.get(key);
    keys.push(key);
    if (!list) seen.set(key, [normal]);
    else if (list.every(other => other.dot(normal) < 0.98)) list.push(normal);
  }
  for (let i = 0; i < count; i += 1) {
    sum.set(0, 0, 0);
    for (const normal of seen.get(keys[i])!) sum.add(normal);
    if (sum.lengthSq() < 1e-6) sum.fromBufferAttribute(normals, i);
    sum.normalize().toArray(hull, i * 3);
  }
  geometry.setAttribute("hull", new THREE.BufferAttribute(hull, 3));
  return geometry;
}

/** Vật liệu viền: mặt sau của khối, phồng ra vài điểm ảnh, mỏng dần theo khoảng cách. */
export function outlineMaterial({ each = false } = {}) {
  const f = (value: number) => value.toFixed(4);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  return fadeable(patch(hideWithoutOutline(material), "outline", shader => {
    shader.uniforms.pixelSize = viewInfo.pixel;
    shader.uniforms.outlinePower = viewInfo.outline;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 hull;\nuniform float pixelSize;\nuniform float outlinePower;")
      .replace("#include <project_vertex>", /* glsl */ `
        #include <project_vertex>
        {
          vec3 outward = hull;
          #ifdef USE_INSTANCING
            outward = mat3(instanceMatrix) * outward;
          #endif
          outward = normalize(normalMatrix * outward);
          float away = -mvPosition.z;
          float wide = ${f(OUTLINE.pixels)} * (1.0 - smoothstep(${f(OUTLINE.from)}, ${f(OUTLINE.to)}, away));
          mvPosition.xyz += outward * min(${f(OUTLINE.maxWorld)}, wide * away * pixelSize) * outlinePower;
          gl_Position = projectionMatrix * mvPosition;
          // Quá xa thì bỏ hẳn, khỏi tốn công tô.
          if (wide < 0.12) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>\ndiffuseColor.rgb *= ${f(OUTLINE.shade)};`);
  }), { each, line: true });
}

export const buildingOutline = outlineMaterial();

/** Cả khối đã xa hơn tầm có viền thì khỏi gửi lên GPU. */
export function hideWhenFar(line: THREE.Mesh) {
  line.geometry.computeBoundingSphere();
  const { center, radius } = line.geometry.boundingSphere!, count = line.geometry.getAttribute("position").count;
  line.onBeforeRender = (_renderer, _scene, camera) => {
    line.geometry.setDrawRange(0, Math.hypot(camera.position.x - center.x, camera.position.y - center.y, camera.position.z - center.z) - radius > OUTLINE.to ? 0 : count);
  };
}
