import { HIDDEN_ISLE, MIST_ISLE } from "../data/adventure";
import { AREAS, CLOUD_ZONES, type MapView } from "../data/map";
import { TEMPLE, TEMPLE_ISLE, GATE } from "../data/quest";
import { ARENA, LAKES, PADDIES, ROPE_BRIDGE, SUMMIT, TERRACE_HOUSES, TERRACE_ISLAND, TIERS } from "../data/terraces";
import { CLIFF, HOUSES, KITE_ISLAND, PATHS, PLAZA, VILLAGE_ISLAND, type IslandSpec } from "../data/world";
import { areaAt } from "../world/areas";
import { rimRadius } from "../world/Island";
import { edgeAt, rad, rimOut, roads, spot } from "../world/terraces/shape";
import { fieldTint } from "../world/terraces/tones";

/** Vẽ nền bản đồ từ chính dữ liệu của thế giới, nên đổi bố cục là bản đồ đổi theo. */

const INK = "#4a3340", MIST = "#eef3ec", MIST_EDGE = "#b9cbc6", SEA = "#c4dedd", DIRT = "#dcb981";
/** Mỗi ô của lớp mây che rộng chừng này mét. */
const CELL = 2.5;
interface Point { x: number; z: number }
/** Đổi mét ra điểm ảnh. */
export interface MapFit { scale: number; left: number; top: number }
export function fitView(view: MapView, width: number, height: number): MapFit {
  const scale = Math.min(width / (view.east - view.west), height / (view.south - view.north));
  return { scale, left: width / 2 - ((view.west + view.east) / 2) * scale, top: height / 2 - ((view.north + view.south) / 2) * scale };
}

const rim = (spec: IslandSpec, grow = 1): Point[] => Array.from({ length: 72 }, (_, i) => { const angle = (i / 72) * Math.PI * 2, far = rimRadius(spec, angle) * grow; return { x: spec.x + Math.cos(angle) * far, z: spec.z + Math.sin(angle) * far }; });
/** Nửa đường tròn quanh đỉnh núi, từ góc from tới to (độ). */
const arc = (from: number, to: number, out: (a: number) => number): Point[] => { const parts = Math.max(2, Math.ceil(Math.abs(to - from) / 3)); return Array.from({ length: parts + 1 }, (_, i) => { const angle = from + ((to - from) * i) / parts; return spot(angle, out(rad(angle))); }); };

export function drawMap(canvas: HTMLCanvasElement, fit: MapFit, areas: ReadonlySet<string>, bridgeOpen: boolean) {
  const { width, height } = canvas, ctx = canvas.getContext("2d")!, detail = document.createElement("canvas");
  detail.width = width;
  detail.height = height;
  const pen = detail.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, width, height);
  for (const context of [ctx, pen]) context.setTransform(fit.scale, 0, 0, fit.scale, fit.left, fit.top);

  // Lớp dưới: đảo còn chìm trong mây. Đảo bí mật thì không vẽ bóng.
  for (const { x, z, radius } of CLOUD_ZONES) puffs(ctx, x, z, radius);
  for (const spec of [VILLAGE_ISLAND, KITE_ISLAND, TEMPLE_ISLE, TERRACE_ISLAND]) { trace(ctx, rim(spec, 1.02)); ctx.fillStyle = MIST; ctx.fill(); ctx.strokeStyle = MIST_EDGE; ctx.lineWidth = 0.9; ctx.setLineDash([2.4, 2]); ctx.stroke(); ctx.setLineDash([]); }

  // Lớp trên: hình rõ, chỉ hiện ở khu đã đi.
  village(pen);
  terraces(pen, bridgeOpen);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.globalCompositeOperation = "destination-in";
  const columns = Math.ceil(width / fit.scale / CELL) + 1, rows = Math.ceil(height / fit.scale / CELL) + 1, west = -fit.left / fit.scale, north = -fit.top / fit.scale;
  // Giữa các đảo chỉ có ba cây cầu: hiện khi đã đi qua, riêng cầu dây hiện khi đã thả.
  const between = (x: number, z: number) => (x > 28 && z > -5 ? areas.has("dao-dieu") : z < -28 ? areas.has("den") && Math.abs(x) < 6 : z > 28 && Math.abs(x) < 8 && bridgeOpen);
  const mask = document.createElement("canvas");
  mask.width = columns;
  mask.height = rows;
  const brush = mask.getContext("2d")!, cells = brush.createImageData(columns, rows);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const area = areaAt(west + (column + 0.5) * CELL, north + (row + 0.5) * CELL, 5);
      if (area ? areas.has(area.id) : between(west + (column + 0.5) * CELL, north + (row + 0.5) * CELL)) cells.data[(row * columns + column) * 4 + 3] = 255;
    }
  }
  brush.putImageData(cells, 0, 0);
  pen.filter = `blur(${(CELL * 0.7 * fit.scale).toFixed(1)}px)`;
  pen.imageSmoothingEnabled = true;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(mask, 0, 0, columns * CELL * fit.scale, rows * CELL * fit.scale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(detail, 0, 0);
}

