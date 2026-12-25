import type { Combat } from "../combat/Combat";
import { HEROES, type HeroId } from "../data/characters";
import { ELEMENT_COLORS, REACTIONS } from "../data/combat";
import { HERO_ACTIONS } from "../data/controls";
import { BRANCHES, BRANCH_NAMES, LEVEL, TREES, WEAPON, WEAPON_NAMES, type NodeId } from "../data/growth";
import { HERO_TEXT, TEAM_TEXT as T } from "../data/strings";
import type { Growth } from "../growth/Growth";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";
import { make } from "./dom";
import { ELEMENT_ICONS } from "./icons";
import type { Faces } from "./portraits";

export interface TeamMenuOptions {
  combat: Combat; growth: Growth; faces: Faces;
  /** Vừa đổi đội hoặc nâng cấp: tính lại chỉ số và lưu. */
  onChange(): void;
  onClose(): void;
}
type Tab = "team" | "grow";

/** Bảng Đội hình: chọn ba trong sáu người, và nâng cấp từng người. Đang giao chiến thì chỉ xem. */
export function createTeamMenu(layer: HTMLElement, { combat, growth, faces, onChange, onClose }: TeamMenuOptions) {
  const { party } = combat, panel = make("section", "card settings team-menu gone");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", "team-title");
  panel.inert = true;
  const title = make("h1", "", T.title), tabs = make("div", "tabs"), lock = make("p", "team-lock"), foot = make("div", "settings-foot"), done = make("button", "play", T.done), again = make("button", "quiet", T.relearn);
  title.id = "team-title";
  tabs.setAttribute("role", "tablist");
  lock.setAttribute("role", "status");
  done.type = again.type = "button";
  foot.append(again, done);

  let tab: Tab = "team", slot = 0, who: HeroId = "lam";
  const heads = {} as Record<Tab, HTMLButtonElement>, pages = {} as Record<Tab, HTMLElement>;
  for (const name of ["team", "grow"] as const) {
    const head = heads[name] = make("button", "tab", T.tabs[name]), page = pages[name] = make("div", "page");
    head.type = "button";
    head.id = `team-tab-${name}`;
    head.setAttribute("role", "tab");
    head.setAttribute("aria-controls", page.id = `team-page-${name}`);
    page.setAttribute("role", "tabpanel");
    page.setAttribute("aria-labelledby", head.id);
    head.addEventListener("click", () => { tab = name; paint(); });
    tabs.append(head);
  }
  tabs.addEventListener("keydown", event => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    tab = tab === "team" ? "grow" : "team";
    paint();
    heads[tab].focus();
  });

  const tone = (element: HTMLElement, id: HeroId) => element.style.setProperty("--tone", ELEMENT_COLORS[HEROES.find(hero => hero.id === id)!.element]);
  const face = () => { const holder = make("span", "face"), canvas = faces.canvas(); holder.append(canvas); return { holder, show: (id: HeroId) => { faces.put(canvas, id); tone(holder, id); } }; };
  const button = (className: string, act: () => void) => { const made = make("button", className); made.type = "button"; made.addEventListener("click", act); return made; };

  // --- Trang Đội hình ---
  const row = make("div", "slots"), slots = HERO_ACTIONS.map((action, index) => {
    const card = button("slot", () => { slot = index; who = party.team[index]; paint(); }), picture = face(), name = make("b"), key = make("span", "slot-key"), life = make("span", "slot-life"), fill = make("i");
    life.append(fill);
    card.append(key, picture.holder, name, life);
    row.append(card);
    return { action, card, picture, name, key, fill };
  });
  const mix = make("p", "mix"), healer = make("p", "page-note healer", T.noHealer);
  const list = make("div", "people"), people = HEROES.map(({ id, name, element }) => {
    const card = button("person", () => pick(id)), picture = face(), label = make("b", "", name), badge = make("i", "badge"), icon = make("span", "kind"), role = make("small", "", HERO_TEXT[id].role);
    picture.show(id);
    icon.innerHTML = ELEMENT_ICONS[element];
    icon.style.color = ELEMENT_COLORS[element];
    const lines = make("span", "person-lines"), head = make("span", "person-name");
    head.append(icon, label);
    lines.append(head, role);
    card.append(picture.holder, lines, badge);
    list.append(card);
    return { id, card, badge, role };
  });
  const about = make("dl", "about"), aboutTitle = make("h2");
  pages.team.append(make("p", "page-note", T.note), row, mix, healer, make("h2", "", T.everyone), list, aboutTitle, about);

  /** Đưa một người vào chỗ đang chọn. Người đó đã ở chỗ khác thì hai người đổi chỗ. */
  function pick(id: HeroId) {
    if (party.absent.has(id)) { lock.textContent = T.absentPick(HEROES.find(hero => hero.id === id)!.name); paint(true); return; }
    who = id;
    if (!combat.teamLock) {
      const team = [...party.team], at = team.indexOf(id);
      if (at !== slot) {
        if (at >= 0) team[at] = team[slot];
        team[slot] = id;
        if (combat.setTeam(team)) { slot = (slot + 1) % team.length; onChange(); } else lock.textContent = T.allDown;
      }
    }
    paint(true);
  }

  // --- Trang Nâng cấp ---
  const heroRow = make("div", "who"), pickers = HEROES.map(({ id, name }) => {
    const card = button("who-one", () => { who = id; paint(); }), picture = face();
    picture.show(id);
    card.append(picture.holder, make("span", "", name));
    heroRow.append(card);
    return { id, card };
  });
  const level = make("div", "level"), levelName = make("b"), levelText = make("span"), levelBar = make("div", "level-bar"), levelFill = make("i"), copper = make("span", "copper");
  levelBar.append(levelFill);
  level.append(levelName, levelText, copper, levelBar);
  const weapon = make("div", "weapon"), weaponName = make("b"), weaponText = make("small"), weaponLines = make("div"), upgrade = button("play small", () => { if (!combat.teamLock && growth.upgradeWeapon(who)) { onChange(); paint(); } });
  weaponLines.append(weaponName, weaponText);
  weapon.append(weaponLines, upgrade);
  const treeTitle = make("h2"), tree = make("div", "tree"), nodes = BRANCHES.flatMap(branch => {
    const column = make("div", "branch");
    column.append(make("h3", "", BRANCH_NAMES[branch]));
    tree.append(column);
    return ([1, 2] as const).map(step => {
      const id: NodeId = `${branch}-${step}`, card = button("node", () => { if (!combat.teamLock && growth.openNode(who, id)) { onChange(); paint(); } }), name = make("b"), text = make("small"), state = make("span", "node-state");
      card.append(name, text, state);
      column.append(card);
      return { id, card, name, text, state };
    });
  });
  pages.grow.append(heroRow, level, make("h2", "", T.weapon), weapon, treeTitle, tree);
  again.addEventListener("click", () => { if (combat.teamLock) return; growth.relearn(who); onChange(); paint(); });

  panel.append(title, tabs, lock, pages.team, pages.grow, foot);
  layer.append(panel);

  /** keepNote: giữ dòng báo vừa hiện. */
  function paint(keepNote = false) {
    const locked = combat.teamLock, { team } = party;
    for (const name of ["team", "grow"] as const) {
      pages[name].hidden = name !== tab;
      heads[name].setAttribute("aria-selected", String(name === tab));
      heads[name].tabIndex = name === tab ? 0 : -1;
    }
    if (locked) lock.textContent = T.locked[locked]; else if (!keepNote) lock.textContent = "";
    lock.hidden = !lock.textContent;
    panel.classList.toggle("locked", locked !== null);
    again.hidden = tab !== "grow";

    slots.forEach(({ action, card, picture, name, key, fill }, index) => {
      const member = party.members[index], label = member.spec.name;
      picture.show(team[index]);
      name.textContent = label;
      key.textContent = keyName(settings.value.controls.keys[action][0]);
      fill.style.transform = `scaleX(${member.hp / member.maxHp})`;
      card.classList.toggle("fallen", member.hp <= 0);
      card.setAttribute("aria-pressed", String(index === slot));
      card.setAttribute("aria-label", T.slot(index + 1, label, member.hp <= 0));
    });
    const elements = party.members.map(({ spec }) => spec.element), found = REACTIONS.filter(({ pair }) => pair.every(each => elements.includes(each)));
    mix.replaceChildren(...(found.length ? [make("b", "", `${T.reactions}:`), ...found.map(({ name, crack, element }) => {
      const chip = make("span", "mix-one", `${name}, ${crack >= 1 ? T.cracks : T.chips}`);
      chip.style.setProperty("--tone", ELEMENT_COLORS[element]);
      return chip;
    })] : [make("span", "", T.noReactions)]));
    healer.hidden = party.members.some(({ spec }) => [spec.skill, spec.ultimate].some(({ heal, zone }) => heal || zone?.heal));
    for (const { id, card, badge, role } of people) {
      const at = team.indexOf(id), absent = party.absent.has(id);
      card.classList.toggle("absent", absent);
      role.textContent = absent ? T.absent[id] ?? "" : HERO_TEXT[id].role;
      badge.textContent = at < 0 ? "" : String(at + 1);
      card.classList.toggle("in", at >= 0);
      card.classList.toggle("fallen", party.roster.find(({ spec }) => spec.id === id)!.hp <= 0);
      card.setAttribute("aria-pressed", String(id === who));
      card.setAttribute("aria-disabled", String(locked !== null || absent));
    }
    const { spec: { name, skill, ultimate } } = party.roster.find(({ spec }) => spec.id === who)!, words = HERO_TEXT[who];
    aboutTitle.textContent = name;
    about.replaceChildren(...[[T.hold, words.hold], [skill.name, words.skill], [ultimate.name, words.ultimate]].map(([head, text]) => {
      const line = make("div");
      line.append(make("dt", "", head), make("dd", "", text));
      return line;
    }));

    for (const { id, card } of pickers) { card.setAttribute("aria-pressed", String(id === who)); card.disabled = party.absent.has(id); }
    const { rank, copper: have } = growth, bold = growth.of(who).weapon, cost = growth.weaponCost(who), points = growth.pointsLeft(who);
    levelName.textContent = T.level(rank.level);
    levelText.textContent = rank.need ? T.xp(rank.have, rank.need) : T.top;
    levelFill.style.transform = `scaleX(${rank.need ? rank.have / rank.need : 1})`;
    copper.textContent = T.copper(have);
    weaponName.textContent = WEAPON_NAMES[who];
    weaponText.textContent = T.weaponStep(bold, WEAPON.costs.length, Math.round(WEAPON.damage * bold * 100));
    upgrade.textContent = cost === null ? T.weaponTop : T.upgrade(cost);
    upgrade.disabled = locked !== null || cost === null || cost > have;
    const nextPoint = (Math.floor(rank.level / LEVEL.pointEvery) + 1) * LEVEL.pointEvery;
    treeTitle.textContent = `${T.tree(name)} ${points > 0 ? T.points(points) : nextPoint <= LEVEL.most ? T.nextPoint(nextPoint) : ""}`;
    for (const { id, card, name: label, text, state } of nodes) {
      const node = TREES[who][id], now = growth.nodeState(who, id);
      label.textContent = node.name;
      text.textContent = node.text;
      state.textContent = now === "needsFirst" ? T.needsFirst(TREES[who][id.replace("2", "1") as NodeId].name) : T.nodes[now];
      card.dataset.state = now;
      card.setAttribute("aria-disabled", String(locked !== null || now !== "ready"));
    }
    again.disabled = locked !== null || growth.opened(who).length === 0;
    tone(panel, who);
  }

  function close() {
    if (panel.inert) return;
    (document.activeElement as HTMLElement | null)?.blur();
    panel.classList.add("gone");
    panel.inert = true;
    onClose();
  }
  done.addEventListener("click", close);
  addEventListener("keydown", event => {
    if (panel.inert || event.repeat || !settings.value.controls.keys.team.includes(event.code)) return;
    event.preventDefault();
    close();
  });

  return {
    get isOpen() { return !panel.inert; },
    show() {
      tab = "team";
      slot = party.index;
      who = party.team[slot];
      paint();
      panel.classList.remove("gone");
      panel.inert = false;
      heads[tab].focus({ preventScroll: true });
    },
    close,
  };
}
