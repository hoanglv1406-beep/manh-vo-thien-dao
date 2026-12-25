import { AREA_SLACK, AREAS, type AreaSpec } from "../data/map";
import { SUMMIT, TERRACE_ISLAND } from "../data/terraces";
import { VILLAGE_ISLAND } from "../data/world";
import { insideRim } from "./Island";
import { tierOf } from "./terraces/shape";

const circles = AREAS.filter(({ radius }) => radius !== undefined), tiers = AREAS.filter(({ tier }) => tier !== undefined);

/** Khu có tên chứa điểm này. margin: còn tính là trong ruộng khi ra ngoài mép đảo chừng này mét. */
export function areaAt(x: number, z: number, margin = 0): AreaSpec | null {
  if (insideRim(TERRACE_ISLAND, x, z) > -margin) {
    const dx = x - SUMMIT.x, dz = SUMMIT.z - z, a = Math.atan2(dx, dz), angle = (a * 180) / Math.PI, tier = tierOf(Math.sqrt(dx * dx + dz * dz), a);
    // Khu có khoảng góc đứng trước khu lấy phần còn lại của tầng.
    return tiers.find(area => area.tier === tier && (area.from === undefined || (angle >= area.from && angle <= area.to!))) ?? null;
  }
  // Trên đảo làng thì chỗ nào cũng thuộc khu gần nhất; ngoài ra phải ở sát mép khu.
  let best: AreaSpec | null = null, least = insideRim(VILLAGE_ISLAND, x, z) > -margin ? Infinity : AREA_SLACK;
  for (const area of circles) {
    const share = Math.hypot(x - area.x, z - area.z) / area.radius!;
    if (share < least) { least = share; best = area; }
  }
  return best;
}
