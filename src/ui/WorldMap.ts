import type { Combat, Station } from "../combat/Combat";
import type { Progress } from "../adventure/Progress";
import { AREAS, MAP_STATIONS, MAP_VIEWS, ZONE_TAGS } from "../data/map";
import { ZONES } from "../data/regions";
import { MAP_TEXT as T } from "../data/strings";
import { settings } from "../settings/settings";
import { areaAt } from "../world/areas";
import { make } from "./dom";
import { drawMap, exploredIn, fitView } from "./mapDrawing";

export interface WorldMapOptions {
  combat: Combat; progress: Progress;
  level(): number;
  /** Mục tiêu đang theo: dòng chữ, và chỗ của nó nếu chỉ ra được. */
  goal(): { text: string; at: { x: number; z: number } | null };
  bridgeOpen(): boolean;
  /** Dịch chuyển tới một trạm đã ghé. Bản đồ đã đóng khi hàm này chạy. */
  onTravel(station: Station): void;
  onClose(): void;
}
const FLAME = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M10.800 1.500h2.400v2.300h-2.400zM7 4.600h10v2H7zM7.600 18h8.800v2H7.600zM11 20.500h2V23h-2z"/><path d="M8 7.400h8c2.600 3 2.600 6.800 0 9.800H8c-2.600-3-2.600-6.800 0-9.800z"/></svg>`;
const ARROW = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 22 4.500 4.500 12 8.500l7.500-4z" fill="#1f6f8b" stroke="#fff8e6" stroke-width="2" stroke-linejoin="round"/></svg>`;

