import * as THREE from "three";
import { limb, stick, type Part } from "../../player/HeroRig";

/** Bù nhìn rơm giữ ruộng. Con thật và con giả dùng chung khối này nên nhìn gần như nhau: con thật có sẻ đậu, con giả khẽ xoay đầu. */
export const DOLL = { hip: 0.78, neck: 0.62, shoulder: { x: 0.22, y: 0.48 }, spread: 1.42 };
const STRAW = ["#e6c56e", "#cfa850"], SHIRT = "#7f93a8", SHIRT_DARK = "#66798f", PATCH = "#c98a5a", ROPE = "#8f7a55", POLE = "#7a5a3c", HAT = "#e9d8a4", HAT_DARK = "#b99a5c", BUTTON = "#33262b";

const tuft = (x: number, y: number, z: number, size: number, rx: number, rz: number) => new THREE.ConeGeometry(size * 0.42, size, 4, 1, true).rotateX(rx).rotateZ(rz).translate(x, y, z);
const ringOf = (count: number, build: (a: number, i: number) => THREE.BufferGeometry): Part[] => Array.from({ length: count }, (_, i) => [build((i / count) * Math.PI * 2, i), STRAW[i % 2]]);

/** Các mảnh trong hệ tọa độ của từng khớp: cọc và thân ở hông, đầu ở cổ, tay ở vai, tay thõng xuống. */
export function strawDoll() {
  const pole: Part[] = [[limb(0.045, 0.04, DOLL.hip + 0.2, 0.05), POLE]];
  const body: Part[] = [
    [new THREE.CylinderGeometry(0.22, 0.18, 0.48, 8).scale(1, 1, 0.8).translate(0, 0.3, 0), SHIRT],
    [new THREE.CylinderGeometry(0.19, 0.28, 0.24, 8, 1, true).scale(1, 1, 0.85).translate(0, 0, 0), SHIRT_DARK],
    [new THREE.CylinderGeometry(0.2, 0.2, 0.05, 8).scale(1, 1, 0.84).translate(0, 0.11, 0), ROPE],
    [new THREE.BoxGeometry(0.13, 0.12, 0.02).rotateZ(0.2).translate(0.07, 0.36, 0.17), PATCH],
    ...ringOf(6, a => tuft(Math.sin(a) * 0.17, -0.14, Math.cos(a) * 0.15, 0.22, Math.PI + Math.cos(a) * 0.3, -Math.sin(a) * 0.3)),
    ...ringOf(5, a => tuft(Math.sin(a) * 0.12, 0.57, Math.cos(a) * 0.1, 0.14, Math.cos(a) * 1.1, -Math.sin(a) * 1.1)),
  ];
  const head: Part[] = [
    [new THREE.SphereGeometry(0.2, 9, 6).scale(1, 0.95, 0.95).translate(0, 0.16, 0), "#dcc083"],
    [new THREE.TorusGeometry(0.11, 0.022, 3, 7).rotateX(Math.PI / 2).translate(0, 0.005, 0), ROPE],
    [new THREE.ConeGeometry(0.4, 0.25, 12, 1).rotateX(-0.08).translate(0, 0.39, -0.01), HAT],
    [new THREE.TorusGeometry(0.395, 0.013, 3, 12).rotateX(Math.PI / 2 - 0.08).translate(0, 0.267, 0), HAT_DARK],
  ];
  /** Cúc mắt và miệng khâu. */
  const face: Part[] = [
    ...[-1, 1].map(side => [new THREE.CylinderGeometry(0.036, 0.036, 0.02, 7).rotateX(Math.PI / 2).rotateY(side * 0.4).translate(side * 0.075, 0.19, 0.178), BUTTON] as Part),
    [new THREE.BoxGeometry(0.13, 0.014, 0.02).translate(0, 0.09, 0.174), BUTTON],
    ...[-0.045, 0, 0.045].map(x => [new THREE.BoxGeometry(0.012, 0.045, 0.02).translate(x, 0.09, 0.177), BUTTON] as Part),
  ];
  const arm = (): Part[] => [[limb(0.06, 0.082, 0.36), SHIRT], [stick(0.028, 0.5).translate(0, -0.22, 0), POLE], ...ringOf(4, a => tuft(Math.sin(a) * 0.045, -0.43, Math.cos(a) * 0.045, 0.2, Math.PI + Math.cos(a) * 0.35, -Math.sin(a) * 0.35))];
  return { pole, body, head, face, arm };
}
