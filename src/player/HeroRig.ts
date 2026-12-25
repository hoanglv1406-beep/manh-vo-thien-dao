import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "../world/Batch";
import { hideWithoutOutline } from "../world/Outline";
import { patch, toon, viewInfo } from "../world/toon";

export const WOOD = "#b98350", WOOD_DARK = "#6b432a", CLOTH = "#f4efe0", LASH = "#2b1b24";

/** Độ dày viền, mét. */
const OUTLINE = 0.011;

export type JointName = "hips" | "torso" | "head" | "armL" | "foreL" | "armR" | "foreR" | "legL" | "shinL" | "legR" | "shinR" | "scarfA" | "scarfB" | "hairL" | "hairR" | "nape" | "ribbon" | "handL" | "handR";
export type Joints = Record<JointName, THREE.Bone>;
type Point = [x: number, y: number, z: number];

export type Part = [geometry: THREE.BufferGeometry, color: string];
export const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, r < 0.035 ? 8 : r < 0.1 ? 10 : 16, r < 0.035 ? 5 : r < 0.1 ? 7 : 11).scale(sx, sy, sz).translate(x, y, z);
export const limb = (top: number, bottom: number, length: number, y = 0) => new THREE.CylinderGeometry(top, bottom, length, 9).translate(0, y - length / 2, 0);
export const stick = (r: number, length: number) => new THREE.CylinderGeometry(r, r, length, 6);

