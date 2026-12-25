import type { Progress } from "../adventure/Progress";
import { CHESTS, PUZZLES } from "../data/adventure";
import { HEROES, type HeroId, type HeroSpec, type Move } from "../data/characters";
import type { FoeKind } from "../data/enemies";
import { FIELD_CHESTS, FLOCKS } from "../data/fieldQuest";
import { FIELD_PUZZLES } from "../data/terraces";
import { LEVEL, LOOT, NODE_IDS, TREES, WEAPON, type Loot, type NodeId } from "../data/growth";

export interface HeroGrowth { weapon: number; nodes: Set<string> }

/** Vì sao chưa mở được ô kỹ năng. */
export type NodeState = "open" | "ready" | "needsFirst" | "needsPoint";

function strengthen(move: Move, by: number) {
  move.damage *= by;
  if (move.burn) move.burn.damage *= by;
  if (move.zone) move.zone.damage *= by;
}

/**
 * Cấp chung của đội, vũ khí và cây kỹ năng từng người. Chỉ giữ phần không suy ra được:
 * kinh nghiệm và đồng kiếm từ địch, bậc vũ khí, ô đã mở. Còn lại tính từ Progress.
 */
export class Growth {
  /** Kiếm từ địch, có ghi vào bản lưu. */
  readonly earned: Loot = { xp: 0, copper: 0 };
  /** Theo id nhân vật. Id lạ từ bản game khác vẫn được giữ. */
  readonly heroes = new Map<string, HeroGrowth>();

  constructor(private readonly progress: Progress) {}

  of(id: string): HeroGrowth {
    let hero = this.heroes.get(id);
    if (!hero) this.heroes.set(id, hero = { weapon: 0, nodes: new Set() });
    return hero;
  }

  /** Tổng đã kiếm được: việc đã làm cộng với địch đã hạ. */
  get total(): Loot {
    const { chests, puzzles, flags, flocks } = this.progress, sum = { ...this.earned };
    const add = ({ xp, copper }: Loot) => { sum.xp += xp; sum.copper += copper; };
    for (const { id, kind } of CHESTS) if (chests.has(id)) add(LOOT.chests[kind]);
    for (const id of PUZZLES) if (puzzles.has(id)) add(LOOT.puzzle);
    if (flags.has("gateOpen")) add(LOOT.gate);
    if (flags.has("bossDown")) add(LOOT.boss);
    const { fields } = LOOT;
    for (const { id, kind } of FIELD_CHESTS) if (chests.has(id)) add(fields.chests[kind]);
    for (const id of FIELD_PUZZLES) if (puzzles.has(id)) add(fields.puzzle);
    for (const { id } of FLOCKS) if (flocks.has(id)) add(fields.flock);
    if (flags.has("damFixed")) add(fields.dam);
    if (flags.has("bullDown")) add(fields.boss);
    return sum;
  }

  /** Cấp hiện tại, đã được bao nhiêu và cần bao nhiêu để lên cấp kế. Ở cấp cao nhất thì need là 0. */
  get rank() {
    let have = this.total.xp, level = 1;
    while (level < LEVEL.most && have >= LEVEL.need(level)) { have -= LEVEL.need(level); level += 1; }
    return level === LEVEL.most ? { level, have: 0, need: 0 } : { level, have, need: LEVEL.need(level) };
  }
  get level() { return this.rank.level; }

  /** Đồng còn lại: đã kiếm trừ đi đã tiêu cho vũ khí. */
  get copper() {
    let spent = 0;
    for (const { weapon } of this.heroes.values()) for (let i = 0; i < weapon; i += 1) spent += WEAPON.costs[i] ?? 0;
    return Math.max(0, this.total.copper - spent);
  }

  slay(kind: FoeKind) {
    this.earned.xp += LOOT.foes[kind].xp;
    this.earned.copper += LOOT.foes[kind].copper;
  }

  // --- Vũ khí ---

  /** Giá bậc kế, null nếu đã hết bậc. */
  weaponCost(id: HeroId): number | null { return WEAPON.costs[this.of(id).weapon] ?? null; }

  upgradeWeapon(id: HeroId): boolean {
    const cost = this.weaponCost(id);
    if (cost === null || cost > this.copper) return false;
    this.of(id).weapon += 1;
    return true;
  }

  // --- Cây kỹ năng ---

  /** Các ô đang có tác dụng, theo đúng thứ tự: thiếu ô trước hoặc thiếu điểm thì ô sau không tính. */
  opened(id: HeroId): NodeId[] {
    const { nodes } = this.of(id), found: NodeId[] = [], most = Math.floor(this.level / LEVEL.pointEvery);
    for (const node of NODE_IDS) if (nodes.has(node) && found.length < most && (node.endsWith("1") || found.includes(first(node)))) found.push(node);
    return found;
  }
  pointsLeft(id: HeroId) { return Math.floor(this.level / LEVEL.pointEvery) - this.opened(id).length; }

  nodeState(id: HeroId, node: NodeId): NodeState {
    const opened = this.opened(id);
    if (opened.includes(node)) return "open";
    if (node.endsWith("2") && !opened.includes(first(node))) return "needsFirst";
    return this.pointsLeft(id) > 0 ? "ready" : "needsPoint";
  }

  openNode(id: HeroId, node: NodeId): boolean {
    if (this.nodeState(id, node) !== "ready") return false;
    this.of(id).nodes.add(node);
    return true;
  }
  /** Học lại: trả hết điểm, miễn phí. */
  relearn(id: HeroId) { for (const node of NODE_IDS) this.of(id).nodes.delete(node); }

  // --- Chỉ số ---

  /** Sát thương phản ứng chỉ tăng theo cấp chung. */
  get power() { return 1 + LEVEL.damage * (this.level - 1); }

  /** Chỉ số đang dùng của một người. Chưa có gì cộng thêm thì trả về đúng bản gốc. */
  specOf(id: HeroId): HeroSpec {
    const base = HEROES.find(hero => hero.id === id)!, { level } = this, nodes = this.opened(id), { weapon } = this.of(id);
    if (level === 1 && !weapon && !nodes.length) return base;
    const spec = structuredClone(base), by = this.power * (1 + WEAPON.damage * weapon);
    for (const node of nodes) TREES[id][node].change(spec);
    spec.hp = Math.round(base.hp * (1 + LEVEL.hp * (level - 1)));
    for (const move of [...spec.hits, spec.heavy, spec.skill, spec.ultimate]) strengthen(move, by);
    return spec;
  }
}

const first = (node: NodeId) => node.replace("2", "1") as NodeId;