/** Bản đồ: khu đã đi, mục tiêu, cấp đề nghị, và trạm để dịch chuyển. Mở thì game tạm dừng. */
export function createWorldMap(layer: HTMLElement, { combat, progress, level, goal, bridgeOpen, onTravel, onClose }: WorldMapOptions) {
  const panel = make("section", "card settings map-menu gone"), title = make("h1", "", T.title), tabs = make("div", "tabs"), body = make("div", "map-body"), sheet = make("div", "map-sheet"), canvas = make("canvas", "map-canvas"), pins = make("div", "map-pins"), side = make("div", "map-side");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-labelledby", title.id = "map-title");
  panel.inert = true;
  tabs.setAttribute("role", "tablist");
  sheet.id = "map-sheet";
  sheet.setAttribute("role", "tabpanel");
  sheet.append(canvas, pins);
  const zoneName = make("h2"), zoneLevel = make("p", "map-level"), warn = make("p", "map-warn"), explored = make("p", "map-small"), goalTitle = make("h2", "", T.goal), goalText = make("p", "map-goal"), stationTitle = make("h2", "", T.stations), lock = make("p", "map-lock"), list = make("div", "map-list");
  lock.setAttribute("role", "status");
  side.append(zoneName, zoneLevel, warn, explored, goalTitle, goalText, stationTitle, lock, list);
  const foot = make("div", "settings-foot"), done = make("button", "play", T.done);
  done.type = "button";
  foot.append(done);
  body.append(sheet, side);
  panel.append(title, tabs, body, foot);
  layer.append(panel);

  let shown = MAP_VIEWS[0];
  const heads = MAP_VIEWS.map(view => {
    const head = make("button", "tab", ZONES.find(({ id }) => id === view.id)?.name ?? T.all);
    head.type = "button";
    head.id = `map-tab-${view.id}`;
    head.setAttribute("role", "tab");
    head.setAttribute("aria-controls", sheet.id);
    head.addEventListener("click", () => { shown = view; paint(); });
    tabs.append(head);
    return head;
  });
  tabs.addEventListener("keydown", event => {
    const way = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!way) return;
    const next = (MAP_VIEWS.indexOf(shown) + way + MAP_VIEWS.length) % MAP_VIEWS.length;
    shown = MAP_VIEWS[next];
    paint();
    heads[next].focus();
  });

  const go = (station: Station) => { if (combat.teamLock) return; hide(); onTravel(station); };
  const zoneAt = ({ x, z }: { x: number; z: number }) => areaAt(x, z, 8)?.zone ?? null;

  function paint() {
    const width = sheet.clientWidth, height = sheet.clientHeight, dots = Math.min(2, devicePixelRatio || 1), locked = combat.teamLock, all = shown.id === "all";
    canvas.width = Math.max(1, Math.round(width * dots));
    canvas.height = Math.max(1, Math.round(height * dots));
    drawMap(canvas, fitView(shown, canvas.width, canvas.height), progress.areas, bridgeOpen());
    const fit = fitView(shown, width, height), inside = (x: number, y: number) => x > 0 && y > 0 && x < width && y < height;
    heads.forEach((head, i) => { head.setAttribute("aria-selected", String(MAP_VIEWS[i] === shown)); head.tabIndex = MAP_VIEWS[i] === shown ? 0 : -1; });
    sheet.setAttribute("aria-labelledby", `map-tab-${shown.id}`);

    pins.replaceChildren();
    const pin = <E extends HTMLElement>(element: E, x: number, z: number) => {
      const left = x * fit.scale + fit.left, top = z * fit.scale + fit.top;
      if (!inside(left, top)) return null;
      element.style.left = `${left.toFixed(1)}px`;
      element.style.top = `${top.toFixed(1)}px`;
      pins.append(element);
      return element;
    };
    if (all) {
      for (const { zone, x, z } of ZONE_TAGS) {
        const { name, from, to } = ZONES.find(({ id }) => id === zone)!, tag = make("div", "map-zone");
        tag.append(make("b", "", name), make("span", "", T.levels(from, to)));
        pin(tag, x, z);
      }
    } else for (const { id, name, x: middle, z: line, label: [x, z] = [middle, line], zone } of AREAS) if (zone === shown.id && progress.areas.has(id)) pin(make("div", "map-area", name), x, z);

    list.replaceChildren();
    for (const { id, name, zone } of MAP_STATIONS) {
      const station = combat.stations.find(each => each.id === id);
      if (!station) continue;
      const seen = progress.stations.has(id), { x, z } = station.point;
      if (seen) {
        const mark = make("button", "map-station");
        mark.type = "button";
        mark.innerHTML = FLAME;
        mark.setAttribute("aria-label", T.travel(name));
        mark.setAttribute("aria-disabled", String(locked !== null));
        mark.title = name;
        mark.addEventListener("click", () => go(station));
        pin(mark, x, z);
      }
      if (!all && zone !== shown.id) continue;
      const row = make("button", "map-row"), label = make("span", "", seen ? name : T.unknown), what = make("small", "", seen ? T.go : T.notYet);
      row.type = "button";
      row.disabled = !seen;
      row.setAttribute("aria-disabled", String(!seen || locked !== null));
      row.append(label, what);
      row.addEventListener("click", () => go(station));
      list.append(row);
    }
    lock.textContent = locked ? T.locked[locked] : "";
    lock.hidden = !locked;

    const want = goal(), { position, facing } = combat.player, there = want.at && zoneAt(want.at);
    if (want.at) { const flag = make("div", "map-flag"); flag.setAttribute("role", "img"); flag.setAttribute("aria-label", T.goal); pin(flag, want.at.x, want.at.z); }
    const me = make("div", "map-me");
    me.innerHTML = ARROW;
    me.setAttribute("role", "img");
    me.setAttribute("aria-label", T.you);
    me.style.rotate = `${(-facing).toFixed(3)}rad`;
    pin(me, position.x, position.z);

    goalText.textContent = want.text;
    if (there && !all && there !== shown.id) goalText.textContent += ` (${ZONES.find(({ id }) => id === there)!.name})`;
    const zone = ZONES.find(({ id }) => id === (all ? zoneAt(position) ?? "lang" : shown.id))!, mine = level(), { have, all: count } = exploredIn(zone.id, progress.areas);
    zoneName.textContent = zone.name;
    zoneLevel.textContent = T.suggested(zone.from, zone.to);
    warn.textContent = T.tooLow(zone.from, mine);
    warn.hidden = mine >= zone.from;
    explored.textContent = T.explored(have, count);
  }

  function hide() {
    (document.activeElement as HTMLElement | null)?.blur();
    panel.classList.add("gone");
    panel.inert = true;
  }
  function close() {
    if (panel.inert) return;
    hide();
    onClose();
  }
  done.addEventListener("click", close);
  addEventListener("resize", () => { if (!panel.inert) paint(); });
  addEventListener("keydown", event => {
    if (panel.inert || event.repeat || !settings.value.controls.keys.map.includes(event.code)) return;
    event.preventDefault();
    close();
  });

  return {
    get isOpen() { return !panel.inert; },
    show() {
      const here = zoneAt(combat.player.position);
      shown = MAP_VIEWS.find(({ id }) => id === here) ?? MAP_VIEWS[0];
      panel.classList.remove("gone");
      panel.inert = false;
      paint();
      heads[MAP_VIEWS.indexOf(shown)].focus({ preventScroll: true });
    },
    close,
  };
}