function trace(ctx: CanvasRenderingContext2D, line: readonly Point[], close = true) {
  ctx.beginPath();
  line.forEach(({ x, z }, i) => (i ? ctx.lineTo(x, z) : ctx.moveTo(x, z)));
  if (close) ctx.closePath();
}
function shape(ctx: CanvasRenderingContext2D, line: readonly Point[], fill: string, edge: string | null = INK, wide = 0.7) {
  trace(ctx, line);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = wide; ctx.lineJoin = "round"; ctx.stroke(); }
}
function stroke(ctx: CanvasRenderingContext2D, line: readonly Point[], color: string, wide: number, dash: number[] = []) {
  trace(ctx, line, false);
  Object.assign(ctx, { strokeStyle: color, lineWidth: wide, lineCap: dash.length ? "butt" : "round", lineJoin: "round" });
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}
function disc(ctx: CanvasRenderingContext2D, x: number, z: number, radius: number, fill: string, edge: string | null = null, wide = 0.5) {
  ctx.beginPath();
  ctx.arc(x, z, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = wide; ctx.stroke(); }
}
function puffs(ctx: CanvasRenderingContext2D, x: number, z: number, radius: number) {
  const each = [[0, 0, 0.72], [-0.62, 0.12, 0.46], [0.62, 0.1, 0.48], [-0.3, -0.42, 0.46], [0.34, -0.4, 0.44], [0.05, 0.42, 0.5]];
  for (const grow of [1.2, 0]) for (const [dx, dz, r] of each) disc(ctx, x + dx * radius, z + dz * radius, r * radius + grow, grow ? MIST_EDGE : MIST);
}
/** Mái nhà nhìn từ trên xuống, quay theo góc turn. */
function roof(ctx: CanvasRenderingContext2D, x: number, z: number, turn: number, wide: number, deep: number, color: string) {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(-turn);
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.45;
  ctx.fillRect(-wide / 2, -deep / 2, wide, deep);
  ctx.strokeRect(-wide / 2, -deep / 2, wide, deep);
  ctx.beginPath();
  ctx.moveTo(-wide / 2, 0);
  ctx.lineTo(wide / 2, 0);
  ctx.stroke();
  ctx.restore();
}

