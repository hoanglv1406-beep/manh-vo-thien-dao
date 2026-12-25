import "./lab.css";
import * as THREE from "three";
import type { Adventure } from "../adventure/Adventure";
import type { Progress } from "../adventure/Progress";
import type { Combat, CombatEvent } from "../combat/Combat";
import type { CombatVfx } from "../combat/CombatVfx";
import type { HitOptions, Target } from "../combat/Target";
import type { Stage } from "../core/stage";
import { BULL_DUEL } from "../data/bull";
import { HEROES, type HeroId } from "../data/characters";
import { COMBAT, ELEMENT_COLORS, REACTIONS, type Element } from "../data/combat";
import type { FoeKind } from "../data/enemies";
import { BRANCH_NAMES, LEVEL, NODE_IDS, TREES, WEAPON, type Branch } from "../data/growth";
import { Camp } from "../enemies/Camp";
import { Enemy, type FoeView } from "../enemies/Enemy";
import type { Growth } from "../growth/Growth";
import type { PlayerController } from "../player/PlayerController";
import { ELEMENT_ICONS } from "../ui/icons";
import type { CollisionWorld } from "../world/Collision";
import type { Regions } from "../world/regions/Regions";
import { VILLAGE } from "../world/Village";
import { LAB, LAB_REGION, LAB_START } from "./region";

export { LAB_REGION, LAB_START, LAB_STATION } from "./region";

export interface LabOptions {
  layer: HTMLElement; stage: Stage; combat: Combat; progress: Progress; growth: Growth; adventure: Adventure; vfx: CombatVfx;
  ground: (x: number, z: number) => number; world: CollisionWorld; regions: Regions; hero: PlayerController;
  travel(region: string, point: THREE.Vector3, facing: number): Promise<void>;
  showCamp(camp: Camp): void; dropCamp(camp: Camp): void;
}

/** Hình nộm: đứng yên, không đánh, mất máu xong thì đầy lại. */
class Dummy extends Enemy {
  override hit(damage: number, x: number, z: number, push: number, options?: HitOptions) {
    this.hp = this.spec.hp + damage;
    return super.hit(damage, x, z, push, options);
  }
  override step(dt: number, view: FoeView) { super.step(dt, { ...view, player: this.position.clone(), takeTurn: () => false }); }
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text = "") => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};

