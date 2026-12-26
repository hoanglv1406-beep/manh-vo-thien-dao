import type { CollisionWorld } from "../world/Collision";
import { BullDuel } from "./BullDuel";
import { Duel } from "./Duel";
import type { Bout, Fight } from "./Fight";

/** Mọi trận trùm trong game, theo id. Trùm mới thêm một dòng ở đây, rồi ghi id vào `boss` của vùng trong data/zones. */
export const FIGHTS = {
  duel: (world: CollisionWorld, ground: (x: number, z: number) => number) => new Duel(world, ground),
  bull: (world: CollisionWorld) => new BullDuel(world),
} satisfies Record<string, (world: CollisionWorld, ground: (x: number, z: number) => number) => Fight>;

export type FightId = keyof typeof FIGHTS;
export type FightOf<Id extends FightId> = ReturnType<(typeof FIGHTS)[Id]>;
type NewsOf<Each> = Each extends Bout<any, infer News> ? News : never;
/** Tin của từng trận: loại sự kiện là id của trận. */
export type FightEvent = { [Id in FightId]: { type: Id; what: NewsOf<FightOf<Id>> } }[FightId];
