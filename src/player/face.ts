import * as THREE from "three";
import { ball, LASH, lock, type Part } from "./HeroRig";

export interface EyeLook {
  iris: string; glow: string; shine?: string;
  /** Cao và ngang của mắt so với cỡ thường. */
  tall?: number; wide?: number;
  /** Đuôi mắt nhếch lên (dương) hay cụp xuống (âm). */
  slant?: number;
  apart?: number;
}

/** Đôi mắt: gắn vào khớp eyes để chớp được. Tâm ở giữa mặt, mặt nhìn về +z. */
export function eyePair({ iris, glow, shine = "#ffffff", tall = 1, wide = 1, slant = 0, apart = 0.073 }: EyeLook): Part[] {
  return [-1, 1].flatMap(side => {
    const x = side * apart, disc = (r: number, dx: number, dy: number, z: number, high: number): THREE.BufferGeometry => ball(r, x + dx, dy, z, wide, high * tall, 0.28);
    return [
      [disc(0.031, 0, 0, 0.1695, 1.22), LASH],
      [disc(0.0255, 0, -0.002, 0.173, 1.2), iris],
      [disc(0.0185, 0, -0.012 * tall, 0.1757, 0.95), glow],
      [disc(0.0125, 0, -0.001, 0.1775, 1.4), LASH],
      [disc(0.0095, 0.009, 0.0145 * tall, 0.1805, 1.05), shine], [disc(0.0048, -0.009, -0.0145 * tall, 0.1805, 1), shine],
      [new THREE.TorusGeometry(0.0335, 0.0068, 5, 10, Math.PI * 0.74).rotateZ(Math.PI * 0.13 + side * (0.05 + slant)).scale(wide, 1.08 * tall, 0.7).translate(x, 0.0025, 0.1735), LASH],
      [lock([[x + side * 0.024 * wide, 0.024 * tall, 0.1685], [x + side * 0.04 * wide, 0.028 * tall + slant * 0.05, 0.161], [x + side * 0.051 * wide, 0.034 * tall + slant * 0.12, 0.15]], 0.0078, [0, 0, 0]), LASH],
    ] as Part[];
  });
}

/** Đôi lông mày. inner, outer: độ cao đầu trong và đầu ngoài, tính từ tâm đầu. */
export const brows = (color: string, inner: number, outer: number, thick = 0.0085): Part[] => [-1, 1].map(side =>
  [lock([[side * 0.04, inner, 0.188], [side * 0.075, (inner + outer) / 2 + 0.009, 0.178], [side * 0.112, outer, 0.158]], thick), color] as Part);

/** Miệng cười: nét cong mảnh. */
export const smile = (color: string, x = 0, width = 0.022, y = 0.106): Part =>
  [new THREE.TorusGeometry(width, 0.0052, 4, 10, Math.PI * 0.75).rotateZ(Math.PI * 1.125).translate(x, y, 0.179), color];
