import * as THREE from "three";
import { Combat, type CombatEvent, type CombatInput, type CombatOptions } from "../src/combat/Combat";
import type { Action, CombatAction } from "../src/data/controls";
import type { CampSpec, FoeKind } from "../src/data/enemies";
import type { PlayerOptions } from "../src/player/PlayerController";
import { DT, FakeInput, greybox, makePlayer } from "./helpers";

export class FakeCombatInput extends FakeInput implements CombatInput {
  private readonly down = new Set<CombatAction>();
  private readonly pressed = new Set<Action>();
  tap(action: Action) { this.pressed.add(action); }
  hold(action: CombatAction) { this.tap(action); this.down.add(action); }
  /** Giữ tiếp một nút mà không tính là bấm lần nữa. */
  keep(action: CombatAction) { this.down.add(action); }
  letGo(action: CombatAction) { this.down.delete(action); }
  held(action: CombatAction) { return this.down.has(action); }
  takePress(action: Action) { return this.pressed.delete(action); }
}

/** Trại thử trên sàn phẳng, tâm ở (0, 15). */
export const camp = (...foes: [FoeKind, number, number][]): CampSpec => ({ name: "thử", level: 1, x: 0, z: 15, leash: 30, foes: foes.map(([kind, x, z]) => ({ kind, x, z })) });

export function arena(camps: CampSpec[] = [], { at = [0, 0, 15] as [number, number, number], player: more = {} as Partial<PlayerOptions>, ...options }: Partial<Omit<CombatOptions, "player">> & { at?: [number, number, number]; player?: Partial<PlayerOptions> } = {}) {
  const world = options.world ?? greybox(), player = makePlayer(world, at, { facing: Math.PI, ...more }), input = new FakeCombatInput(), events: CombatEvent[] = [];
  const combat = new Combat({ world, player, ground: () => 0, station: { point: new THREE.Vector3(20, 0, 20), facing: 0 }, camps, ...options });
  /** Chạy theo giờ của luật chơi. each trả về false để dừng sớm. view = 0 là nhìn về -z. */
  const play = (seconds: number, each?: (time: number) => boolean | void, view = 0) => {
    for (let i = 0; i < Math.round(seconds / DT); i += 1) {
      combat.step(DT, input, view);
      events.push(...combat.drain());
      if (each?.(i * DT) === false) return;
    }
  };
  play(0.1);
  events.length = 0;
  return { combat, player, input, events, play, count: (type: CombatEvent["type"]) => events.filter(event => event.type === type).length };
}
