import * as THREE from "three";
import { COLORS, SIGN, SIGNS } from "../data/world";
import type { Batch } from "./Batch";
import { hideFar } from "./Place";
import { fadeable, toon } from "./toon";

type Ground = (x: number, z: number) => number;
const boardHeight = (row: number) => SIGN.height - 0.3 - row * (SIGN.board + 0.12);

export type SignSpec = (typeof SIGNS)[number];
/** Cột và tấm gỗ hình mũi tên. */
export function addSigns(batch: Batch, ground: Ground, signs: readonly SignSpec[] = SIGNS) {
  for (const { x, z, turn, boards } of signs) {
    batch.at(x, ground(x, z), z, turn, () => {
      batch.post(0.075, SIGN.height + 0.5, 0, -0.5, 0, COLORS.woodDark, { top: 0.065, solid: { camera: false } });
      batch.post(0.1, 0.07, 0, SIGN.height, 0, COLORS.wood, { top: 0.04 });
      boards.forEach(({ arrow }, row) => {
        const half = SIGN.width / 2, tall = SIGN.board / 2, y = boardHeight(row);
        const outline = [[-half, -tall], [half - 0.2, -tall], [half + 0.1, 0], [half - 0.2, tall], [-half, tall], [-half + 0.07, 0.03]].map(([px, py]) => new THREE.Vector2(px * arrow, py));
        batch.put(new THREE.ExtrudeGeometry(new THREE.Shape(outline), { depth: 0.07, bevelEnabled: false }).rotateZ((row % 2 ? 1 : -1) * 0.025).translate(0, y, 0.06), COLORS.sign);
        for (const nail of [-0.13, 0.13]) batch.box(0.03, 0.03, 0.02, -arrow * (half - 0.09), y + nail, 0.135, COLORS.woodDark);
      });
    });
  }
}

/** Chữ sơn trên biển. Cần canvas 2D nên chỉ gọi trong trình duyệt. */
function signTexts(ground: Ground, signs: readonly SignSpec[] = SIGNS) {
  const group = new THREE.Group();
  group.name = "chữ trên biển";
  const materials = new Map<string, THREE.Material>();
  const paintText = (text: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 160;
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = pen.strokeStyle = COLORS.signInk;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.lineJoin = "round";
    pen.lineWidth = 3;
    pen.font = `800 96px "Segoe UI", system-ui, "Noto Sans", Roboto, sans-serif`;
    pen.fillText(text, 256, 84, 490);
    pen.strokeText(text, 256, 84, 490);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return fadeable(toon({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  };
  for (const { x, z, turn, boards } of signs) {
    const post = new THREE.Group();
    post.position.set(x, ground(x, z), z);
    post.rotation.y = turn;
    boards.forEach(({ text, arrow }, row) => {
      if (!materials.has(text)) materials.set(text, paintText(text));
      const label = new THREE.Mesh(new THREE.PlaneGeometry(SIGN.board * 3.0, SIGN.board * 3.0 * (160 / 512)), materials.get(text));
      label.position.set(arrow * -0.02, boardHeight(row), 0.134);
      label.rotation.z = (row % 2 ? 1 : -1) * 0.025;
      label.receiveShadow = true;
      label.userData.reach = SIGN.textReach;
      post.add(label);
    });
    group.add(post);
  }
  return group;
}

/** Gắn chữ của mọi biển vào một vùng. Trả về hàm gọi mỗi khung để ẩn chữ ở xa. */
export function hangSigns(region: THREE.Group, ground: Ground, signs?: readonly SignSpec[]) {
  const texts = signTexts(ground, signs);
  region.add(texts);
  return hideFar(texts);
}
