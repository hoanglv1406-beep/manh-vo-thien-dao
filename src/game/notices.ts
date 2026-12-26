import type { AdventureEvent } from "../adventure/events";
import type { Progress } from "../adventure/Progress";
import type { FollowCamera } from "../camera/FollowCamera";
import type { Combat } from "../combat/Combat";
import type { GameInput } from "../core/input";
import { HEROES, type HeroId } from "../data/characters";
import { ZONES } from "../data/regions";
import { FIELD_TEXT, TEXT } from "../data/strings";
import { LAKES } from "../data/terraces";
import { contentOf } from "../data/zones";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";
import type { createCombatHud } from "../ui/CombatHud";

/** Những việc xong là phải lưu ngay, kể cả đang đánh trùm. */
const KEEP: ReadonlySet<AdventureEvent["type"]> = new Set<AdventureEvent["type"]>(["chest", "solved", "met", "level", "cleared", "gate", "bossDown", "shard", "damFixed", "flock", "water", "raft"]);
const nameOf = (hero: HeroId) => HEROES.find(({ id }) => id === hero)!.name;

export interface NoticeOptions { hud: ReturnType<typeof createCombatHud>; camera: FollowCamera; input: GameInput; combat: Combat; progress: Progress; save(): void }

/** Dòng chữ giữa màn hình, rung camera và lưu game khi có việc vừa xảy ra ở rương, câu đố, nhiệm vụ. */
export function createNotices({ hud: { say, sayNext }, camera, input, combat, progress, save }: NoticeOptions) {
  /** Phím mở Đội hình, null trên màn hình cảm ứng. */
  const teamKey = () => input.touch ? null : keyName(settings.value.controls.keys.team[0]);
  return (event: AdventureEvent) => {
    switch (event.type) {
      case "chest": {
        const { chests } = contentOf(event.zone)!, open = chests.filter(({ id }) => progress.chests.has(id)).length;
        say(`${TEXT.rewards[event.spec.kind]}. ${TEXT.chestCount(open, chests.length, ZONES.find(({ id }) => id === event.zone)!.name)}.`, 3.6);
        break;
      }
      case "solved": say(contentOf(event.zone)!.puzzles.find(({ id }) => id === event.puzzle)!.solved, 3.6); break;
      case "shard": say(contentOf(event.zone)!.boss!.got, 5); break;
      case "needs": say(TEXT.needsHero(nameOf(event.hero), teamKey()), 4.5); break;
      // Sân làng là chỗ bắt đầu, khỏi báo.
      case "area": if (progress.areas.size > 1) sayNext(TEXT.newArea(event.name), 1.8); break;
      case "level": sayNext(TEXT.levelUp(event.level), 3); break;
      case "bridge": say(TEXT.bridgeShown, 3); break;
      case "lamp": if (!event.right) say(TEXT.lampWrong, 1.6); break;
      case "gateShut": say(TEXT.gateMissing(event.missing), 2.6); break;
      case "gate": say(TEXT.gateOpened, 3.6); camera.shake(0.8); break;
      case "ropeBridge": sayNext(TEXT.ropeBridge, 5); break;
      case "water": say(FIELD_TEXT.water(LAKES.find(({ id }) => id === event.lake)!.name, event.high), 2.4); break;
      case "raft": say(FIELD_TEXT.raft, 2.2); break;
      case "needsRaft": say(FIELD_TEXT.needsRaft, 2.6); break;
      case "damShut": say(FIELD_TEXT.damShut(event.left), 2.6); break;
      case "damFixed":
        say(FIELD_TEXT.damFixed, 3.6);
        camera.shake(0.6);
        if (event.joined) sayNext(FIELD_TEXT.joined(nameOf("thach"), teamKey()), 5);
        break;
      case "flock": say(FIELD_TEXT.flock(event.left), 3); break;
    }
    // Khu mới, trạm mới gặp giữa trận trùm thì chờ: mở lại game là về trước trận.
    if (KEEP.has(event.type) || ((event.type === "area" || event.type === "stationFound") && !combat.fight)) save();
  };
}
