import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { paint } from "../world/Batch";
import { hideWithoutOutline } from "../world/Outline";
import { patch, toon, viewInfo } from "../world/toon";

const SKIN = "#f6cba4", SKIN_WARM = "#eab48c", HAIR = "#3a2430", HAIR_LIGHT = "#4d3040", LASH = "#2b1b24", TUNIC = "#2f9c95", TUNIC_DARK = "#237a76", TRIM = "#f4efe0", SASH = "#e4573d", SCARF = "#f2b134";
const TROUSERS = "#5b4a63", SANDAL = "#7a4a2b", WOOD = "#b98350", WOOD_DARK = "#6b432a", CLOTH = "#f4efe0";

/** Độ dày viền, mét. */
const OUTLINE = 0.011;

export type JointName = "hips" | "torso" | "head" | "armL" | "foreL" | "armR" | "foreR" | "legL" | "shinL" | "legR" | "shinR" | "scarfA" | "scarfB" | "hairL" | "hairR" | "nape" | "ribbon";
export type Joints = Record<JointName, THREE.Bone>;

type Part = [geometry: THREE.BufferGeometry, color: string];
const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, r < 0.035 ? 8 : r < 0.1 ? 10 : 16, r < 0.035 ? 5 : r < 0.1 ? 7 : 11).scale(sx, sy, sz).translate(x, y, z);
const limb = (top: number, bottom: number, length: number, y = 0) => new THREE.CylinderGeometry(top, bottom, length, 9).translate(0, y - length / 2, 0);
const stick = (r: number, length: number) => new THREE.CylinderGeometry(r, r, length, 6);

