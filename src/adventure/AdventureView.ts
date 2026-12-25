import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { CombatVfx } from "../combat/CombatVfx";
import { angleDelta, smooth } from "../core/random";
import { CHEST, LAMPS, MIST_BRIDGE, PINWHEELS, WIND_WAY } from "../data/adventure";
import { COLORS } from "../data/world";
import { skinLine, skinPieces, type Part, type RigPiece } from "../player/HeroRig";
import { paint } from "../world/Batch";
import { patch, toon } from "../world/toon";
import type { Adventure, AdventureEvent } from "./Adventure";
import { INTO_WIND, mistBridgeFrame } from "./layout";
import type { Progress } from "./Progress";
import { CHEST_COLORS, GOLD, GOLD_DARK } from "./props";

const HIDDEN = 1e-4, rand = (low: number, high: number) => low + Math.random() * (high - low);
const { smoothstep, clamp } = THREE.MathUtils;
/** Hạt gợi ý chỉ sinh khi người chơi ở gần hơn chừng này mét. */
const HINT_REACH = 26;

/** Phần động của rương và câu đố. Tất cả là một SkinnedMesh, nên bao nhiêu món cũng chỉ ba lệnh vẽ (thân, viền, bóng). */
export class AdventureView {
  readonly group = new THREE.Group();
  private readonly lids: { bone: THREE.Bone; open: number }[];
  private readonly heads: { bone: THREE.Bone; rotor: THREE.Bone; spin: number }[];
  private readonly flames: { bone: THREE.Bone; size: number }[];
  private readonly planks: THREE.Mesh;
  private readonly plankMaterial: THREE.MeshToonMaterial;
  private readonly plankCount: number;
  private reveal = 0;
  private time = 0;
  private emit = 0;
  private readonly basin = new THREE.Vector3(MIST_BRIDGE.basin.x, 0, MIST_BRIDGE.basin.z);

