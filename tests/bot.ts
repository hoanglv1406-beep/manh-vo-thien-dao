import type { Combat, CombatEvent } from "../src/combat/Combat";
import type { Wave } from "../src/enemies/Fight";
import { Progress } from "../src/adventure/Progress";
import { DEFAULT_TEAM, HEROES, type HeroId } from "../src/data/characters";
import { COMBAT } from "../src/data/combat";
import { HERO_ACTIONS } from "../src/data/controls";
import { LEVEL, NODE_IDS } from "../src/data/growth";
import { Growth } from "../src/growth/Growth";
import type { PlayerController } from "../src/player/PlayerController";
import type { arena } from "./combatHelpers";

/** Người chơi máy dùng chung cho mọi trận trùm: đánh, đổi người, uống bình. Tránh đòn ra sao thì từng trận tự dạy. */

/** Đòn thường thứ mấy thì nối sang đòn nặng; late: chờ vung xong cú đó rồi mới giữ nút (người có thế thủ, thế ngắm). */
const PLAN: Record<HeroId, { after: number; late: boolean }> = { lam: { after: 4, late: false }, nhien: { after: 1, late: false }, moc: { after: 1, late: false }, thach: { after: 1, late: true }, vy: { after: 1, late: true }, da: { after: 1, late: false } };
export interface BotOptions { team?: readonly HeroId[]; /** Cấp đội, mặc định 1. */ level?: number; /** Bậc vũ khí cả đội. */ weapon?: number }

export interface Made {
  combat: Combat; player: PlayerController; input: ReturnType<typeof arena>["input"]; events: CombatEvent[];
  play(seconds: number, each?: (time: number) => boolean | void): void;
}
interface Foe { position: { x: number; y: number; z: number }; state: string; active: boolean; alive: boolean }

/** Những gì máy thấy trong một bước. */
export interface Senses {
  /** Hướng và khoảng cách tới trùm. */
  dx: number; dz: number; far: number;
  /** Kịp phản ứng với đòn này không. */
  reacts: boolean;
  go(x: number, z: number): void;
  random(): number;
}
export interface Lesson {
  boss: Foe; waves: readonly Wave[]; miss: number; seed: number;
  /** Đổi giá trị là trùm vừa sang việc khác: tung xúc xắc xem có kịp phản ứng không. */
  beat(): string;
  /** Tránh đòn, đi mở cửa... Trả về true khi bước này đã có việc, khỏi đánh. */
  dodge(senses: Senses): boolean;
  /** Đang ra đòn thì không uống bình. */
  busy(): boolean;
  hear(event: CombatEvent): void;
}

export const hop = (input: { press(): void; release(): void }) => { input.press(); input.release(); };

export function equip({ party, fighter }: Combat, { team = DEFAULT_TEAM, level = 1, weapon = 0 }: BotOptions = {}) {
  party.choose(team);
  party.index = 0;
  if (level > 1 || weapon) {
    const growth = new Growth(new Progress());
    growth.earned.xp = Array.from({ length: level - 1 }, (_, i) => LEVEL.need(i + 1)).reduce((a, b) => a + b, 0);
    for (const id of team) { growth.of(id).weapon = weapon; for (const node of NODE_IDS) growth.openNode(id, node); }
    for (const member of party.roster) { member.spec = growth.specOf(member.spec.id); member.hp = member.maxHp = member.spec.hp; }
    party.power = growth.power;
  }
  fighter.reset(party.active.spec);
}

/**
 * Đánh một trận tới khi thắng, gục cả đội hoặc hết 420 giây. Phản xạ trễ, nhảy sóng, ai hồi chiêu xong thì ra,
 * nửa số lượt đánh nối sang đòn nặng, uống bình khi hai người dưới 40% máu.
 */