function village(ctx: CanvasRenderingContext2D) {
  // Cầu vẽ trước để hai đầu nằm dưới đảo.
  stroke(ctx, [{ x: 34, z: 2 }, { x: 60, z: 2 }], INK, 3.2);
  stroke(ctx, [{ x: 34, z: 2 }, { x: 60, z: 2 }], "#b98350", 2.3, [1.3, 0.35]);
  stroke(ctx, [{ x: 0, z: GATE.bridge.fromZ }, { x: 0, z: GATE.bridge.toZ }], INK, 4.2);
  stroke(ctx, [{ x: 0, z: GATE.bridge.fromZ }, { x: 0, z: GATE.bridge.toZ }], "#c3bcae", 3.3);
  for (const [spec, fill] of [[VILLAGE_ISLAND, "#93cd62"], [KITE_ISLAND, "#93cd62"], [TEMPLE_ISLE, "#a8b98a"], [HIDDEN_ISLE, "#93cd62"], [MIST_ISLE, "#a9d3c0"]] as const) shape(ctx, rim(spec), fill, INK, 0.8);
  for (const path of PATHS) stroke(ctx, path.map(([x, z]) => ({ x, z })), DIRT, 2.2);
  for (const { x, z } of HOUSES) stroke(ctx, [{ x, z }, { x: PLAZA.x, z: PLAZA.z }], DIRT, 1.2);
  disc(ctx, PLAZA.x, PLAZA.z, PLAZA.radius, "#e6c794");
  const { x, z, radiusX, radiusZ } = CLIFF;
  for (const [grow, fill] of [[1, "#8c8078"], [0.84, "#a79b8c"], [0.7, "#9dc873"]] as const) { ctx.beginPath(); ctx.ellipse(x, z, radiusX * grow, radiusZ * grow, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); if (grow === 1) { ctx.strokeStyle = INK; ctx.lineWidth = 0.6; ctx.stroke(); } }
  for (const house of HOUSES) roof(ctx, house.x, house.z, Math.atan2(PLAZA.x - house.x, PLAZA.z - house.z), 7.4, 6, "#c79a4c");
  roof(ctx, 73, -3, 0, 5.4, 5.4, "#d99a5a");
  disc(ctx, TEMPLE.court.x, TEMPLE.court.z, TEMPLE.wall.radius, "#8f867a", INK);
  disc(ctx, TEMPLE.court.x, TEMPLE.court.z, TEMPLE.court.radius, "#cfc7b6");
  disc(ctx, TEMPLE.court.x, TEMPLE.court.z, 3, "#b99a63", INK, 0.4);
}

const TIER_TINTS = ["#93cd62", "#a3d36b", "#93cd62", "#a3d36b", "#93cd62", "#a3d36b", "#b3c47c"];
function terraces(ctx: CanvasRenderingContext2D, bridgeOpen: boolean) {
  if (bridgeOpen) {
    const line = [{ x: ROPE_BRIDGE.x, z: 34 }, { x: ROPE_BRIDGE.x, z: SUMMIT.z - rimOut(0) + 2 }];
    stroke(ctx, line, INK, 3.2);
    stroke(ctx, line, "#b98350", 2.3, [1.3, 0.35]);
  }
  const outline = rim(TERRACE_ISLAND);
  shape(ctx, outline, TIER_TINTS[0], null);
  ctx.save();
  trace(ctx, outline);
  ctx.clip();
  for (let tier = 1; tier < TIERS.edges.length; tier += 1) shape(ctx, arc(-180, 180, a => edgeAt(tier, a)), TIER_TINTS[tier], "#a67a4e", 1.1);
  for (const { tier, from, to, crop } of PADDIES) {
    const inner = (a: number) => edgeAt(tier + 1, a) + TIERS.riser + TIERS.foot, outer = (a: number) => edgeAt(tier, a) - TIERS.dyke;
    shape(ctx, [...arc(from, to, inner), ...arc(to, from, outer)], fieldTint(tier, crop), null);
  }
  for (const line of roads) stroke(ctx, line, DIRT, 1.9);
  for (const { angle, out, wide, deep } of LAKES) {
    const turn = (wide / out) * (180 / Math.PI), line = Array.from({ length: 40 }, (_, i) => { const t = (i / 40) * Math.PI * 2; return spot(angle + turn * Math.cos(t), out + deep * Math.sin(t)); });
    shape(ctx, line, "#5fb3bd", "#3d7f8c", 0.6);
  }
  disc(ctx, ARENA.x, ARENA.z, ARENA.radius, "#a98a60", INK, 0.5);
  for (const { angle, out } of TERRACE_HOUSES) { const { x, z } = spot(angle, out); roof(ctx, x, z, -rad(angle), 7, 5.6, "#c79a4c"); }
  ctx.restore();
  trace(ctx, outline);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

/** Số khu đã đi trong một vùng. */
export const exploredIn = (zone: string, areas: ReadonlySet<string>) => { const all = AREAS.filter(area => area.zone === zone && (!area.secret || areas.has(area.id))); return { have: all.filter(({ id }) => areas.has(id)).length, all: all.length }; };