  constructor(private readonly adventure: Adventure, private readonly progress: Progress, private readonly vfx: CombatVfx) {
    this.group.name = "rương và câu đố";
    const bones: THREE.Bone[] = [], pieces: RigPiece[] = [];
    const joint = (parent: THREE.Object3D, x: number, y: number, z: number, turn = 0) => {
      const bone = new THREE.Bone();
      bone.position.set(x, y, z);
      bone.rotation.y = turn;
      parent.add(bone);
      bones.push(bone);
      return bone;
    };
    const attach = (bone: THREE.Bone, parts: Part[], { glow = 0, outline = true } = {}) => {
      const geometry = mergeGeometries(parts.map(([shape, color]) => paint(shape, color)));
      geometry.setAttribute("glow", new THREE.BufferAttribute(new Float32Array(geometry.getAttribute("position").count).fill(glow), 1));
      pieces.push({ bone, geometry, outline });
    };

    const { width: w, height: h, depth: d } = CHEST, half = d / 2, sin = Math.sin, cos = Math.cos;
    this.lids = adventure.chests.map(({ spec, at }) => {
      // Bản lề ở mép sau của rương
      const box = joint(this.group, at.x - sin(spec.turn) * half, at.y, at.z - cos(spec.turn) * half, spec.turn), bone = joint(box, 0, h, 0), [main, dark] = CHEST_COLORS[spec.kind];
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
      return { bone, open: 0 };
    });

    this.heads = adventure.posts.map((at, index) => {
      const bone = joint(this.group, at.x, at.y + PINWHEELS.height, at.z), rotor = joint(bone, 0, 0, 0.36), tone = COLORS.cloth[[0, 1, 4][index]];
      const vane = new THREE.Shape([[0, 0], [0.42, 0.24], [0.42, -0.24]].map(([x, y]) => new THREE.Vector2(x, y)));
      attach(bone, [
        [new THREE.CylinderGeometry(0.035, 0.035, 1.05, 6).rotateX(Math.PI / 2).translate(0, 0, -0.14), COLORS.woodDark],
        // Đuôi như chong chóng chỉ gió: đầu nhìn vào gió thì đuôi xuôi theo gió
        [new THREE.ExtrudeGeometry(vane, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015).rotateY(Math.PI / 2).translate(0, 0, -0.55), tone],
      ]);
      attach(rotor, [
        ...Array.from({ length: 6 }, (_, i) => {
          const blade = new THREE.Shape([[0.03, 0.02], [0.3, 0.24], [0.78, 0.2], [0.72, -0.06], [0.05, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
          return [new THREE.ExtrudeGeometry(blade, { depth: 0.025, bevelEnabled: false }).rotateX(0.35).rotateZ((i / 6) * Math.PI * 2), i % 2 ? COLORS.cloth[3] : tone] as Part;
        }),
        [new THREE.SphereGeometry(0.09, 8, 6).translate(0, 0, 0.04), GOLD],
      ]);
      return { bone, rotor, spin: 0 };
    });

    this.flames = LAMPS.posts.map(({ x, z }) => {
      const bone = joint(this.group, x, adventure.lampHeight(x, z) + 1.5, z);
      attach(bone, [
        [new THREE.ConeGeometry(0.2, 0.62, 7).translate(0, 0.31, 0), "#ff7a2a"], [new THREE.SphereGeometry(0.2, 7, 5).translate(0, 0.08, 0), "#ff7a2a"],
        [new THREE.ConeGeometry(0.12, 0.4, 6).translate(0, 0.24, 0.1), "#ffd76a"], [new THREE.ConeGeometry(0.12, 0.4, 6).translate(0, 0.24, -0.1), "#ffd76a"],
      ], { glow: 1, outline: false });
      return { bone, size: 0 };
    });

    const body = patch(toon({ vertexColors: true, side: THREE.DoubleSide }), "vật khám phá", shader => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute float glow;\nvarying float vGlow;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGlow;")
        .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.25, vGlow);\n#include <opaque_fragment>");
    });
    skinPieces(this.group, bones, pieces, body, skinLine({ color: "#2b1b24" }));

    // Cầu sương: ván trong mờ, hiện dần từ phía làng sang đảo.
    const { frame, length } = mistBridgeFrame(), { width } = MIST_BRIDGE, count = this.plankCount = Math.round(length / 0.62), boards: THREE.BufferGeometry[] = [];
    for (let i = 0; i < count; i += 1) {
      const z = ((i + 0.5) * length) / count;
      boards.push(mergeGeometries([
        paint(new THREE.BoxGeometry(width - (i % 3) * 0.12, 0.12, (length / count) * 0.8).translate(0, -0.06, z), i % 2 ? "#d6f0ff" : "#bfe4fb"),
        ...[-1, 1].map(side => paint(new THREE.OctahedronGeometry(0.1, 0).translate(side * (width / 2 + 0.02), 0.12, z), "#ffffff")),
      ].map(part => (part.index ? part.toNonIndexed() : part))));
    }
    this.plankMaterial = toon({ vertexColors: true, transparent: true, depthWrite: false, emissive: "#5f93b8", emissiveIntensity: 0.35 });
    this.planks = new THREE.Mesh(mergeGeometries(boards).applyMatrix4(frame), this.plankMaterial);
    this.planks.name = "cầu sương";
    this.planks.renderOrder = 3;
    this.group.add(this.planks);
  }

  handle(event: AdventureEvent) {
    const { puffs } = this.vfx;
    if (event.type === "chest") {
      this.vfx.ring(event.at, 1.6, 0.6, GOLD);
      for (let i = 0; i < 26; i += 1) { const a = rand(0, Math.PI * 2), v = rand(0.4, 1.8); puffs.add(event.at.x, event.at.y + 0.5, event.at.z, Math.sin(a) * v, rand(2.2, 5), Math.cos(a) * v, { size: rand(0.06, 0.14), life: rand(0.7, 1.4), kind: "spark", color: i % 3 ? "#ffd76a" : "#fff6d8", gravity: 5, drag: 1.2, delay: rand(0.1, 0.4) }); }
    } else if (event.type === "turn") {
      const at = this.adventure.posts[event.index];
      if (event.right) for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; puffs.add(at.x, at.y + PINWHEELS.height, at.z, Math.cos(a) * 2, Math.sin(a) * 2, rand(-0.5, 0.5), { size: 0.08, life: 0.6, kind: "spark", color: "#c9fff2", drag: 3 }); }
    } else if (event.type === "lamp") {
      const { x, z } = LAMPS.posts[event.index], y = this.adventure.lampHeight(x, z) + 1.7;
      for (let i = 0; i < 12; i += 1) puffs.add(x, y, z, rand(-1.4, 1.4), rand(0.5, 2.8), rand(-1.4, 1.4), event.right ? { size: 0.09, life: 0.6, kind: "spark", color: "#ffb347", drag: 2 } : { size: rand(0.2, 0.4), life: rand(0.6, 1.1), color: "#5b4b4d", drag: 2 });
    } else if (event.type === "solved") {
      for (const at of this.spotsOf(event.puzzle)) {
        this.vfx.ring(at, 2.4, 0.9, "#c9fff2");
        for (let i = 0; i < 14; i += 1) puffs.add(at.x + rand(-0.8, 0.8), at.y + rand(0.2, 1.4), at.z + rand(-0.8, 0.8), 0, rand(1, 2.6), 0, { size: rand(0.06, 0.11), life: rand(0.8, 1.5), kind: "spark", color: i % 2 ? "#ffd76a" : "#c9fff2", drag: 0.6 });
      }
    }
  }

