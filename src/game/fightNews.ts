import type { Progress } from "../adventure/Progress";
import type { FollowCamera } from "../camera/FollowCamera";
import type { Combat, CombatEvent } from "../combat/Combat";
import type { GameInput } from "../core/input";
import { BOSS } from "../data/boss";
import { BULL } from "../data/bull";
import { FIELD_TEXT, TEXT } from "../data/strings";
import type { BossView } from "../enemies/BossView";
import type { BullDuelNews } from "../enemies/BullDuel";
import type { DuelNews } from "../enemies/Duel";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";
import type { createCombatHud } from "../ui/CombatHud";

export interface FightNewsOptions { hud: ReturnType<typeof createCombatHud>; camera: FollowCamera; input: GameInput; combat: Combat; progress: Progress; giant: BossView }

/** Lời nhắc trong trận: báo điều cần biết ở vài lần đầu, kèm rung camera và chuông lắc. */
export function createFightNews({ hud: { say, sayNext }, camera, input, combat, progress, giant }: FightNewsOptions) {
  const duel = combat.duel!, bull = combat.bull!;
  let wavesSeen = 0, luresSeen = 0, stompsSeen = 0;
  /** Nhắc cách phá mai cua một lần, sau ba đòn vướng mai mà chưa vỡ được cái nào. */
  let dulls = 0, shellTold = false;

  /** Trận trùm: chuông lắc, camera rung, và một dòng chữ khi có điều cần biết. */
  const duelNews = (what: DuelNews) => {
    const { boss } = duel, { duel: text } = TEXT;
    if (what === "wake") { wavesSeen = 0; giant.ring(7); camera.shake(0.7); say(text.wake, 2.4); }
    if (what === "windup" && boss.move === "wave" && wavesSeen++ < 2) say(text.jumpWave, 1.8);
    if (what === "strike") giant.ring(boss.move === "wave" ? 12 : 5);
    if (what === "crack") say(text.crack(Math.floor(boss.cracks), BOSS.cracks), 1.8);
    if (what === "stun") say(text.stun, 2.6);
    if (what === "mend" || (what === "strike" && wavesSeen === 1 && !boss.cracks && !boss.second && boss.move === "wave")) say(text.armorHint(progress.flags.has("thachJoined")), 3.6);
    if (what === "second") { giant.ring(12); camera.shake(1); say(text.second, 2.6); }
    if (what === "summon") say(text.summon, 2.2);
    if (what === "reset") say(text.reset, 3.4);
    if (what === "down") say(text.down, 5);
  };

  /** Trận Trâu Bùn: nhắc dụ vào cột, nhảy sóng và cửa nước ở vài lần đầu. */
  const bullNews = (what: BullDuelNews) => {
    const { boss, sluices } = bull, { bull: text, duel: { crack } } = TEXT;
    if (what === "wake") { luresSeen = stompsSeen = 0; camera.shake(0.7); say(text.wake, 2.4); }
    if (what === "windup" && boss.move === "charge" && luresSeen++ < 2) say(text.lure, 2.6);
    if (what === "windup" && boss.move === "stomp" && stompsSeen++ < 2) say(text.jump, 1.8);
    if (what === "crack") say(crack(Math.floor(boss.cracks), BULL.cracks), 1.8);
    if (what === "pillar") { luresSeen = 9; say(text.pillar, 2.6); }
    if (what === "stun" && boss.cracks >= BULL.cracks) say(text.stun, 2.6);
    if (what === "second") { camera.shake(1); say(text.second(input.touch ? null : keyName(settings.value.controls.keys.interact[0])), 5); }
    if (what === "open") say(text.open(sluices.every(({ left }) => left > 0)), 2.4);
    if (what === "clog") say(text.clog, 2.2);
    if (what === "reset") say(text.reset, 3.4);
    if (what === "down") { camera.shake(0.8); say(text.down, 5); sayNext(text.ready, 5); }
  };

  return (event: CombatEvent) => {
    if (event.type === "duel") duelNews(event.what);
    if (event.type === "bull") bullNews(event.what);
    if (event.type === "hit" && event.dull && !shellTold && (dulls += 1) >= 3) { shellTold = true; say(FIELD_TEXT.shellHint, 4.5); }
    if (event.type === "shell") shellTold = true;
  };
}