/** Lọn tóc: dải dẹt thon nhọn về cuối, mặt dẹt áp vào tâm đầu. */
function lock(path: [x: number, y: number, z: number][], width: number, center: [number, number, number] = [0, 0.18, 0]) {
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
      index.push(a, b, a + sides, b, b + sides, a + sides);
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

/** Lam: thợ sửa diều. Dựng bằng khối đơn giản có khớp, mặt nhìn về +z, bàn chân ở y = 0. */
export function createLam() {
  const body = softFace(toon({ vertexColors: true, transparent: true }));
  const line = patch(hideWithoutOutline(new THREE.MeshBasicMaterial({ color: "#2b1b24", side: THREE.BackSide, transparent: true })), "viền Lam", shader => {
    shader.uniforms.outlinePower = viewInfo.outline;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float outlinePower;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n transformed += normalize(normal) * ${OUTLINE.toFixed(4)} * outlinePower;`);
  });

  const bones: THREE.Bone[] = [], pieces: { bone: THREE.Bone; geometry: THREE.BufferGeometry; outline: boolean }[] = [];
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

  const group = new THREE.Group();
  group.name = "Lam";
  const hips = joint(group, 0, 0.72, 0);
  const torso = joint(hips, 0, 0.02, 0);
  const head = joint(torso, 0, 0.5, 0);
  const armL = joint(torso, 0.2, 0.42, 0), foreL = joint(armL, 0, -0.24, 0);
  const armR = joint(torso, -0.2, 0.42, 0), foreR = joint(armR, 0, -0.24, 0);
  const legL = joint(hips, 0.095, 0, 0), shinL = joint(legL, 0, -0.33, 0);
  const legR = joint(hips, -0.095, 0, 0), shinR = joint(legR, 0, -0.33, 0);
  const hairL = joint(head, 0.178, 0.25, 0.085), hairR = joint(head, -0.178, 0.25, 0.085), nape = joint(head, 0, 0.1, -0.19), ribbon = joint(head, 0, 0.372, -0.165);
  const eyes = joint(head, 0, 0.168, 0);
  const scarfA = joint(torso, 0.07, 0.47, -0.13), scarfB = joint(scarfA, 0, -0.22, 0);

  attach(hips, [
    [ball(0.165, 0, 0, 0, 1.05, 0.72, 0.85), TROUSERS],
    // Tà áo xẻ hai bên
    [new THREE.CylinderGeometry(0.165, 0.235, 0.24, 12, 1, true).scale(1, 1, 0.82).translate(0, -0.05, 0), TUNIC],
    [new THREE.CylinderGeometry(0.236, 0.24, 0.03, 12, 1, true).scale(1, 1, 0.82).translate(0, -0.17, 0), TRIM],
  ]);
  attach(torso, [
    [new THREE.CylinderGeometry(0.175, 0.155, 0.4, 12).scale(1, 1, 0.76).translate(0, 0.24, 0), TUNIC],
    [ball(0.178, 0, 0.42, 0, 1.08, 0.45, 0.78), TUNIC],
    [new THREE.CylinderGeometry(0.172, 0.176, 0.085, 12).scale(1, 1, 0.82).translate(0, 0.055, 0), SASH],
    [ball(0.045, 0.1, 0.05, 0.13), SASH],
    [new THREE.BoxGeometry(0.035, 0.34, 0.02).translate(0, 0.27, 0.132), TUNIC_DARK],
    [ball(0.016, 0, 0.36, 0.142), TRIM], [ball(0.016, 0, 0.27, 0.142), TRIM], [ball(0.016, 0, 0.18, 0.138), TRIM],
    [limb(0.06, 0.065, 0.1, 0.55), SKIN],
    [new THREE.TorusGeometry(0.095, 0.046, 7, 14).rotateX(Math.PI / 2).translate(0, 0.475, 0), SCARF],
    // Túi đồ nghề và cuộn dây diều
    [new THREE.BoxGeometry(0.13, 0.13, 0.07).translate(-0.17, -0.02, 0.06), WOOD_DARK],
    [stick(0.055, 0.1).rotateX(Math.PI / 2).translate(0.2, -0.02, 0.02), WOOD],
  ]);
  attach(head, [
    [ball(0.19, 0, 0.18, 0, 1, 1.02, 0.96), SKIN],
    [ball(0.03, 0.19, 0.17, 0), SKIN], [ball(0.03, -0.19, 0.17, 0), SKIN],
  ], { soft: 1 });
  // Tóc ngắn, búi cao cài que tre. Mái và gáy là nhiều lọn vuốt nhọn.
  attach(head, [
    [new THREE.SphereGeometry(0.208, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(-0.42).translate(0, 0.2, -0.012), HAIR],
    [ball(0.202, 0, 0.158, -0.055, 1, 1, 0.82), HAIR],
    [lock([[0.015, 0.392, 0.05], [0.09, 0.352, 0.16], [0.148, 0.232, 0.162]], 0.046), HAIR],
    [lock([[0.02, 0.394, 0.06], [0.055, 0.35, 0.185], [0.062, 0.238, 0.2]], 0.04), HAIR_LIGHT],
    [lock([[0.01, 0.396, 0.06], [-0.012, 0.36, 0.19], [-0.004, 0.252, 0.21]], 0.034), HAIR],
    [lock([[0, 0.394, 0.06], [-0.075, 0.355, 0.175], [-0.082, 0.236, 0.194]], 0.044), HAIR_LIGHT],
    [lock([[-0.01, 0.392, 0.05], [-0.118, 0.34, 0.135], [-0.168, 0.226, 0.13]], 0.046), HAIR],
    // Lọn chải ngược từ thái dương ra búi
    ...([-1, 1] as const).flatMap(side => [
      [lock([[side * 0.196, 0.24, 0.05], [side * 0.185, 0.34, -0.03], [side * 0.05, 0.41, -0.09]], 0.036), side > 0 ? HAIR : HAIR_LIGHT],
      [lock([[side * 0.2, 0.17, -0.06], [side * 0.16, 0.33, -0.14], [side * 0.03, 0.4, -0.11]], 0.034), HAIR],
    ] as Part[]),
    // Sau đầu: các lọn vuốt từ gáy lên búi
    ...[-0.12, -0.06, 0, 0.06, 0.12].map((x, i) => [
      lock([[x * 1.25, 0.09, -0.2 + Math.abs(x) * 0.55], [x * 1.15, 0.24, -0.222 + Math.abs(x) * 0.5], [x * 0.25, 0.395, -0.135]], 0.036), i % 2 ? HAIR : HAIR_LIGHT] as Part),
    [ball(0.088, 0, 0.43, -0.09, 1, 0.92, 1), HAIR],
    [new THREE.TorusGeometry(0.066, 0.026, 6, 14, Math.PI * 1.5).rotateX(Math.PI / 2).rotateY(0.6).translate(0, 0.452, -0.09), HAIR_LIGHT],
    [lock([[0.03, 0.47, -0.05], [-0.03, 0.525, -0.08], [-0.085, 0.49, -0.13]], 0.026), HAIR],
    [new THREE.TorusGeometry(0.064, 0.02, 6, 14).rotateX(1.1).translate(0, 0.37, -0.075), SASH],
    [stick(0.011, 0.34).rotateZ(1.15).translate(0, 0.44, -0.09), WOOD],
    [ball(0.018, -0.155, 0.509, -0.09), SCARF],
  ]);
  attach(hairL, [[lock([[-0.004, 0.03, -0.012], [0.03, -0.07, 0.008], [0.004, -0.225, 0.022]], 0.034), HAIR], [lock([[0.004, 0, -0.04], [0.026, -0.08, -0.03], [0.02, -0.17, -0.02]], 0.028), HAIR_LIGHT]]);
  attach(hairR, [[lock([[0.004, 0.03, -0.012], [-0.03, -0.07, 0.008], [-0.004, -0.225, 0.022]], 0.034), HAIR], [lock([[-0.004, 0, -0.04], [-0.026, -0.08, -0.03], [-0.02, -0.17, -0.02]], 0.028), HAIR_LIGHT]]);
  attach(nape, [-0.13, -0.066, 0, 0.066, 0.13].map((x, i) => [
    lock([[x, 0.06, 0.035 + Math.abs(x) * 0.5], [x * 1.12, -0.06, -0.006 + Math.abs(x) * 0.45], [x * 1.25, -0.17 - (i % 2) * 0.03, -0.028 + Math.abs(x) * 0.4]], 0.042), i % 2 ? HAIR_LIGHT : HAIR] as Part));
  attach(ribbon, [
    [lock([[0.012, 0.005, -0.02], [0.05, -0.05, -0.1], [0.066, -0.19, -0.15]], 0.026), SASH], [lock([[-0.012, 0.005, -0.02], [-0.04, -0.06, -0.105], [-0.036, -0.25, -0.16]], 0.026), SASH],
  ]);

  // Mắt có xương riêng để chớp: xương dẹt theo chiều cao thì cả mắt khép lại thành một nét.
  attach(eyes, [-1, 1].flatMap(side => {
    const x = side * 0.073, disc = (r: number, dx: number, dy: number, z: number, tall: number): THREE.BufferGeometry => ball(r, x + dx, dy, z, 1, tall, 0.28);
    return [
      [disc(0.031, 0, 0, 0.1695, 1.38), LASH],
      [disc(0.0255, 0, -0.002, 0.173, 1.36), "#7a452c"],
      [disc(0.0185, 0, -0.013, 0.1757, 1.0), "#c27a42"],
      [disc(0.0125, 0, -0.001, 0.1775, 1.5), LASH],
      [disc(0.0095, 0.009, 0.0165, 0.1805, 1.1), "#ffffff"], [disc(0.0048, -0.009, -0.0165, 0.1805, 1), "#ffe9cf"],
      // Mi trên đậm, đuôi hất ra ngoài
      [new THREE.TorusGeometry(0.0335, 0.0062, 5, 10, Math.PI * 0.74).rotateZ(Math.PI * 0.13).scale(1, 1.22, 0.7).translate(x, 0.0035, 0.1735), LASH],
      [lock([[x + side * 0.026, 0.022, 0.1685], [x + side * 0.039, 0.024, 0.161], [x + side * 0.048, 0.034, 0.152]], 0.0072, [0, 0, 0]), LASH],
    ] as Part[];
  }), { outline: false, soft: 1 });
  attach(head, [
    ...[-1, 1].map(side => [lock([[side * 0.045, 0.2285, 0.186], [side * 0.075, 0.2385, 0.178], [side * 0.108, 0.2275, 0.16]], 0.0075), HAIR] as Part),
    [ball(0.026, 0.115, 0.112, 0.1445, 1, 0.55, 0.4), "#f3a488"], [ball(0.026, -0.115, 0.112, 0.1445, 1, 0.55, 0.4), "#f3a488"],
    [ball(0.011, 0, 0.138, 0.186, 1, 0.8, 0.7), SKIN_WARM],
    [new THREE.TorusGeometry(0.026, 0.0052, 4, 10, Math.PI * 0.9).rotateZ(Math.PI * 1.05).translate(0, 0.104, 0.179), "#a3433a"],
  ], { outline: false, soft: 1 });
  attach(scarfA, [[new THREE.BoxGeometry(0.1, 0.23, 0.022).translate(0, -0.11, 0), SCARF]]);
  attach(scarfB, [[new THREE.BoxGeometry(0.115, 0.22, 0.02).translate(0, -0.11, 0), SCARF], [new THREE.BoxGeometry(0.117, 0.03, 0.022).translate(0, -0.2, 0), SASH]]);
  for (const [upper, fore] of [[armL, foreL], [armR, foreR]]) {
    attach(upper, [[ball(0.068, 0, 0, 0), TUNIC], [limb(0.062, 0.066, 0.23), TUNIC], [limb(0.069, 0.071, 0.03, -0.2), TRIM]]);
    attach(fore, [[ball(0.042, 0, 0, 0), SKIN], [limb(0.042, 0.036, 0.19), SKIN], [limb(0.043, 0.041, 0.05, -0.13), SASH], [ball(0.05, 0, -0.225, 0, 0.85, 1.1, 0.95), SKIN]], { soft: 0.7 });
  }
  for (const [thigh, shin] of [[legL, shinL], [legR, shinR]]) {
    attach(thigh, [[limb(0.086, 0.076, 0.33), TROUSERS], [ball(0.074, 0, -0.33, 0), TROUSERS]]);
    attach(shin, [
      [limb(0.077, 0.08, 0.14), TROUSERS], [limb(0.082, 0.082, 0.03, -0.12), TRIM], [limb(0.05, 0.043, 0.24, -0.12), SKIN],
      [ball(0.062, 0, -0.345, 0.035, 0.8, 0.5, 1.45), SKIN], [new THREE.BoxGeometry(0.105, 0.026, 0.22).translate(0, -0.377, 0.035), SANDAL],
      [new THREE.BoxGeometry(0.108, 0.03, 0.035).translate(0, -0.335, 0.06), SANDAL],
    ]);
  }

  // Diều gỗ: gấp gọn sau lưng, và bản mở ra khi lượn
  const pack = joint(torso, 0, 0.22, -0.2);
  pack.rotation.z = 0.5;
  attach(pack, [
    [stick(0.018, 0.86).translate(0.03, 0, 0), WOOD], [stick(0.018, 0.86).translate(-0.03, 0, 0.012), WOOD],
    [new THREE.CylinderGeometry(0.052, 0.052, 0.62, 8).scale(1.25, 1, 0.8), CLOTH],
    [new THREE.CylinderGeometry(0.056, 0.056, 0.06, 8).scale(1.25, 1, 0.8).translate(0, 0.18, 0), SASH],
    [new THREE.CylinderGeometry(0.056, 0.056, 0.06, 8).scale(1.25, 1, 0.8).translate(0, -0.18, 0), SASH],
  ]);
  const glider = joint(group, 0, 1.62, 0);
  // Cánh diều mỏng nên không viền: lớp viền sẽ che mất màu vải ở mặt dưới.
  attach(glider, gliderParts(), { outline: false });

  // Gộp mọi mảnh thành một mesh có xương: cả người chỉ tốn 2 lệnh vẽ (thân, viền) thay vì hơn 30.
  group.updateMatrixWorld(true);
  const skin = ({ bone, geometry }: (typeof pieces)[number]) => {
    const count = geometry.getAttribute("position").count, index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
    for (let i = 0; i < count; i += 1) { index[i * 4] = bones.indexOf(bone); weight[i * 4] = 1; }
    const skinned = geometry.clone().applyMatrix4(bone.matrixWorld);
    skinned.setAttribute("skinIndex", new THREE.BufferAttribute(index, 4));
    skinned.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4));
    return skinned;
  };
  const skeleton = new THREE.Skeleton(bones);
  for (const [list, material] of [[pieces, body], [pieces.filter(piece => piece.outline), line]] as const) {
    const mesh = new THREE.SkinnedMesh(mergeGeometries(list.map(skin)), material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = material === body;
    group.add(mesh);
  }

  return {
    group, glider, pack, eyes,
    joints: { hips, torso, head, armL, foreL, armR, foreR, legL, shinL, legR, shinR, scarfA, scarfB, hairL, hairR, nape, ribbon } as Joints,
    setOpacity(value: number) {
      group.visible = value > 0.02;
      body.opacity = line.opacity = value;
      // Trong suốt mà vẫn đổ bóng đặc thì trông như bóng ma, nên giữ bóng: người chơi cần nó để ước lượng độ cao.
    },
  };
}

/** Cánh diều gỗ dáng chim én: hai cánh vải cong, khung tre, tay nắm ở y = 0. */
function gliderParts(): Part[] {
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
    parts.push([wing(side, 0, 0), SASH], [wing(side, 0.34, 0.035), CLOTH], [wing(side, 0.72, 0.06), SCARF]);
    // Dây chằng xuống tay nắm
    const brace = stick(0.013, 0.8).rotateZ(side * -0.86).translate(side * 0.47, 0.3, 0.05);
    parts.push([brace, WOOD]);
  }
  parts.push([stick(0.022, 1.15).rotateX(Math.PI / 2).translate(0, 0.5, 0), WOOD_DARK]);
  parts.push([stick(0.018, 0.5).translate(0, 0.25, 0.02), WOOD]);
  parts.push([stick(0.021, 0.62).rotateZ(Math.PI / 2), WOOD_DARK]);
  return parts;
}

export type Lam = ReturnType<typeof createLam>;