/** Lọn tóc: dải dẹt thon nhọn về cuối, mặt dẹt áp vào tâm đầu. */
export function lock(path: [x: number, y: number, z: number][], width: number, center: [number, number, number] = [0, 0.18, 0]) {
  const curve = new THREE.CatmullRomCurve3(path.map(point => new THREE.Vector3(...point))), steps = 6, sides = 5, middle = new THREE.Vector3(...center);
  const vertex: number[] = [], index: number[] = [], at = new THREE.Vector3(), tangent = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps, size = width * (t < 0.35 ? 0.62 + 0.38 * Math.sin((t / 0.35) * Math.PI / 2) : Math.max(0.02, Math.cos(((t - 0.35) / 0.65) * Math.PI / 2) ** 0.75));
    curve.getPoint(t, at);
    curve.getTangent(t, tangent);
    side.crossVectors(tangent, out.subVectors(at, middle)).normalize();
    out.crossVectors(side, tangent).normalize();
    for (let j = 0; j < sides; j += 1) {
      const angle = (j / sides) * Math.PI * 2, wide = Math.cos(angle) * size, thick = Math.sin(angle) * size * 0.5;
      vertex.push(at.x + side.x * wide + out.x * thick, at.y + side.y * wide + out.y * thick, at.z + side.z * wide + out.z * thick);
      if (i === steps) continue;
      const a = i * sides + j, b = i * sides + ((j + 1) % sides);
      // Mặt trước phải quay ra ngoài: ngược chiều thì lọn tóc bị lớp viền tối trùm kín.
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(vertex, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

/**
 * Da mặt: bóng chuyển mềm và sáng hơn phần còn lại. Tóc và cằm vẫn đổ bóng lên mặt, nhưng chỉ nhẹ.
 * Áp dụng theo thuộc tính soft của đỉnh, nên cả người vẫn chung một lệnh vẽ.
 */
const softFace = <T extends THREE.Material>(material: T) => patch(material, "soft-face", shader => {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nattribute float soft;\nvarying float vSoft;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSoft = soft;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vSoft;")
    .replace("#include <lights_fragment_end>", /* glsl */ `
      #include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      {
        float facing = smoothstep(-0.7, 0.8, dot(normal, directionalLights[0].direction));
        vec3 gentle = directionalLights[0].color * BRDF_Lambert(diffuseColor.rgb) * mix(0.5, 0.86, facing);
        reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, max(gentle, reflectedLight.directDiffuse * 0.94), vSoft);
      }
      #endif`);
});

export interface RigPiece { bone: THREE.Bone; geometry: THREE.BufferGeometry; outline: boolean }

/** Gộp mọi mảnh thành một mesh có xương: cả người chỉ tốn 2 lệnh vẽ (thân, viền) thay vì hơn 30. */
export function skinPieces(group: THREE.Group, bones: THREE.Bone[], pieces: RigPiece[], body: THREE.Material, line: THREE.Material) {
  group.updateMatrixWorld(true);
  const skin = ({ bone, geometry }: RigPiece) => {
    const count = geometry.getAttribute("position").count, index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) { index[i * 4] = bones.indexOf(bone); weight[i * 4] = 1; }
    const skinned = geometry.clone().applyMatrix4(bone.matrixWorld);
    skinned.setAttribute("skinIndex", new THREE.BufferAttribute(index, 4));
    skinned.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));
    return skinned;
  };
  const skeleton = new THREE.Skeleton(bones);
  return ([[pieces, body], [pieces.filter(piece => piece.outline), line]] as const).map(([list, material]) => {
    const mesh = new THREE.SkinnedMesh(mergeGeometries(list.map(skin)), material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = material === body;
    group.add(mesh);
    return mesh;
  });
}

/** Đứng xa hơn chừng này mét thì viền mỏng hơn một điểm ảnh và bóng nằm ngoài vùng bóng: bỏ cả hai, còn một lệnh vẽ. */
const LINE_REACH = 48;
export function plainWhenFar(group: THREE.Object3D, away: number) {
  // skinPieces thêm thân rồi tới viền, đứng sau các xương.
  const [body, line] = group.children.slice(-2);
  body.castShadow = line.visible = away < LINE_REACH;
}

/** Lớp viền cho mesh có xương: phồng theo pháp tuyến, dày cố định theo mét. */
export const skinLine = (options: THREE.MeshBasicMaterialParameters = {}) => patch(hideWithoutOutline(new THREE.MeshBasicMaterial({ color: LASH, side: THREE.BackSide, ...options })), "viền nhân vật", shader => {
  shader.uniforms.outlinePower = viewInfo.outline;
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nuniform float outlinePower;")
    .replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${OUTLINE.toFixed(4)} * outlinePower;`);
});

export interface RigShape {
  name: string;
  /** Đùi, ống chân (tới gót), lưng, bề ngang vai. Mét. */
  thigh?: number; shin?: number; back?: number; shoulder?: number;
  /** Chỗ gắn các phần đung đưa. */
  hairSide?: Point; nape?: Point; ribbon?: Point; scarf?: Point; scarfLength?: number;
  /** Ba màu cánh diều, từ ngoài vào trong. */
  glider: readonly [string, string, string];
}

/** Phần chỉ cung thủ có: hai nửa dây cung, mũi tên cầm tay, và nửa chiều dài dây. */
export interface BowRig { cords: THREE.Bone[]; nock: THREE.Bone; cordLong: number }

/** Khung xương chung cho mọi nhân vật: mặt nhìn về +z, bàn chân ở y = 0. Mỗi người chỉ khác tỷ lệ và các mảnh gắn vào. */
export function createRig({ name, thigh = 0.33, shin = 0.39, back = 0.5, shoulder = 0.2, hairSide = [0.178, 0.25, 0.085], nape: napeAt = [0, 0.1, -0.19], ribbon: ribbonAt = [0, 0.372, -0.165], scarf = [0.07, 0.47, -0.13], scarfLength = 0.22, glider: sails }: RigShape) {
  const body = softFace(toon({ vertexColors: true, transparent: true })), line = skinLine({ transparent: true });
  const bones: THREE.Bone[] = [], pieces: RigPiece[] = [];
  const attach = (bone: THREE.Bone, parts: Part[], { outline = true, soft = 0 } = {}) => {
    const geometry = mergeGeometries(parts.map(([shape, color]) => paint(shape, color)));
    geometry.setAttribute("soft", new THREE.BufferAttribute(new Float32Array(geometry.getAttribute("position").count).fill(soft), 1));
    pieces.push({ bone, geometry, outline });
  };
  const joint = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    parent.add(bone);
    bones.push(bone);
    return bone;
  };

  const group = new THREE.Group(), hipsY = thigh + shin;
  group.name = name;
  const hips = joint(group, 0, hipsY, 0);
  const torso = joint(hips, 0, 0.02, 0);
  const head = joint(torso, 0, back, 0);
  const armL = joint(torso, shoulder, back - 0.08, 0), foreL = joint(armL, 0, -0.24, 0);
  const armR = joint(torso, -shoulder, back - 0.08, 0), foreR = joint(armR, 0, -0.24, 0);
  const legL = joint(hips, 0.095, 0, 0), shinL = joint(legL, 0, -thigh, 0);
  const legR = joint(hips, -0.095, 0, 0), shinR = joint(legR, 0, -thigh, 0);
  const [hx, hy, hz] = hairSide;
  const hairL = joint(head, hx, hy, hz), hairR = joint(head, -hx, hy, hz), nape = joint(head, ...napeAt), ribbon = joint(head, ...ribbonAt);
  const eyes = joint(head, 0, 0.168, 0);
  const scarfA = joint(torso, ...scarf), scarfB = joint(scarfA, 0, -scarfLength, 0);
  // Diều gỗ: gấp gọn sau lưng, và bản mở ra khi lượn.
  const pack = joint(torso, 0, 0.22, -0.2);
  pack.rotation.z = 0.5;
  const glider = joint(group, 0, 1.62, 0);
  // Vũ khí cầm tay, và bản cất gọn trên người khi không đánh.
  const handL = joint(foreL, 0, -0.225, 0), handR = joint(foreR, 0, -0.225, 0), stow = joint(torso, 0, 0.2, -0.2);

  return {
    group, hipsY, eyes, pack, glider, stow, attach, joint,
    joints: { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, scarfA, scarfB, hairL, hairR, nape, ribbon, handL, handR } as Joints,
    finish(bow: BowRig | null = null) {
      attach(pack, [
        [stick(0.018, 0.86).translate(0.03, 0, 0), WOOD], [stick(0.018, 0.86).translate(-0.03, 0, 0.012), WOOD],
        [new THREE.CylinderGeometry(0.052, 0.052, 0.62, 8).scale(1.25, 1, 0.8), sails[1]],
        [new THREE.CylinderGeometry(0.056, 0.056, 0.06, 8).scale(1.25, 1, 0.8).translate(0, 0.18, 0), sails[0]],
        [new THREE.CylinderGeometry(0.056, 0.056, 0.06, 8).scale(1.25, 1, 0.8).translate(0, -0.18, 0), sails[0]],
      ]);
      // Cánh diều mỏng nên không viền: lớp viền sẽ che mất màu vải ở mặt dưới.
      attach(glider, gliderParts(sails), { outline: false });
      skinPieces(group, bones, pieces, body, line);
      return {
        group, hipsY, eyes, pack, glider, stow, bow, joints: this.joints,
        setOpacity(value: number) {
          body.opacity = line.opacity = value;
          // Trong suốt mà vẫn đổ bóng đặc thì trông như bóng ma, nên giữ bóng: người chơi cần nó để ước lượng độ cao.
          for (const mesh of group.children) if (mesh instanceof THREE.SkinnedMesh) mesh.visible = value > 0.02;
        },
      };
    },
  };
}

export type Hero = ReturnType<ReturnType<typeof createRig>["finish"]>;

/** Cánh diều gỗ dáng chim én: hai cánh vải cong, khung tre, tay nắm ở y = 0. */
function gliderParts([main, middle, inner]: readonly [string, string, string]): Part[] {
  const parts: Part[] = [];
  const wing = (side: number, inset: number, lift: number) => {
    const full = 1.42, span = full - inset, columns = 7, points: number[] = [], index: number[] = [];
    for (let i = 0; i <= columns; i += 1) {
      // Độ cong tính theo vị trí thật trên cánh, nên các lớp vải nằm sát nhau, không đâm qua nhau.
      const t = i / columns, x = side * t * span, along = (t * span) / full;
      const y = 0.5 + 0.2 * Math.sin(along * Math.PI * 0.55) - 0.16 * along * along + lift;
      const nose = 0.46 - 0.34 * t - inset * 0.7, tail = -0.42 + 0.1 * Math.sin(t * Math.PI * 3) - 0.12 * t + inset * 0.5;
      points.push(x, y, nose, x, y - 0.03, tail, x, y - 0.02, nose, x, y - 0.05, tail);
      if (i === columns) continue;
      const a = i * 4, b = a + 4;
      const quad = (p: number, q: number, r: number, s: number) => (side > 0 ? index.push(p, q, r, r, q, s) : index.push(p, r, q, r, s, q));
      quad(a, a + 1, b, b + 1);
      quad(a + 3, a + 2, b + 3, b + 2);
      quad(a + 2, a, b + 2, b);
      quad(a + 1, a + 3, b + 1, b + 3);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    shape.setIndex(index);
    shape.computeVertexNormals();
    return shape;
  };
  for (const side of [-1, 1]) {
    parts.push([wing(side, 0, 0), main], [wing(side, 0.34, 0.035), middle], [wing(side, 0.72, 0.06), inner]);
    // Dây chằng xuống tay nắm
    const brace = stick(0.013, 0.8).rotateZ(side * -0.86).translate(side * 0.47, 0.3, 0.05);
    parts.push([brace, WOOD]);
  }
  parts.push([stick(0.022, 1.15).rotateX(Math.PI / 2).translate(0, 0.5, 0), WOOD_DARK]);
  parts.push([stick(0.018, 0.5).translate(0, 0.25, 0.02), WOOD]);
  parts.push([stick(0.021, 0.62).rotateZ(Math.PI / 2), WOOD_DARK]);
  return parts;
}