  private spotsOf(puzzle: string) {
    const { posts, bridge } = this.adventure;
    if (puzzle === "chong-chong") return posts;
    if (puzzle === "thap-den") return LAMPS.posts.map(({ x, z }) => new THREE.Vector3(x, this.adventure.lampHeight(x, z), z));
    return bridge.solved ? [new THREE.Vector3(0, 0, 0).applyMatrix4(mistBridgeFrame().frame)] : [];
  }

  /** dt = 0 khi tạm dừng. feet: chỗ vẽ người chơi. */
  update(dt: number, feet: THREE.Vector3) {
    const { adventure, progress, vfx: { puffs } } = this, time = this.time += dt;
    this.emit += dt;
    const tick = this.emit > 0.11;
    if (tick) this.emit = 0;
    const near = (at: THREE.Vector3, reach = HINT_REACH) => at.distanceToSquared(feet) < reach * reach;

    adventure.chests.forEach(({ spec, at }, index) => {
      const lid = this.lids[index], opened = progress.chests.has(spec.id);
      lid.open = opened ? Math.min(1, lid.open + dt / CHEST.openTime) : 0;
      // Bật quá đà một chút rồi về
      lid.bone.rotation.x = -(1.85 * smoothstep(lid.open, 0, 0.7) - 0.2 * smoothstep(lid.open, 0.7, 1));
      if (tick && !opened && Math.random() < 0.4 && near(at, 18)) puffs.add(at.x + rand(-0.5, 0.5), at.y + rand(0.3, 0.8), at.z + rand(-0.4, 0.4), 0, rand(0.4, 0.9), 0, { size: 0.06, life: 1.1, kind: "spark", color: "#ffe08a", drag: 0.5 });
    });

    this.heads.forEach(({ bone, rotor }, index) => {
      const head = this.heads[index], turn = adventure.pinwheels.turns[index], right = turn === 0, goal = INTO_WIND + (turn / PINWHEELS.steps) * Math.PI * 2;
      bone.rotation.y += angleDelta(bone.rotation.y, goal) * smooth(9, dt);
      // Đón đúng gió thì quay tít; lệch thì chỉ rung tại chỗ
      head.spin += ((right ? 11 : 0) - head.spin) * smooth(right ? 2.2 : 6, dt);
      rotor.rotation.z += head.spin * dt;
      if (!right) rotor.rotation.z += Math.sin(time * 17 + index * 2) * 0.35 * dt;
    });
    // Vệt gió thổi qua ba chong chóng
    if (tick && !adventure.pinwheels.solved && near(adventure.posts[1])) {
      const at = adventure.posts[1];
      puffs.add(at.x + rand(-4, 4) - WIND_WAY.x * 4, at.y + rand(1.4, 3.4), at.z + rand(-3, 3) - WIND_WAY.z * 4, WIND_WAY.x * 7, 0, WIND_WAY.z * 7, { size: 0.05, life: 1.3, kind: "spark", color: "#f2fffb", drag: 0.1 });
    }

    this.flames.forEach((flame, index) => {
      flame.size += ((adventure.lamps.lit[index] ? 1 : 0) - flame.size) * smooth(adventure.lamps.wait > 0 ? 3 : 10, dt);
      const flicker = 1 + Math.sin(time * 13 + index * 3) * 0.09 + Math.sin(time * 23 + index) * 0.06;
      flame.bone.scale.set(Math.max(HIDDEN, flame.size), Math.max(HIDDEN, flame.size * flicker), Math.max(HIDDEN, flame.size));
    });

    const { bridge } = adventure;
    this.reveal += clamp((bridge.shown ? 1 : 0) - this.reveal, -dt * 1.5, dt * 0.9);
    const { basin } = this, hint = near(basin, 30);
    let alpha = 0.94;
    if (this.reveal < 0.02) {
      // Bóng ván mờ thỉnh thoảng hiện lên: ở đây có gì đó
      alpha = hint ? 0.3 * Math.max(0, Math.sin(time * 1.1)) ** 2 : 0;
      this.planks.geometry.setDrawRange(0, Infinity);
    } else {
      if (!bridge.solved && bridge.left < MIST_BRIDGE.warn) alpha = 0.55 + 0.35 * Math.sin(time * 14);
      const each = this.planks.geometry.getAttribute("position").count / this.plankCount;
      this.planks.geometry.setDrawRange(0, Math.ceil(this.reveal * this.plankCount) * each);
    }
    this.plankMaterial.opacity = alpha;
    this.planks.visible = alpha > 0.01;
    if (tick && hint && !bridge.solved) puffs.add(basin.x + rand(-0.5, 0.5), 0.7, basin.z + rand(-0.5, 0.5), rand(-0.1, 0.1), rand(0.3, 0.7), rand(-0.1, 0.1), { size: rand(0.14, 0.3), life: 1.5, color: "#e4f6ff", alpha: 0.45, drag: 0.4 });
  }
}
