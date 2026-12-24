import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "../core/random";
import { COLORS } from "../data/world";
import type { Updraft } from "../player/PlayerController";
import { windTime } from "./toon";

/** Hình của cột gió: dải xoáy bay lên và lá cuốn theo. */
export function windColumnGroup(winds: readonly Updraft[]) {
  const group = new THREE.Group();
  group.name = "cột gió";
  const ribbonMaterial = new THREE.ShaderMaterial({
    uniforms: { windTime, tint: { value: new THREE.Color(COLORS.wind) } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float windTime; uniform vec3 tint; varying vec2 vUv;
      void main() {
        float along = fract(vUv.x * 2.0 - windTime * 0.55);
        float streak = smoothstep(0.0, 0.55, along) * smoothstep(1.0, 0.8, along);
        float edge = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        float ends = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        gl_FragColor = vec4(tint, streak * edge * ends * 0.8);
        #include <colorspace_fragment>
      }`,
  });

  const leafMaterial = new THREE.ShaderMaterial({
    uniforms: { windTime },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float windTime;
      attribute vec4 seed; attribute vec3 shape; attribute vec3 leafColor;
      varying vec3 vColor;
      void main() {
        float height = shape.y - shape.x;
        float share = fract(seed.x + windTime * (0.10 + seed.y * 0.08));
        float angle = seed.z * 6.283 + windTime * (1.6 + seed.y) + share * 5.0;
        float far = shape.z * (0.35 + 0.6 * seed.w);
        float grow = smoothstep(0.0, 0.08, share) * smoothstep(1.0, 0.9, share);
        float spin = windTime * 4.0 + seed.z * 20.0;
        vec3 p = position * grow;
        p = vec3(p.x * cos(spin) - p.y * sin(spin), p.x * sin(spin) + p.y * cos(spin), p.z + p.x * 0.5);
        p += vec3(cos(angle) * far, shape.x + share * height, sin(angle) * far);
        vColor = leafColor;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() { gl_FragColor = vec4(vColor, 1.0);
        #include <colorspace_fragment>
      }`,
  });

  const random = seeded(31);
  for (const wind of winds) {
    const strips: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i += 1) strips.push(helix(wind, i / 6, 0.55 + 0.42 * ((i * 5) % 6) / 5));
    const ribbons = new THREE.Mesh(mergeGeometries(strips), ribbonMaterial);
    ribbons.position.set(wind.x, 0, wind.z);
    ribbons.renderOrder = 2;

    const count = Math.round((wind.top - wind.bottom) * 1.6);
    const leaves = new THREE.InstancedBufferGeometry();
    leaves.setAttribute("position", new THREE.Float32BufferAttribute([-0.16, 0, 0, 0, -0.07, 0, 0.16, 0, 0, -0.16, 0, 0, 0.16, 0, 0, 0, 0.07, 0], 3));
    const seeds: number[] = [], shapes: number[] = [], colors: number[] = [], tint = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      seeds.push(random(), random(), random(), random());
      shapes.push(wind.bottom, wind.top, wind.radius);
      tint.set([COLORS.grassTip, "#ffffff", COLORS.leaves[1]][i % 3]).toArray(colors, i * 3);
    }
    leaves.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
    leaves.setAttribute("shape", new THREE.InstancedBufferAttribute(new Float32Array(shapes), 3));
    leaves.setAttribute("leafColor", new THREE.InstancedBufferAttribute(new Float32Array(colors), 3));
    leaves.instanceCount = count;
    const middle = (wind.top + wind.bottom) / 2;
    leaves.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, middle, 0), (wind.top - wind.bottom) / 2 + wind.radius);
    const cloud = new THREE.Mesh(leaves, leafMaterial);
    cloud.position.set(wind.x, 0, wind.z);
    group.add(ribbons, cloud);
  }
  return group;
}

function helix(wind: Updraft, start: number, share: number) {
  const steps = 90, turns = 2.2, wide = 0.34, height = wind.top - wind.bottom;
  const points: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps, angle = (start + t * turns) * Math.PI * 2, far = wind.radius * share * (0.8 + 0.2 * Math.sin(t * 7 + start * 6));
    const y = wind.bottom + height * t;
    for (const side of [0, 1]) {
      points.push(Math.cos(angle) * far, y + side * wide, Math.sin(angle) * far);
      uv.push(t, side);
    }
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}
