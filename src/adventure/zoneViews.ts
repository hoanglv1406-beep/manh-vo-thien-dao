import type { CombatVfx } from "../combat/CombatVfx";
import type { Adventure } from "./Adventure";
import { FieldsView } from "./FieldsView";
import type { Progress } from "./Progress";
import { VillageView } from "./VillageView";
import { ZoneView } from "./ZoneView";

/** Hình động của từng vùng, theo id vùng. Vùng không có món riêng thì dùng thẳng ZoneView. */
export function createZoneViews(adventure: Adventure, progress: Progress, vfx: CombatVfx): ReadonlyMap<string, ZoneView> {
  return new Map(adventure.zones.map(rules => [
    rules.content.id,
    rules === adventure.village ? new VillageView(adventure, progress, vfx) : rules === adventure.fields ? new FieldsView(adventure, progress, vfx) : new ZoneView(rules, adventure, progress, vfx).finish(),
  ]));
}
