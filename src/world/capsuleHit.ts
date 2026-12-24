import * as THREE from "three";
import type { Capsule } from "three/addons/math/Capsule.js";

const plane = new THREE.Plane();
const axisPoint = new THREE.Vector3();
const surfacePoint = new THREE.Vector3();
const axis = new THREE.Vector3();
const edge = new THREE.Vector3();
const gap = new THREE.Vector3();

/**
 * Va chạm giữa viên nang và mặt trước của tam giác, theo điểm GẦN NHẤT.
 * Octree.triangleCapsuleIntersect có sẵn trả về cạnh đầu tiên chạm phải, nên một gờ thấp 5 cm
 * bị coi là tường và chặn người ở chân cầu thang.
 * Trả về độ lún (0 nếu không chạm) và ghi pháp tuyến đẩy ra vào normal.
 */
export function capsuleTriangleDepth(capsule: Capsule, triangle: THREE.Triangle, normal: THREE.Vector3): number {
  const { start, end, radius } = capsule, { a, b, c } = triangle;
  triangle.getPlane(plane);
  const d1 = plane.distanceToPoint(start), d2 = plane.distanceToPoint(end);
  if ((d1 > radius && d2 > radius) || (d1 < 0 && d2 < 0)) return 0;

  // Trục viên nang cắt ngang mặt: đẩy hẳn ra phía trước.
  if (d1 * d2 < 0) {
    axisPoint.lerpVectors(start, end, d1 / (d1 - d2));
    if (triangle.containsPoint(axisPoint)) {
      normal.copy(plane.normal);
      return radius - Math.min(d1, d2);
    }
  }

  let nearest = radius * radius;
  let found = false;
  const consider = (onAxis: THREE.Vector3, onSurface: THREE.Vector3) => {
    const distance = onAxis.distanceToSquared(onSurface);
    if (distance >= nearest) return;
    nearest = distance;
    normal.subVectors(onAxis, onSurface);
    found = true;
  };
  for (const [point, side] of [[start, d1], [end, d2]] as const) {
    if (side >= 0 && side < radius) consider(point, triangle.closestPointToPoint(point, surfacePoint));
  }
  closestOnSegments(start, end, a, b);
  consider(axisPoint, surfacePoint);
  closestOnSegments(start, end, b, c);
  consider(axisPoint, surfacePoint);
  closestOnSegments(start, end, c, a);
  consider(axisPoint, surfacePoint);
  if (!found) return 0;

  const distance = Math.sqrt(nearest);
  if (distance < 1e-6) normal.copy(plane.normal);
  else normal.divideScalar(distance);
  // Mặt sau không đẩy: khối rắn kín luôn có mặt trước lo việc đó.
  if (normal.dot(plane.normal) < 0) return 0;
  return radius - distance;
}

/** Cặp điểm gần nhau nhất của hai đoạn thẳng, ghi vào axisPoint và surfacePoint. */
function closestOnSegments(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3) {
  axis.subVectors(q1, p1);
  edge.subVectors(q2, p2);
  gap.subVectors(p1, p2);
  const lengthAxis = axis.dot(axis), lengthEdge = edge.dot(edge), f = edge.dot(gap), c = axis.dot(gap), b = axis.dot(edge);
  const denominator = lengthAxis * lengthEdge - b * b;
  const clamp = THREE.MathUtils.clamp;
  let s = denominator > 1e-10 ? clamp((b * f - c * lengthEdge) / denominator, 0, 1) : 0;
  let t = (b * s + f) / lengthEdge;
  if (t < 0) { t = 0; s = clamp(-c / lengthAxis, 0, 1); }
  else if (t > 1) { t = 1; s = clamp((b - c) / lengthAxis, 0, 1); }
  axisPoint.copy(p1).addScaledVector(axis, s);
  surfacePoint.copy(p2).addScaledVector(edge, t);
}
