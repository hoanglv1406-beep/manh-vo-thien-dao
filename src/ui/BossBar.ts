import type { Combat } from "../combat/Combat";
import { BOSS } from "../data/boss";
import { showMarks } from "./CombatHud";
import { TEXT } from "../data/strings";

const make = (tag: string, className: string, parent?: HTMLElement) => {
  const element = document.createElement(tag);
  element.className = className;
  parent?.append(element);
  return element;
};

/** Thanh máu trùm: tên, cấp, máu với vạch nửa, ba ô giáp, mỗi ô đầy dần theo phần tư vết nứt. Chỉ hiện trong trận. */
export function createBossBar(layer: HTMLElement, combat: Combat) {
  const root = make("section", "boss-bar"), name = make("h2", "boss-name", root), track = make("div", "boss-track", root), ghost = make("i", "boss-ghost", track), fill = make("i", "boss-fill", track);
  make("b", "boss-notch", track).style.left = `${BOSS.second.at * 100}%`;
  const armor = make("div", "boss-armor", root), pips = Array.from({ length: BOSS.cracks }, () => { const pip = make("i", "boss-pip", armor); return { pip, fill: make("b", "", pip) }; }), state = make("span", "boss-state", armor), marks = make("span", "boss-marks", armor);
  name.textContent = BOSS.name;
  make("small", "boss-level", name).textContent = TEXT.foeLevel(BOSS.level);
  root.setAttribute("aria-label", BOSS.name);
  track.setAttribute("role", "meter");
  track.setAttribute("aria-label", TEXT.bossHealth);
  layer.prepend(root);
  let shown = "", held = "", ghostHp = 1;
  return (dt: number) => {
    const boss = combat.duel?.boss, on = !!boss && (boss.active || (boss.state === "dying" && boss.time < 1.6));
    root.classList.toggle("on", on);
    layer.classList.toggle("in-duel", on);
    if (!boss || !on) { ghostHp = 1; return; }
    const share = boss.hp / BOSS.hp;
    ghostHp = Math.max(share, ghostHp - dt * 0.12);
    const text = boss.state === "stunned" ? TEXT.bossState.stunned(Math.ceil(boss.stunTime - boss.time)) : boss.state === "breaking" ? TEXT.bossState.breaking : TEXT.bossState.armor;
    // Chỉ ghi vào trang khi có gì đổi
    const having = boss.marks.list.map(({ mark }) => mark).join(" ");
    if (having !== held) { held = having; showMarks(marks, having); }
    const now = `${share.toFixed(4)} ${ghostHp.toFixed(3)} ${boss.cracks} ${text}`;
    if (now === shown) return;
    shown = now;
    fill.style.transform = `scaleX(${share.toFixed(4)})`;
    ghost.style.transform = `scaleX(${ghostHp.toFixed(3)})`;
    pips.forEach(({ pip, fill }, i) => { const part = Math.min(1, Math.max(0, boss.cracks - i)); fill.style.transform = `scaleX(${part})`; pip.classList.toggle("cracked", part === 1); });
    state.textContent = text;
    root.classList.toggle("open", boss.state === "stunned");
  };
}
