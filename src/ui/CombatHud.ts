import * as THREE from "three";
import type { Combat, CombatEvent } from "../combat/Combat";
import type { GameInput } from "../core/input";
import { COMBAT, ELEMENT_COLORS, type Element } from "../data/combat";
import { HERO_ACTIONS, type CombatAction } from "../data/controls";
import { FIELD_TEXT, TEXT } from "../data/strings";
import { cached, make } from "./dom";
import { ELEMENT_ICONS } from "./icons";
import type { Faces } from "./portraits";
import { keyName } from "../settings/keys";
import { settings } from "../settings/settings";

/** Số trên đầu địch: bao lâu thì tan, giây. */
const NUMBER_TIME = 0.85, NUMBERS = 28;
/** Nhiều nhất bao nhiêu thanh máu địch cùng lúc. */
const PLATES = 12;
const ICONS = {
  skill: { lam: "M4 12 14 3l-2 7 8-1-10 12 2-8z", nhien: "M12 21 3 9c5-6 13-6 18 0zM12 21 8 7M12 21l4-14", moc: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z", thach: "M4 20V7h16v13zM4 13h16M10 7v6M15 13v7M8 13v7", vy: "M12 3v5M12 16v5M3 12h5M16 12h5M12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM6 6l1.500 1.500M18 6l-1.500 1.500M6 18l1.500-1.500M18 18l-1.500-1.500", da: "M4 20C6 14 11 8 20 4c-3 8-9 13-15 15M4 20l5-5" },
  ultimate: { lam: "M3 8c5-5 13-4 14 2s-8 6-7 1M5 16c5 4 12 4 16-1", nhien: "M12 3c3 5-3 6 1 10 2-1 2-3 2-3 4 5 1 11-4 11S4 15 7 10c1 2 2 2 2 2-1-4 3-5 3-9z", moc: "M7 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.500 3.500 0 0 1 0 7zM8 17l-1 4M12.500 17l-1 4M17 17l-1 4", thach: "M5 20v-7a7 7 0 0 1 14 0v7zM12 20v-4M12 16c-2-1-2-3 0-5 2 2 2 4 0 5zM9 3v2M15 3v2", vy: "M6 3l1 5M12 3l1 5M18 3l1 5M5 13l2 1-1 2 2 1M13 13l1 2 2 0-1 2M10 19l.500 2M18 18l.500 2", da: "M12 3a9 9 0 1 0 9 9c-2 3-7 4-9 1s-2-7 0-10zM15 5l5 4M17 3l3 2" },
};


/** Quả bầu thắt eo có nút. */
const FLASK_ICON = `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M10.300 1.500h3.400v2.600h-3.400zM12 4.600a4 4 0 0 1 2.900 6.700 6.300 6.300 0 1 1-5.800 0A4 4 0 0 1 12 4.600z"/></svg>`;

/** Dấu nguyên tố, ghi bằng tên cách nhau khoảng trắng. */
export function showMarks(holder: HTMLElement, value: string) {
  holder.innerHTML = value ? value.split(" ").map(mark => `<i style="color:${ELEMENT_COLORS[mark as Element]}">${ELEMENT_ICONS[mark as Element]}</i>`).join("") : "";
}

/** Máu, chân dung ba người, hồi chiêu, số sát thương, thanh máu địch, và các nút chiến đấu cho điện thoại. */
export function createCombatHud(layer: HTMLElement, combat: Combat, input: GameInput, faces: Faces) {
  const { party } = combat, root = make("div", "combat-hud"), world = make("div", "combat-world");

  // --- Máu người đang ra sân ---
  const vital = make("div", "vital"), vitalName = make("span", "vital-name"), vitalText = make("span", "vital-text"), bar = make("div", "vital-bar"), ghost = make("i", "vital-ghost"), fill = make("i", "vital-fill");
  bar.setAttribute("role", "meter");
  bar.setAttribute("aria-label", TEXT.health);
  bar.append(ghost, fill);
  const vitalHead = make("div", "vital-head");
  vitalHead.append(vitalName, vitalText);
  vital.append(vitalHead, bar);

  // --- Chân dung. Đổi đội hình thì điền lại, xem fillTeam ---
  const team = make("div", "team"), mates = HERO_ACTIONS.map(action => {
    const card = make("button", "mate"), key = make("span", "mate-key"), hp = make("i", "mate-hp"), energy = make("i", "mate-energy"), wait = make("span", "mate-wait");
    card.type = "button";
    card.tabIndex = -1;
    const face = make("span", "mate-face"), lines = make("span", "mate-lines"), track = make("b", ""), track2 = make("b", ""), name = make("span", "mate-name"), picture = faces.canvas();
    track.append(hp);
    track2.append(energy);
    lines.append(name, track, track2);
    face.append(picture, wait);
    card.append(lines, face, key);
    card.addEventListener("pointerdown", event => { event.preventDefault(); input.press(action); input.release(action); });
    team.append(card);
    return { card, key, name, picture, hp: cached(value => { hp.style.transform = value; }), energy: cached(value => { energy.style.transform = value; }), wait: cached(value => { wait.textContent = value; }) };
  });

  const fillTeam = () => mates.forEach(({ card, name, picture }, index) => {
    const { spec } = party.members[index];
    card.setAttribute("aria-label", TEXT.switchTo(spec.name));
    card.style.setProperty("--tone", ELEMENT_COLORS[spec.element]);
    name.textContent = spec.name;
    faces.put(picture, spec.id);
  });

  // --- Kỹ năng, và nút cho điện thoại ---
  const pad = make("div", "pad");
  const button = (action: CombatAction, className: string, label: string) => {
    const made = make("button", `pad-button ${className}`);
    made.type = "button";
    made.tabIndex = -1;
    made.setAttribute("aria-label", label);
    made.addEventListener("pointerdown", event => { event.preventDefault(); made.setPointerCapture(event.pointerId); input.press(action); });
    if (action === "attack") {
      // Đang thủ hay giương cung thì kéo chính ngón đang giữ nút để xoay.
      let x = 0, y = 0;
      made.addEventListener("pointerdown", event => { x = event.clientX; y = event.clientY; });
      made.addEventListener("pointermove", event => {
        if (combat.fighter.holding && made.hasPointerCapture(event.pointerId)) input.drag(event.clientX - x, event.clientY - y);
        x = event.clientX;
        y = event.clientY;
      });
    }
    for (const end of ["pointerup", "pointercancel"] as const) made.addEventListener(end, () => input.release(action));
    pad.append(made);
    return made;
  };
  button("attack", "pad-attack", TEXT.touchAttack).textContent = TEXT.touchAttack;
  button("dodge", "pad-dodge", TEXT.touchDodge).textContent = TEXT.touchDodge;
  button("lock", "pad-lock", TEXT.touchLock).textContent = TEXT.touchLock;
  const flask = button("flask", "pad-flask", TEXT.flask), flaskCount = make("span", "flask-count"), flaskKey = make("span", "spell-key");
  flask.innerHTML = FLASK_ICON;
  flask.append(flaskCount, flaskKey);
  const setFlasks = cached(value => { flaskCount.textContent = value; flask.setAttribute("aria-label", TEXT.flaskCount(Number(value))); flask.classList.toggle("ready", value !== "0"); });
  const setDrink = cached(value => { flask.style.setProperty("--ready", value); });
  const spells = (["skill", "ultimate"] as const).map(action => {
    const made = button(action, `spell spell-${action}`, action), icon = make("span", "spell-icon"), left = make("span", "spell-left"), key = make("span", "spell-key");
    made.append(icon, left, key);
    return { action, made, icon, key, left: cached(value => { left.textContent = value; }), ring: cached(value => { made.style.setProperty("--ready", value); }) };
  });

  // --- Tâm ngắm của cung, và lớp che của Thạch ---
  const cross = make("div", "crosshair"), ward = make("p", "ward");
  const setDraw = cached(value => { cross.style.setProperty("--draw", value); }), setWard = cached(value => { ward.textContent = value; ward.classList.toggle("on", value !== ""); }), setCross = cached(value => { cross.style.transform = value; });
  vital.prepend(ward);

  // --- Thông báo ---
  const note = make("p", "combat-note"), sting = make("div", "sting");
  note.setAttribute("role", "status");
  let noteLeft = 0, stingNow = 0;
  const say = (text: string, seconds: number) => { note.textContent = text; noteLeft = seconds; };
  /** Lời không gấp, như lên cấp: chờ dòng đang hiện xong rồi mới tới lượt. */
  const later: { text: string; seconds: number }[] = [];
  const sayNext = (text: string, seconds: number) => { later.push({ text, seconds }); };

  // --- Số và thanh máu địch, đặt theo vị trí trong thế giới ---
  const numbers = Array.from({ length: NUMBERS }, () => ({ element: make("span", "number-pop"), at: new THREE.Vector3(), age: NUMBER_TIME, life: NUMBER_TIME, drift: 0, rise: 0 }));
  let nextNumber = 0;
  /** Thanh máu cấp cho con nào đang hiện, vì địch có thể thêm bớt lúc chơi. */
  const plates = Array.from({ length: PLATES }, () => {
    const holder = make("div", "foe"), track = make("div", "foe-bar"), hp = make("i", ""), mark = make("span", "foe-marks"), level = make("span", "foe-level");
    track.append(hp);
    holder.append(mark, level, track);
    return { holder, on: false, level: cached(value => { level.textContent = value; }), hp: cached(value => { hp.style.transform = value; }), mark: cached(value => showMarks(mark, value)), weak: cached(value => { holder.classList.toggle("weak", value !== ""); }) };
  });
  world.append(...plates.map(({ holder }) => holder), ...numbers.map(({ element }) => element));
  root.append(sting, vital, team, pad, cross, note);
  layer.prepend(world, root);

  settings.watch(({ controls }) => {
    mates.forEach(({ key }, index) => { key.textContent = keyName(controls.keys[HERO_ACTIONS[index]][0]); });
    flaskKey.textContent = keyName(controls.keys.flask[0]);
    for (const { action, key } of spells) key.textContent = keyName(controls.keys[action][0]);
  });

  const point = new THREE.Vector3();
  /** Trả về false nếu điểm nằm sau lưng camera hoặc ngoài màn hình. */
  const project = (camera: THREE.PerspectiveCamera, at: THREE.Vector3, up: number) => {
    point.set(at.x, at.y + up, at.z).project(camera);
    if (point.z > 1 || Math.abs(point.x) > 1.1 || Math.abs(point.y) > 1.1) return false;
    point.set((point.x * 0.5 + 0.5) * layer.clientWidth, (0.5 - point.y * 0.5) * layer.clientHeight, 0);
    return true;
  };

  const pop = (at: THREE.Vector3, up: number, text: string, className: string, color = "", life = NUMBER_TIME) => {
    const number = numbers[nextNumber = (nextNumber + 1) % NUMBERS];
    number.at.copy(at).y += up;
    number.age = 0;
    number.life = life;
    number.drift = (Math.random() - 0.5) * 46;
    number.rise = Math.random() * 14;
    number.element.textContent = text;
    number.element.className = `number-pop on ${className}`;
    number.element.style.color = color;
  };

  /** Đội và người đang ra sân mà HUD đang vẽ. */
  let shown = "", ghostHp = 1;
  const setFill = cached(value => { fill.style.transform = value; }), setGhost = cached(value => { ghost.style.transform = value; }), setText = cached(value => { vitalText.textContent = value; });
  const scale = (share: number) => `scaleX(${Math.max(0, share).toFixed(3)})`;

  return {
    /** Hiện một dòng thông báo giữa màn hình. */
    say, sayNext,
    handle(event: CombatEvent) {
      if (event.type === "hit" && event.dull) pop(event.at, event.foe.spec.height + 0.3, FIELD_TEXT.dull, "small", "#d9cdb8");
      else if (event.type === "shell") pop(event.at, event.foe.spec.height + 0.8, FIELD_TEXT.shell, "reaction", "#ffd08a", 1.25);
      else if (event.type === "hit") pop(event.at, Math.min(2.6, event.foe.spec.height * 0.85), String(event.damage), event.quiet ? "small" : event.heavy ? "big" : "", ELEMENT_COLORS[event.element]);
      else if (event.type === "reaction") pop(event.at, 2.5, event.spec.name, "reaction", "", 1.25);
      else if (event.type === "hurt") { pop(event.at, 1.5, `-${event.damage}`, "taken"); stingNow = 1; }
      else if (event.type === "dodged") pop(event.at, 1.9, TEXT.dodged, "dodge");
      else if (event.type === "blocked") pop(event.at, 2.1, event.perfect ? TEXT.parried : TEXT.blocked, event.perfect ? "parry" : "dodge", "", event.perfect ? 1.1 : NUMBER_TIME);
      else if (event.type === "heal") pop(event.at, 1.7, `+${event.amount}`, "healed");
      else if (event.type === "flask") { if (event.what === "filled") sayNext(TEXT.flaskNote.filled, 2); else if (event.what !== "drunk") say(TEXT.flaskNote[event.what], 2); }
      else if (event.type === "down") say(TEXT.fallen(event.name), 2.4);
      else if (event.type === "wipe") say(TEXT.wiped, COMBAT.wipe.wait + COMBAT.wipe.dark + 0.8);
    },

    update(dt: number, camera: THREE.PerspectiveCamera) {
      const { active, index } = party, share = active.hp / active.maxHp;
      const now = `${party.team} ${index}`;
      if (shown !== now) {
        shown = now;
        fillTeam();
        ghostHp = share;
        vitalName.textContent = active.spec.name;
        root.style.setProperty("--tone", ELEMENT_COLORS[active.spec.element]);
        for (const { action, icon, made } of spells) {
          made.setAttribute("aria-label", active.spec[action].name);
          icon.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[action][active.spec.id]}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        }
        mates.forEach(({ card }, i) => card.setAttribute("aria-pressed", String(i === index)));
      }
      ghostHp = share > ghostHp ? share : Math.max(share, ghostHp - dt * 0.45);
      setFill(scale(share));
      setGhost(scale(ghostHp));
      setText(`${Math.ceil(active.hp)} / ${active.maxHp}`);
      vital.classList.toggle("low", share < 0.3);
      party.members.forEach((member, i) => {
        const mate = mates[i];
        mate.hp(scale(member.hp / member.maxHp));
        mate.energy(scale(member.energy / COMBAT.energyMax));
        mate.wait(member.hp > 0 && member.cooldown > 0 && i !== index ? String(Math.ceil(member.cooldown)) : "");
        mate.card.classList.toggle("fallen", member.hp <= 0);
        mate.card.classList.toggle("low", member.hp < member.maxHp * 0.3);
        mate.card.classList.toggle("charged", member.energy >= COMBAT.energyMax);
      });
      const [skill, ultimate] = spells;
      skill.ring((1 - active.cooldown / party.cooldownOf(active)).toFixed(3));
      skill.left(active.cooldown > 0 ? (active.cooldown < 1 ? active.cooldown.toFixed(1).replace(".", ",") : String(Math.ceil(active.cooldown))) : "");
      skill.made.classList.toggle("ready", active.cooldown <= 0);
      ultimate.ring((active.energy / COMBAT.energyMax).toFixed(3));
      ultimate.made.classList.toggle("ready", active.energy >= COMBAT.energyMax);

      const { fighter, targeting: { target } } = combat, aiming = fighter.action === "aim";
      cross.classList.toggle("on", aiming);
      if (aiming) {
        // Đang khóa thì tên bay về mục tiêu, nên tâm ngắm nằm trên nó.
        const locked = target !== null && project(camera, target.position, target.spec.height * 0.55);
        setCross(locked ? `translate(${(point.x - layer.clientWidth / 2).toFixed(1)}px, ${(point.y - layer.clientHeight / 2).toFixed(1)}px)` : "none");
        setDraw(fighter.draw.toFixed(2));
        cross.classList.toggle("full", fighter.draw >= 1);
      }
      setFlasks(String(combat.flasks));
      setDrink(fighter.action === "drink" ? Math.min(1, fighter.time / fighter.duration).toFixed(2) : "0");
      setWard(combat.ward.left > 0 ? TEXT.ward(Math.ceil(combat.ward.left)) : "");

      const next = later[0];
      if (next && (noteLeft <= 0 || note.textContent === TEXT.resting)) { later.shift(); say(next.text, next.seconds); }
      if (combat.resting && noteLeft <= 0.2 && !later.length) say(TEXT.resting, 0.5);
      noteLeft -= dt;
      note.classList.toggle("on", noteLeft > 0);
      stingNow = Math.max(0, stingNow - dt * 2.6);
      sting.style.opacity = Math.max(stingNow * 0.8, share < 0.3 && share > 0 ? 0.22 : 0).toFixed(2);

      let used = 0;
      for (const foe of combat.foes) {
        if (used === PLATES || !foe.alive || !(foe.awake || foe.hp < foe.spec.hp) || !project(camera, foe.position, foe.spec.height + 0.3)) continue;
        const each = plates[used++], { holder } = each;
        if (!each.on) { each.on = true; holder.classList.add("on"); }
        holder.style.transform = `translate(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px)`;
        holder.classList.toggle("locked", combat.targeting.target === foe);
        each.level(TEXT.foeLevel(foe.level));
        each.hp(scale(foe.hp / foe.spec.hp));
        each.mark(foe.marks.list.map(({ mark }) => mark).join(" "));
        each.weak(foe.weak.left > 0 ? "yếu" : "");
      }
      for (const each of plates.slice(used)) if (each.on) { each.on = false; each.holder.classList.remove("on"); }
      for (const number of numbers) {
        if (number.age >= number.life) continue;
        number.age += dt;
        const t = number.age / number.life;
        if (t >= 1 || !project(camera, number.at, 0)) { number.element.classList.remove("on"); if (t >= 1) continue; }
        const punch = 1 + 0.7 * Math.max(0, 1 - number.age / 0.12);
        number.element.style.transform = `translate(${(point.x + number.drift * Math.min(1, t * 2)).toFixed(1)}px, ${(point.y - number.rise - 42 * (1 - (1 - t) ** 2)).toFixed(1)}px) translate(-50%, -50%) scale(${punch.toFixed(2)})`;
        number.element.style.opacity = Math.min(1, (1 - t) * 3).toFixed(2);
      }
    },
  };
}