export function autoplay({ combat, player, input, events, play }: Made, { boss, waves, miss, seed, beat, dodge, busy, hear }: Lesson) {
  const { party, fighter } = combat;
  let state = seed, planned = "", reacts = true, time = 0, begun = 0, taken = 0, booms = 0, heavies = 0, drunk = 0, heavy = true, swing = 0, stunned = 0, step = 0;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647, go = (x: number, z: number) => { input.x = x; input.y = -z; };
  play(420, now => {
    step = now - time;
    time = now;
    for (const event of events.splice(0)) {
      hear(event);
      if (event.type === "hurt") taken += event.damage;
      if (event.type === "reaction") booms += 1;
      if (event.type === "action" && event.name === "heavy") heavies += 1;
      if (event.type === "flask" && event.what === "drunk") drunk += 1;
    }
    if (!boss.alive || party.wiped) return false;
    if (!begun && boss.active) begun = now;
    if (boss.state === "stunned") stunned += step;
    const { position } = player, dx = boss.position.x - position.x, dz = boss.position.z - position.z, far = Math.hypot(dx, dz) || 1, { id } = party.active.spec;
    if (beat() !== planned) { planned = beat(); reacts = random() > miss; }
    input.x = input.y = 0;
    /** Trả về true khi phải giữ nút Đánh. */
    const act = (): boolean => {
      if (fighter.action === "drink") return false;
      const wave = waves.find(({ live, wait, spent }) => live && wait <= 0 && !spent), gap = wave ? Math.hypot(position.x - wave.at.x, position.z - wave.at.z) - wave.radius : -1;
      if (gap > 0.6 && gap < 1.5) { if (reacts) hop(input); return false; }
      if (gap >= 1.5 && gap < 4) return false;
      if (dodge({ dx, dz, far, reacts, go, random })) return false;
      const standing = party.members.filter(({ hp }) => hp > 0), low = standing.filter(({ hp, maxHp }) => hp < maxHp * 0.4).length;
      if (combat.flasks > 0 && low >= Math.min(2, standing.length) && !busy() && !fighter.busy && player.state === "ground") { input.tap("flask"); return false; }
      if (far > 3) { go(dx / far, dz / far); return false; }
      const { action, move } = fighter, ready = party.members.findIndex(member => member.hp > 0 && member.cooldown <= 0);
      if (action === "aim") return fighter.draw < 1;
      if (action === "guard") return false;
      if (action === "hit1" && fighter.serial !== swing) { swing = fighter.serial; heavy = random() < 0.5; }
      const hit = action?.startsWith("hit") ? Number(action[3]) : 0, { after, late } = PLAN[id];
      if (party.active.energy >= COMBAT.energyMax) { input.tap("ultimate"); return false; }
      if (ready >= 0) { input.tap(party.index === ready ? "skill" : HERO_ACTIONS[ready]); return false; }
      if (heavy && hit === after && (!late || (fighter.beats >= move!.hits && fighter.time >= move!.windup + move!.active))) return true;
      if (!fighter.busy) { input.tap("attack"); return heavy && after === 1 && !late; }
      if (hit && (after > 1 || !heavy)) input.tap("attack");
      return false;
    };
    if (act()) input.keep("attack"); else input.letGo("attack");
  });
  // Mọi trận dùng chung một bản đồ: tường gốm còn đứng lúc hết trận sẽ chắn đường các trận sau.
  combat.wall.clear();
  return { won: !boss.alive, time: time - begun, taken, booms, heavies, drunk, stunned, hp: party.members.reduce((sum, member) => sum + member.hp / member.maxHp, 0) / 3 };
}

/**
 * Bảng cân bằng 20 đội, chỉ chạy khi đặt BOT=1. SEEDS: số trận; TEAMS: phần tên đội, hoặc đúng đội theo thứ tự như vy+lam+nhien;
 * PART=1/6: chia việc cho nhiều tiến trình; LEVEL, WEAPON: cấp và vũ khí.
 */
export function table(level: number, weapon: number) {
  const { BOT, TEAMS = "", SEEDS = "4", PART = "1/1", LEVEL: AT = `${level}`, WEAPON = `${weapon}` } = process.env, [part, parts] = PART.split("/").map(Number);
  const names = HEROES.map(({ id }) => id), teams = names.flatMap((a, i) => names.slice(i + 1).flatMap((b, j) => names.slice(i + j + 2).map(c => [a, b, c] as HeroId[])));
  const wanted = (TEAMS.includes("+") ? TEAMS.split(",").map(each => each.split("+") as HeroId[]) : teams.filter(team => team.join("+").includes(TEAMS))).filter((_, i) => i % parts === part - 1);
  return { run: Boolean(BOT) && wanted.length > 0, rows: wanted.length ? wanted.map(team => [team.join("+"), team] as const) : [["không", [] as HeroId[]] as const], seeds: Array.from({ length: Number(SEEDS) }, (_, i) => (i + 1) * 977 + i * i * 31), level: Number(AT), weapon: Number(WEAPON) };
}
