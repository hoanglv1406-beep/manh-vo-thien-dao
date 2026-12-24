import * as THREE from "three";
import { seeded } from "../core/random";
import { COLORS, type IslandSpec } from "../data/world";

/** Mép đảo theo góc: lượn sóng để không tròn vo. */
export function rimRadius(spec: IslandSpec, angle: number) {
  const s = spec.seed;
  return spec.radius * (1 + 0.045 * Math.sin(3 * angle + s) + 0.03 * Math.sin(5 * angle + 2 * s) + 0.015 * Math.sin(9 * angle + 3 * s));
}

/** Khoảng cách tới mép, dương là còn ở trong đảo. */
export function insideRim(spec: IslandSpec, x: number, z: number) {
  const dx = x - spec.x, dz = z - spec.z;
  return rimRadius(spec, Math.atan2(dz, dx)) - Math.hypot(dx, dz);
}

/** Độ cao mặt đất. */
export function groundHeight(spec: IslandSpec, x: number, z: number) {
  const dx = x - spec.x, dz = z - spec.z;
  const share = Math.hypot(dx, dz) / rimRadius(spec, Math.atan2(dz, dx));
  const hills = Math.sin(x * 0.11 + spec.seed) * Math.cos(z * 0.09) + 0.5 * Math.sin(x * 0.21 + z * 0.16);
  return spec.y + spec.bumps * hills - 0.4 * THREE.MathUtils.smoothstep(share, 0.93, 1);
}

/** Mặt trên và phần đá bên dưới. Hai phần dùng chung đúng một vành mép nên khối luôn kín. */
export function islandGeometry(spec: IslandSpec) {
  const { rings, sides } = spec;
  const topPoints: number[] = [], uv: number[] = [], index: number[] = [];
  const size = spec.radius * 2.4;
  const add = (x: number, z: number) => {
    topPoints.push(x, groundHeight(spec, x, z), z);
    uv.push((x - spec.x) / size + 0.5, (z - spec.z) / size + 0.5);
  };
  add(spec.x, spec.z);
  for (let ring = 1; ring <= rings; ring += 1) {
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2, far = rimRadius(spec, angle) * (ring / rings);
      add(spec.x + Math.cos(angle) * far, spec.z + Math.sin(angle) * far);
    }
  }
  const at = (ring: number, side: number) => (ring === 0 ? 0 : 1 + (ring - 1) * sides + (side % sides));
  for (let side = 0; side < sides; side += 1) {
    index.push(0, at(1, side + 1), at(1, side));
    for (let ring = 1; ring < rings; ring += 1) {
      const a = at(ring, side), b = at(ring, side + 1), c = at(ring + 1, side), d = at(ring + 1, side + 1);
      index.push(a, b, c, b, d, c);
    }
  }
  const top = new THREE.BufferGeometry();
  top.setAttribute("position", new THREE.Float32BufferAttribute(topPoints, 3));
  top.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  top.setIndex(index);
  top.computeVertexNormals();

  const random = seeded(spec.seed * 1000), layers = 7, loops: THREE.Vector3[][] = [];
  for (let layer = 0; layer <= layers; layer += 1) {
    const t = layer / layers, loop: THREE.Vector3[] = [];
    for (let side = 0; side < sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2, rim = rimRadius(spec, angle);
      const x = spec.x + Math.cos(angle) * rim, z = spec.z + Math.sin(angle) * rim;
      const edge = new THREE.Vector3(x, groundHeight(spec, x, z), z);
      if (layer > 0) {
        const shrink = layer === layers ? 0 : Math.pow(1 - t, 0.75) * (0.93 + random() * 0.12);
        edge.set(spec.x + (x - spec.x) * shrink, edge.y - spec.depth * Math.pow(t, 1.15) * (layer === layers ? 1 : 0.88 + random() * 0.24), spec.z + (z - spec.z) * shrink);
        if (layer === layers) edge.y = spec.y - spec.depth;
      }
      loop.push(edge);
    }
    loops.push(loop);
  }
  const under = facets(loops, (_, layer) => pick(layer === 0 ? COLORS.soil : COLORS.rock, random()));
  return { top, under };
}

const pick = (list: string[], share: number) => list[Math.floor(share * list.length) % list.length];

/**
 * Bề mặt đá nhiều cạnh từ các vòng điểm xếp từ trên xuống. Mặt quay ra ngoài.
 * color nhận pháp tuyến và số thứ tự tầng.
 */
export function facets(loops: THREE.Vector3[][], color: (normal: THREE.Vector3, layer: number) => string) {
  const points: number[] = [], colors: number[] = [], tint = new THREE.Color(), triangle = new THREE.Triangle(), normal = new THREE.Vector3();
  const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, layer: number) => {
    if (triangle.set(a, b, c).getArea() < 1e-5) return;
    tint.set(color(triangle.getNormal(normal), layer));
    for (const point of [a, b, c]) {
      points.push(point.x, point.y, point.z);
      colors.push(tint.r, tint.g, tint.b);
    }
  };
  for (let layer = 0; layer < loops.length - 1; layer += 1) {
    const upper = loops[layer], lower = loops[layer + 1], sides = upper.length;
    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides;
      face(upper[side], upper[next], lower[side], layer);
      face(upper[next], lower[next], lower[side], layer);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
