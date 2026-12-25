import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CHEST, type ChestSpec } from "../data/adventure";
import { skinLine, skinPieces, type Part, type RigPiece } from "../player/HeroRig";
import { paint } from "../world/Batch";
import { drawNearPieces } from "../world/Place";
import { patch, toon } from "../world/toon";
import { CHEST_COLORS, GOLD, GOLD_DARK } from "./props";

/** Xa hơn chừng này mét thì không vẽ nữa: món nào cũng chỉ còn vài điểm ảnh. */
const DRAW_REACH = 48, LINE_REACH = 26;

/** Nắp rương bật mở, quá đà một chút rồi về. */
export function moveLid(lid: { bone: THREE.Bone; open: number }, opened: boolean, dt: number) {
  lid.open = opened ? Math.min(1, lid.open + dt / CHEST.openTime) : 0;
  lid.bone.rotation.x = -(1.85 * THREE.MathUtils.smoothstep(lid.open, 0, 0.7) - 0.2 * THREE.MathUtils.smoothstep(lid.open, 0.7, 1));
}

/** Gom mọi món động của một vùng thành một SkinnedMesh: bao nhiêu món cũng chỉ ba lệnh vẽ (thân, viền, bóng). */
export class PropRig {
  private readonly bones: THREE.Bone[] = [];
  private readonly pieces: RigPiece[] = [];

  constructor(private readonly group: THREE.Group) {}

  readonly joint = (parent: THREE.Object3D, x: number, y: number, z: number, turn = 0) => {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    bone.rotation.y = turn;
    parent.add(bone);
    this.bones.push(bone);
    return bone;
  };

  readonly attach = (bone: THREE.Bone, parts: Part[], { glow = 0, outline = true } = {}) => {
    const geometry = mergeGeometries(parts.map(([shape, color]) => paint(shape, color)));
    geometry.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(geometry.getAttribute("position").count).fill(glow), 1));
    this.pieces.push({ bone, geometry, outline });
  };

  /** Rương có nắp mở được. Trả về xương của nắp. */
  chest({ spec, at }: { spec: ChestSpec; at: THREE.Vector3 }) {
    const { width: w, height: h, depth: d } = CHEST, half = d / 2, { joint, attach } = this;
    // Bản lề ở mép sau của rương
    const box = joint(this.group, at.x - Math.sin(spec.turn) * half, at.y, at.z - Math.cos(spec.turn) * half, spec.turn), bone = joint(box, 0, h, 0), [main, dark] = CHEST_COLORS[spec.kind];
    const slab = (wide: number, high: number, deep: number, x: number, y: number) => new THREE.BoxGeometry(wide, high, deep).translate(x, y, half);
    attach(box, [
      [slab(w, h + 0.12, d, 0, h / 2 - 0.06), main], [slab(w - 0.1, 0.02, d - 0.1, 0, h + 0.004), "#3a2530"], [slab(w + 0.05, 0.09, d + 0.06, 0, 0.035), dark],
      ...[-w / 2 + 0.09, w / 2 - 0.09].map(x => [slab(0.1, h + 0.14, d + 0.05, x, h / 2 - 0.06), GOLD_DARK] as Part),
    ]);
    const vault = (radius: number, long: number, x: number) => new THREE.CylinderGeometry(radius, radius, long, 9, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.72, 1).translate(x, 0.015, half);
    attach(bone, [
      [vault(half, w, 0), main], [new THREE.BoxGeometry(w - 0.02, 0.03, d - 0.02).translate(0, 0.012, half), "#5a3a2a"],
      ...[-w / 2 + 0.09, w / 2 - 0.09].map(x => [vault(half + 0.025, 0.1, x), GOLD_DARK] as Part),
      [new THREE.BoxGeometry(0.17, 0.2, 0.06).translate(0, -0.02, d + 0.01), GOLD],
    ]);
    return bone;
  }

  /** Ba cánh pha lê của Mảnh Lõi Gió. */
  shard(at: THREE.Vector3) {
    const bone = this.joint(this.group, at.x, at.y + 1.3, at.z);
    this.attach(bone, [
      [new THREE.OctahedronGeometry(0.3, 0).scale(0.7, 1.7, 0.7), "#7ff0dc"], [new THREE.OctahedronGeometry(0.17, 0).scale(0.7, 1.8, 0.7).rotateZ(0.5).translate(0.24, -0.12, 0.05), "#b9fff0"],
      [new THREE.OctahedronGeometry(0.15, 0).scale(0.7, 1.7, 0.7).rotateZ(-0.6).translate(-0.22, -0.16, -0.04), "#54d6c4"],
    ], { glow: 0.75 });
    return bone;
  }

  /** Gộp hết. always: món to, luôn vẽ dù ở xa. roving: món biết đi, kèm chỗ hiện tại của nó. Trả về hàm gọi mỗi khung để chỉ gửi món ở gần. */
  finish(always: readonly THREE.Bone[] = [], roving = new Map<THREE.Bone, THREE.Vector3>()) {
    const { group, bones, pieces } = this;
    const body = patch(toon({ vertexColors: true, side: THREE.DoubleSide }), "vật khám phá", shader => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float glow;\nvarying float vGlow;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGlow;")
        .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.25, vGlow);\n#include <opaque_fragment>");
    });
    group.updateMatrixWorld(true);
    const placed = pieces.map(({ bone, geometry, outline }) => ({
      at: roving.get(bone) ?? new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld), count: geometry.getAttribute("position").count, reach: always.includes(bone) ? Infinity : DRAW_REACH, outline,
    }));
    const [things, line] = skinPieces(group, bones, pieces, body, skinLine({ color: "#2b1b24" }));
    const sift = [drawNearPieces(things, placed), drawNearPieces(line, placed.filter(piece => piece.outline).map(piece => ({ ...piece, reach: LINE_REACH })))];
    return (eye: THREE.Vector3) => { for (const each of sift) each(eye); };
  }
}