/** Bảng điều khiển phòng thử. Bấm được cả khi tạm dừng (Esc để nhả chuột). */
export function openLab({ layer, stage, combat, progress, growth, adventure, ground, world, regions, hero, travel, showCamp, dropCamp }: LabOptions) {
  const { party } = combat, made: Camp[] = [], held = { cooldown: false, energy: false, hp: false };
  // Phòng thử có đủ sáu người.
  progress.flags.add("thachJoined");
  adventure.applyRewards();
  const panel = make("aside", "lab"), body = make("div", "lab-body"), fold = make("button", "lab-fold", "Phòng thử"), meter = make("output", "lab-meter");
  panel.append(fold, body);
  layer.append(panel);
  fold.addEventListener("click", () => panel.classList.toggle("shut"));
  const refresh: (() => void)[] = [];
  const group = (title: string) => { const box = make("fieldset"); box.append(make("legend", "", title)); body.append(box); return box; };
  const button = (box: HTMLElement, label: string, run: () => void, html = "") => {
    const made = make("button", "", label);
    made.type = "button";
    if (html) { made.innerHTML = html; made.title = label; }
    made.addEventListener("click", () => { run(); refresh.forEach(each => each()); });
    box.append(made);
    return made;
  };
  const toggle = (box: HTMLElement, label: string, read: () => boolean, write: (on: boolean) => void) => {
    const made = button(box, label, () => write(!read()));
    refresh.push(() => made.setAttribute("aria-pressed", String(read())));
  };

  // --- Đội ---
  const team = group("Người ra sân (phím 1)");
  for (const { id, name, element } of HEROES) {
    const made = button(team, name, () => {
      const others = party.team.filter(other => other !== id);
      for (const member of party.roster) member.hp = Math.max(1, member.hp);
      party.choose([id, others[0], others[1]]);
      party.index = 0;
      combat.fighter.reset(party.active.spec);
      combat["enterField"]();
    });
    made.style.setProperty("--tone", ELEMENT_COLORS[element]);
    refresh.push(() => made.setAttribute("aria-pressed", String(party.active.spec.id === id)));
  }

  // --- Địch ---
  const center = () => new THREE.Vector3(hero.position.x + Math.sin(hero.facing) * 5, 0, hero.position.z + Math.cos(hero.facing) * 5);
  const summon = (kind: FoeKind, count: number, dummy = false) => {
    const { x, z } = center(), spots = Array.from({ length: count }, (_, i) => ({ kind, x: x + (i - (count - 1) / 2) * 2.2, z: z + (i % 2) * 1.6 }));
    const camp = new Camp({ name: "phòng thử", level: 1, x, z, leash: 60, foes: spots }, world, ground, 40 + made.length);
    if (dummy) camp.foes.forEach((foe, i) => { camp.foes[i] = new Dummy(kind, foe.position.clone(), 0, world, Math.random); });
    made.push(camp);
    combat.addCamp(camp);
    showCamp(camp);
    return camp;
  };
  const clear = () => { for (const camp of made.splice(0)) dropCamp(camp); };
  const foes = group("Địch");
  button(foes, "Hình nộm", () => summon("scarecrow", 1, true));
  button(foes, "5 hình nộm", () => summon("scarecrow", 5, true));
  button(foes, "Bù Nhìn", () => summon("scarecrow", 1));
  button(foes, "Đèn Tro", () => summon("lantern", 1));
  button(foes, "Cua Giáp Bùn", () => summon("crab", 1));
  button(foes, "Bù Nhìn Rơm", () => summon("strawman", 1));
  button(foes, "Cả nhóm", () => { summon("scarecrow", 3); summon("lantern", 2); });
  button(foes, "Xóa hết", clear);

  // --- Trâu Bùn: sang hẳn Đầm Trâu Ngủ, vì trận cần cột đá và cửa nước ---
  const bull = combat.bull!, chief = group("Trâu Bùn Ngàn Năm");
  button(chief, "Vào đầm", () => {
    for (const flag of ["damFixed", "metDam"] as const) progress.flags.add(flag);
    adventure.fields.restore();
    bull.beaten = false;
    bull.reset();
    const { x, z } = BULL_DUEL.center;
    void travel("ruong-bac-thang", new THREE.Vector3(x, BULL_DUEL.floor + 0.05, z - 14), 0);
  });
  button(chief, "Nửa máu", () => { bull.boss.hit(bull.boss.hp, 0, 1, 0); });
  button(chief, "Gục luôn", () => { for (let i = 0; i < 2; i += 1) bull.boss.hit(bull.boss.hp, 0, 1, 0); });
  button(chief, "Đánh lại", () => { bull.beaten = false; bull.reset(); });

  // --- Dấu và phản ứng ---
  const nearest = (): Target | undefined => combat.fight?.boss ?? made.flatMap(({ foes }) => foes).filter(foe => foe.alive).sort((a, b) => a.position.distanceTo(hero.position) - b.position.distanceTo(hero.position))[0];
  const marks = group("Đặt dấu lên con gần nhất");
  const mark = (element: Element) => { const foe = nearest(), found = foe?.marks.apply(element); if (foe && found) combat["react"](found, foe); };
  for (const element of Object.keys(ELEMENT_COLORS) as Element[]) button(marks, element, () => mark(element), ELEMENT_ICONS[element]).style.color = ELEMENT_COLORS[element];
  const react = (id: string) => {
    const foe = nearest() ?? summon("scarecrow", 1, true).foes[0];
    combat["near"] = [...made.flatMap(({ foes }): Target[] => foes), ...combat.fight ? [combat.fight.boss] : []];
    combat["react"](REACTIONS.find(each => each.id === id)!, foe);
  };
  const reactions = group("Gây phản ứng");
  for (const { id, name } of REACTIONS) button(reactions, name, () => react(id));

  // --- Lên cấp ---
  const grow = group("Cấp, vũ khí, cây kỹ năng"), level = make("input") as HTMLInputElement, levelText = make("label", "");
  Object.assign(level, { type: "range", min: "1", max: String(LEVEL.most), value: "1", id: "lab-level" });
  levelText.htmlFor = "lab-level";
  const setLevel = (value: number) => {
    growth.earned.xp += Array.from({ length: value - 1 }, (_, i) => LEVEL.need(i + 1)).reduce((a, b) => a + b, 0) - growth.total.xp;
    adventure.applyRewards();
  };
  level.addEventListener("input", () => { setLevel(Number(level.value)); refresh.forEach(each => each()); });
  refresh.push(() => { levelText.textContent = `Cấp ${growth.level}`; level.value = String(growth.level); });
  grow.append(levelText, level);
  const id = () => party.active.spec.id as HeroId;
  const weapon = button(grow, "", () => { const hero = growth.of(id()); hero.weapon = (hero.weapon + 1) % (WEAPON.costs.length + 1); adventure.applyRewards(); });
  refresh.push(() => { weapon.textContent = `Vũ khí bậc ${growth.of(id()).weapon}`; });
  for (const node of NODE_IDS) {
    const made = button(grow, node, () => {
      const { nodes } = growth.of(id());
      if (nodes.has(node)) nodes.delete(node); else nodes.add(node);
      adventure.applyRewards();
    });
    refresh.push(() => {
      made.textContent = TREES[id()][node].name;
      made.title = `${BRANCH_NAMES[node.split("-")[0] as Branch]}: ${TREES[id()][node].text}`;
      made.setAttribute("aria-pressed", String(growth.opened(id()).includes(node)));
    });
  }

  // --- Luật và thời gian ---
  const rules = group("Luật");
  toggle(rules, "Không hồi chiêu", () => held.cooldown, on => { held.cooldown = on; });
  toggle(rules, "Đầy năng lượng", () => held.energy, on => { held.energy = on; });
  toggle(rules, "Không mất máu", () => held.hp, on => { held.hp = on; });
  toggle(rules, "Chạy chậm 0,2", () => stage.rate !== 1, on => { stage.rate = on ? 0.2 : 1; });

  const go = group("Đi tới");
  button(go, "Sân thử", () => void travel(LAB_REGION.id, LAB_START.spawn, LAB_START.facing));
  button(go, "Về làng", () => { clear(); void travel("lang", VILLAGE.spawn, VILLAGE.facing); });

  // --- Đo sát thương: cửa sổ 5 giây ---
  const hits: { at: number; damage: number }[] = [];
  let clock = 0, total = 0;
  body.append(meter);
  button(body, "Đo lại từ đầu", () => { hits.length = 0; total = 0; });
  refresh.forEach(each => each());

  return {
    summon, clear, react, mark, setLevel, held, LAB,
    step(dt: number) {
      clock += dt;
      for (const member of party.roster) {
        if (held.cooldown) member.cooldown = 0;
        if (held.energy) member.energy = COMBAT.energyMax;
        if (held.hp) member.hp = member.maxHp;
      }
    },
    handle(event: CombatEvent) {
      if (event.type === "swap") refresh.forEach(each => each());
      if (event.type !== "hit") return;
      hits.push({ at: clock, damage: event.damage });
      total += event.damage;
    },
    update() {
      while (hits.length && hits[0].at < clock - 5) hits.shift();
      const recent = hits.reduce((sum, { damage }) => sum + damage, 0) / 5;
      const text = `${Math.round(recent)} sát thương mỗi giây, tổng ${total}. Làng: ${regions.stateOf("lang")}, sân: ${regions.stateOf(LAB_REGION.id)}. ${stage.renderer.info.memory.geometries} khối, ${stage.renderer.info.memory.textures} ảnh.`;
      if (meter.textContent !== text) meter.textContent = text;
    },
  };
}
