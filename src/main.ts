import "./ui/style.css";
import * as THREE from "three";
import { createMixer } from "./audio/mixer";
import { FollowCamera } from "./camera/FollowCamera";
import { Combat } from "./combat/Combat";
import { CombatVfx } from "./combat/CombatVfx";
import { createInput } from "./core/input";
import { loadModel } from "./core/models";
import { createStage, STEP } from "./core/stage";
import { CAMERA } from "./data/camera";
import { BOSS } from "./data/boss";
import { BULL } from "./data/bull";
import { COMBAT, ELEMENT_COLORS } from "./data/combat";
import { HEROES } from "./data/characters";
import { FIELD_TEXT, TEXT } from "./data/strings";
import { LAKES } from "./data/terraces";
import { SHADOW_AHEAD } from "./data/look";
import { PLAYER } from "./data/player";
import { FALL } from "./data/world";
import { BossView } from "./enemies/BossView";
import type { BullDuelNews } from "./enemies/BullDuel";
import { BullView } from "./enemies/BullView";
import type { Camp } from "./enemies/Camp";
import { CampView } from "./enemies/CampView";
import type { DuelNews } from "./enemies/Duel";
import { HeroAnimator, type ActView } from "./player/HeroAnimator";
import { createDa } from "./player/DaModel";
import { createLam } from "./player/LamModel";
import { createMoc } from "./player/MocModel";
import { createFlask } from "./player/flask";
import { createNhien } from "./player/NhienModel";
import { PlayerController } from "./player/PlayerController";
import { createThach } from "./player/ThachModel";
import { createVy } from "./player/VyModel";
import { keyName } from "./settings/keys";
import { settings } from "./settings/settings";
import { Adventure } from "./adventure/Adventure";
import { AdventureView } from "./adventure/AdventureView";
import { FieldsView } from "./adventure/FieldsView";
import { Progress } from "./adventure/Progress";
import { goalOf, goalTarget } from "./adventure/Journey";
import { CHESTS } from "./data/adventure";
import { CAMPS } from "./data/enemies";
import { FIELD_CAMPS, FIELD_CHESTS } from "./data/fieldQuest";
import { ZONES } from "./data/regions";
import { browserSlot, type SaveData } from "./save/save";
import { Growth } from "./growth/Growth";
import { captureGame, restoreGrowth, restoreParty, restoreProgress } from "./save/session";
import { createBossBar } from "./ui/BossBar";
import { createCombatHud } from "./ui/CombatHud";
import { createHud } from "./ui/Hud";
import { createPicture, Faces } from "./ui/portraits";
import { createQuestHud } from "./ui/QuestHud";
import { createSettingsMenu } from "./ui/SettingsMenu";
import { createStartCard } from "./ui/StartCard";
import { createTeamMenu } from "./ui/TeamMenu";
import { createWorldMap } from "./ui/WorldMap";
import { createSky } from "./world/Sky";
import { CollisionWorld } from "./world/Collision";
import { Regions } from "./world/regions/Regions";
import { terraceRegion } from "./world/regions/terraces";
import { villageRegion } from "./world/regions/village";
import { RopeBridgeView } from "./world/terraces/ropeBridge";
import { terraceStations } from "./world/terraces/Terraces";
import { Water } from "./water/Water";
import { updateViewInfo, windTime } from "./world/toon";
import { VILLAGE } from "./world/Village";

const layer = document.querySelector<HTMLElement>("#layer")!;
const card = createStartCard(layer, { resume: play, continueGame: () => begin(true), newGame: () => begin(false), settings: openSettings, station: () => { toStation?.(); play(); }, team: () => openTeam(true), map: () => openMap(true) });
const menu = createSettingsMenu(layer, () => card.back());
/** Cầm vũ khí trên tay thêm chừng này giây sau khi hết đánh. */
const COMBAT_READY = 3.5;
const mixer = createMixer();
const stage = createStage(document.querySelector<HTMLElement>("#game")!);
stage.setPaused(true);
const input = createInput(stage.canvas, layer, pause);
let started = false, pausedAt = 0;
let toStation: (() => void) | undefined;
const slot = browserSlot();
/** Mở bằng ?phong-thu, chỉ trong bản phát triển: không bao giờ đọc hay ghi bản lưu. */
const inLab = import.meta.env.DEV && new URLSearchParams(location.search).has("phong-thu");
/** Áp bản lưu vào thế giới, hoặc bắt đầu bản lưu mới. Có sau khi dựng xong làng. */
let enter: ((saved: SaveData | null) => Promise<void>) | undefined;

/** Từ menu chính vào game. Thế giới lúc này còn nguyên như mới dựng, nên Chơi mới không phải dọn gì. */
function begin(again: boolean) {
  const { found } = slot;
  if (!again && !inLab) slot.startOver();
  void enter?.(again && !inLab && found.status === "ready" ? found.data : null);
  play();
}

function play() {
  if (!started) view?.behind(player!.facing);
  started = true;
  card.hide();
  mixer.wake();
  stage.setPaused(false);
  input.setActive(true);
}
function pause() {
  if (stage.paused) return;
  pausedAt = performance.now();
  stage.setPaused(true);
  input.setActive(false);
  card.showPause();
}
function openSettings() {
  card.hide();
  menu.show();
}
/** Mở từ thẻ tạm dừng thì đóng xong về lại thẻ, mở lúc đang chơi thì chơi tiếp ngay. */
let teamMenu: ReturnType<typeof createTeamMenu> | undefined, teamFromCard = false;
function openTeam(fromCard = false) {
  teamFromCard = fromCard;
  if (fromCard) card.hide();
  else { stage.setPaused(true); input.setActive(false); }
  teamMenu?.show();
}
let worldMap: ReturnType<typeof createWorldMap> | undefined, mapFromCard = false;
function openMap(fromCard = false) {
  mapFromCard = fromCard;
  if (fromCard) card.hide();
  else { stage.setPaused(true); input.setActive(false); }
  worldMap?.show();
}
/**
 * Đang khóa chuột thì trình duyệt nuốt phím Esc để nhả chuột, và menu mở theo pointerlockchange trong input.ts.
 * Ở đây lo các trường hợp còn lại. Vài trình duyệt gửi cả hai cho cùng một lần bấm, nên bỏ Esc đến ngay sau khi vừa dừng.
 */
addEventListener("keydown", event => {
  if (event.code !== "Escape" || event.repeat || performance.now() - pausedAt < 250) return;
  if (menu.isOpen) menu.close();
  else if (teamMenu?.isOpen) teamMenu.close();
  else if (worldMap?.isOpen) worldMap.close();
  else if (!stage.paused) pause();
  else if (started) play();
});

let player: PlayerController | undefined;
let view: FollowCamera | undefined;

/** Chờ trang vẽ một nhịp. Dùng kênh tin nhắn vì setTimeout bị trình duyệt kéo dài khi gọi lồng nhau. */
const breath = new MessageChannel();
const breathe = () => new Promise<void>(resolve => { breath.port1.onmessage = () => resolve(); breath.port2.postMessage(null); });

async function build() {
  // Nhường một nhịp để thẻ "Đang dựng làng" kịp hiện trước khi máy bận.
  await new Promise(resolve => setTimeout(resolve, 30));
  const palms = await Promise.all([loadModel("low-poly-curved-palm-tree.glb"), loadModel("low-poly-tall-palm-tree.glb")]);
  // Phòng thử nghiệm chỉ có trong bản phát triển, mở bằng ?phong-thu. Bản đóng gói không chứa dòng nào của nó.
  const lab = inLab ? await import("./lab/lab") : null;
  const progress = new Progress(), water = new Water(progress);
  const world = new CollisionWorld(PLAYER.move.walkableNormalY), regions = new Regions([villageRegion(palms), terraceRegion(water), ...lab ? [lab.LAB_REGION] : []], {
    world, scene: stage.scene, prepare: mesh => stage.renderer.compileAsync(mesh, stage.camera, stage.scene),
  });
  const { ground } = regions, sky = createSky(), heroes = { lam: createLam(), nhien: createNhien(), moc: createMoc(), thach: createThach(), vy: createVy(), da: createDa() };
  stage.scene.add(sky.group, ...Object.values(heroes).map(hero => hero.group));
  await regions.arrive(lab ? lab.LAB_REGION.id : "lang", breathe);

  const hero = player = new PlayerController({
    world, water, ...VILLAGE, ...lab?.LAB_START,
    onRespawn: () => camera.behind(hero.facing),
    onLand: speed => {
      const { landFrom, landFull } = CAMERA.shake;
      if (speed > landFrom) camera.shake(0.35 + 0.65 * (speed - landFrom) / (landFull - landFrom));
    },
  });
  const camera = view = new FollowCamera(stage.camera, world);
  camera.behind(hero.facing);
  toStation = () => {
    combat.rest();
    hero.teleport(combat.station.point, combat.station.facing);
    hero.stamina.refill();
    camera.behind(hero.facing);
  };
  // Vừa bật rung thì rung thử một cái cho người chơi thấy.
  let shake = settings.value.graphics.shake;
  settings.watch(({ graphics }) => {
    if (graphics.shake && !shake) camera.shake(1);
    shake = graphics.shake;
  });
  /** Đang chờ vùng mới sau màn mờ. */
  let travelling = false;
  const setOut = (region: string) => { travelling = true; hud.heading(ZONES.find(({ id }) => id === region)?.name ?? null); }, landed = () => { travelling = false; hud.heading(null); };
  const combat = new Combat({ world, water, camps: [...CAMPS, ...FIELD_CAMPS], player: hero, ground, station: VILLAGE.station, stations: [...VILLAGE.stations, ...terraceStations, ...lab ? [lab.LAB_STATION] : []], boss: true, bull: true, onBlow: blow => adventure.blow(blow), onSlain: foe => adventure.slain(foe), onBossDown: () => adventure.bossDown(), onBullDown: () => adventure.bullDown(), onRevive: () => camera.behind(hero.facing) });
  const growth = new Growth(progress), adventure = new Adventure({ world, ground, combat, progress, growth, water });
  const save = () => inLab || hud.saved(slot.write(captureGame(combat, progress, growth)));
  enter = async saved => {
    if (!saved) { save(); return; }
    restoreProgress(saved, progress);
    restoreGrowth(saved, growth);
    adventure.restore();
    // Lưu ở vùng khác thì vùng đó phải có đất rồi mới đặt người vào được.
    const spot = saved.place ?? combat.stations.find(({ id }) => id === saved.station)?.point, region = spot ? regions.idAt(spot.x, spot.z) : "lang", state = regions.stateOf(region);
    if (state === "away" || state === "building") {
      setOut(region);
      await regions.arrive(region, breathe);
      landed();
    }
    restoreParty(saved, combat, world);
    camera.behind(hero.facing);
  };
  const vfx = new CombatVfx(combat, ground), camps = new Map<Camp, CampView>();
  const showCamp = (camp: Camp) => { const view = new CampView(camp); camps.set(camp, view); stage.scene.add(view.group); };
  const dropCamp = (camp: Camp) => { combat.removeCamp(camp); camps.get(camp)?.dispose(); camps.delete(camp); };
  const relics = new AdventureView(adventure, progress, vfx), duel = combat.duel!, giant = new BossView(duel.boss), buffalo = new BullView(combat.bull!);
  const ropeBridge = new RopeBridgeView(adventure.ropeBridge), fieldsView = new FieldsView(adventure, progress, vfx);
  stage.scene.add(relics.group, fieldsView.group, giant.group, buffalo.group, vfx.group, ropeBridge.group);
  combat.camps.forEach(showCamp);
  // Cho nhân vật đứng hẳn xuống đất trước khung hình đầu tiên.
  const idle = { x: 0, y: 0, jumpHeld: false, takeJumpPress: () => false };
  for (let i = 0; i < 30; i += 1) hero.step(STEP, idle, camera.angle);
  const flask = createFlask();
  // Gắn sẵn để được biên dịch cùng mọi thứ đang ẩn.
  flask.show(heroes.lam, true);
  flask.show(heroes.lam, false);
  const cast = combat.party.roster.map(({ spec }) => ({ spec, model: heroes[spec.id], animator: new HeroAnimator(heroes[spec.id], spec.id) }));
  for (const { model, animator } of cast) { animator.update(1, hero, 0); model.group.visible = false; }
  const faces = new Faces(cast.map(({ spec, model }) => ({ id: spec.id, hero: model, back: ELEMENT_COLORS[spec.element], picture: createPicture() })));
  const combatHud = createCombatHud(layer, combat, input, faces);
  teamMenu = createTeamMenu(layer, {
    combat, growth, faces,
    onChange: () => { adventure.applyRewards(); save(); },
    onClose: () => { if (teamFromCard) card.back("team"); else play(); },
  });
  const goalAt = new THREE.Vector3();
  worldMap = createWorldMap(layer, {
    combat, progress, level: () => growth.level, bridgeOpen: () => progress.flags.has("shardTaken"),
    goal: () => ({ text: goalOf(progress).text, at: goalTarget(progress, hero.position, ground, goalAt, adventure.bridge.shown) }),
    onTravel: station => {
      play();
      combat.settleAt(station);
      void travel(regions.idAt(station.point.x, station.point.z), station.point, station.facing);
    },
    onClose: () => { if (mapFromCard) card.back("map"); else play(); },
  });
  const bossBar = createBossBar(layer, combat);
  const questHud = createQuestHud(layer, input, adventure, progress, ground);
  let stalePictures = true;
  stage.canvas.addEventListener("webglcontextrestored", () => { stalePictures = true; });
  const hud = createHud(layer), feet = new THREE.Vector3(), chest = new THREE.Vector3(), aim = new THREE.Vector3(), ahead = new THREE.Vector3(), still = { x: 0, y: 0 };
  const act: ActView = { name: "hit1", time: 0, windup: 0, active: 0, total: 1, stepBack: false, hold: null };
  /** Tia nhìn qua tâm màn hình, để tên của Vy bay đúng chỗ tâm ngắm. */
  const sight = combat.sight = { from: new THREE.Vector3(), way: new THREE.Vector3(0, 0, -1) };
  let time = 0, armed = 0, flick = 0, wavesSeen = 0;
  /** Nhắc cách phá mai cua một lần, sau ba đòn vướng mai mà chưa vỡ được cái nào. */
  let dulls = 0, shellTold = false;

  /** Trận trùm: chuông lắc, camera rung, và một dòng chữ khi có điều cần biết. */
  const duelNews = (what: DuelNews) => {
    const { boss } = duel, { say } = combatHud, { duel: text } = TEXT;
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
  let luresSeen = 0, stompsSeen = 0;
  const bullNews = (what: BullDuelNews) => {
    const { boss, sluices } = combat.bull!, { say, sayNext } = combatHud, { bull: text, duel: { crack } } = TEXT;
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

  /** Đang nói chuyện thì không phím nào tới được nhân vật. */
  const quiet = { ...idle, held: () => false, takePress: () => false };
  /** Tới một chỗ ở vùng khác: tối màn hình, dựng xong mới đặt người. */
  const travel = async (region: string, point: THREE.Vector3, facing: number) => {
    if (travelling) return;
    setOut(region);
    await regions.arrive(region, breathe);
    hero.teleport(point, facing);
    camera.behind(facing);
    landed();
  };
  const bench = lab?.openLab({ layer, stage, combat, progress, growth, adventure, vfx, ground, world, regions, travel, showCamp, dropCamp, hero });

  stage.onStep(dt => {
    if (travelling) return;
    input.update(dt);
    combat.step(dt, adventure.talk ? quiet : input, camera.angle);
    adventure.step(dt, input);
    regions.hold(hero.position);
    bench?.step(dt);
  });
  stage.onFrame((dt, alpha) => {
    if (stalePictures && !stage.renderer.getContext().isContextLost()) { stalePictures = false; faces.paint(stage.renderer); }
    time += dt;
    if (input.takePress("team") && !stage.paused && !travelling) openTeam();
    if (input.takePress("map") && !stage.paused && !travelling) openMap();
    windTime.value = time;
    hero.renderPosition(alpha, feet);
    const facing = hero.renderFacing(alpha);
    // Tạm dừng thì mọi hoạt ảnh đứng lại; khựng hình thì chỉ người và địch đứng, tia lửa vẫn bay.
    const live = stage.paused && started ? 0 : dt, moving = combat.frozen ? 0 : live;
    for (const event of combat.drain()) {
      vfx.handle(event, feet);
      combatHud.handle(event);
      bench?.handle(event);
      if (event.type === "station") save();
      if (event.type === "hit" && event.dull && !shellTold && (dulls += 1) >= 3) { shellTold = true; combatHud.say(FIELD_TEXT.shellHint, 4.5); }
      if (event.type === "shell") shellTold = true;
      // Đang đánh trùm thì chưa lưu: mở lại game là trận đặt lại từ đầu, đội và bình cũng như lúc trước trận.
      if (event.type === "flask" && (event.what === "drunk" || event.what === "filled") && !combat.fight) save();
      if (event.type === "duel") duelNews(event.what);
      if (event.type === "bull") bullNews(event.what);
      if (event.type === "shake") camera.shake(event.power);
      if (event.type === "blink") camera.slide(event.from, event.to);
      if (event.type === "beat" || event.type === "hit" || event.type === "hurt" || event.type === "blocked") armed = COMBAT_READY;
    }
    for (const event of adventure.drain()) {
      relics.handle(event);
      fieldsView.handle(event);
      if (event.type === "water") combatHud.say(FIELD_TEXT.water(LAKES.find(({ id }) => id === event.lake)!.name, event.high), 2.4);
      if (event.type === "raft") combatHud.say(FIELD_TEXT.raft, 2.2);
      if (event.type === "needsRaft") combatHud.say(FIELD_TEXT.needsRaft, 2.6);
      if (event.type === "water" || event.type === "raft") save();
      if (event.type === "chest") {
        const field = FIELD_CHESTS.some(({ id }) => id === event.spec.id), all = field ? FIELD_CHESTS : CHESTS;
        combatHud.say(`${TEXT.rewards[event.spec.kind]}. ${TEXT.chestCount(all.filter(({ id }) => progress.chests.has(id)).length, all.length, ZONES[field ? 1 : 0].name)}.`, 3.6);
      }
      if (event.type === "damShut") combatHud.say(FIELD_TEXT.damShut(event.left), 2.6);
      if (event.type === "damFixed") {
        combatHud.say(FIELD_TEXT.damFixed, 3.6);
        camera.shake(0.6);
        if (event.joined) combatHud.sayNext(FIELD_TEXT.joined(HEROES.find(({ id }) => id === "thach")!.name, input.touch ? null : keyName(settings.value.controls.keys.team[0])), 5);
      }
      if (event.type === "flock") combatHud.say(FIELD_TEXT.flock(event.left), 3);
      if (event.type === "solved") combatHud.say(TEXT.solved[event.puzzle], 3.6);
      if (event.type === "needs") combatHud.say(TEXT.needsHero(HEROES.find(({ id }) => id === event.hero)!.name, input.touch ? null : keyName(settings.value.controls.keys.team[0])), 4.5);
      if (event.type === "bridge") combatHud.say(TEXT.bridgeShown, 3);
      if (event.type === "lamp" && !event.right) combatHud.say(TEXT.lampWrong, 1.6);
      if (event.type === "gateShut") combatHud.say(TEXT.gateMissing(event.missing), 2.6);
      if (event.type === "gate") { combatHud.say(TEXT.gateOpened, 3.6); camera.shake(0.8); }
      if (event.type === "shard") combatHud.say(TEXT.shardTaken, 5);
      if (event.type === "shard2") combatHud.say(TEXT.shard2Taken, 5);
      if (event.type === "ropeBridge") combatHud.sayNext(TEXT.ropeBridge, 5);
      // Sân làng là chỗ bắt đầu, khỏi báo.
      if (event.type === "area" && progress.areas.size > 1) combatHud.sayNext(TEXT.newArea(event.name), 1.8);
      if ((event.type === "area" || event.type === "stationFound") && !combat.fight) save();
      if (event.type === "level") combatHud.sayNext(TEXT.levelUp(event.level), 3);
      if (["chest", "solved", "met", "level", "cleared", "gate", "bossDown", "shard", "bullDown", "shard2", "damFixed", "flock"].includes(event.type)) save();
    }
    const { fighter, party } = combat, { move } = fighter;
    armed = fighter.action || combat.fighting ? COMBAT_READY : Math.max(0, armed - live);
    if (fighter.action) {
      Object.assign(act, { name: fighter.action, time: fighter.time + (combat.frozen || stage.paused ? 0 : alpha * STEP), windup: move?.windup ?? 0, active: move?.active ?? 0, total: fighter.duration, stepBack: combat.steppingBack, hold: fighter.action === "aim" ? fighter.draw : fighter.action === "guard" ? 1 : null });
    }
    cast.forEach(({ spec: { id }, model, animator }) => {
      model.group.visible = id === party.active.spec.id;
      if (!model.group.visible) return;
      model.group.position.copy(feet);
      animator.update(moving, hero, facing, fighter.action ? act : null, armed > 0 && fighter.action !== "drink");
      flask.show(model, fighter.action === "drink");
      model.setOpacity(camera.bodyOpacity);
    });

    const target = combat.targeting.target, look = stage.paused ? still : input.takeLook();
    const aiming = combat.fighter.action === "aim";
    if (aiming) { look.x *= CAMERA.aim.look; look.y *= CAMERA.aim.look; }
    if (target && !stage.paused) {
      // Đang khóa thì chuột ngang dùng để vẩy đổi mục tiêu, không xoay camera.
      flick = flick * Math.exp(-6 * dt) + look.x;
      if (Math.abs(flick) > COMBAT.lock.flick) { combat.flick(Math.sign(flick)); flick = 0; }
      look.x = 0;
    } else flick = 0;
    if (started) camera.update(dt, feet, look, hero.state === "glide", target ? target.renderPosition(alpha, aim) : null, aiming);
    else camera.update(dt, feet, { x: dt * 0.05, y: 0 }, false);
    sight.from.copy(stage.camera.position);
    stage.camera.getWorldDirection(sight.way);
    for (const camp of camps.values()) camp.update(moving, alpha, feet);
    giant.update(moving, alpha, feet);
    buffalo.update(moving, alpha, feet, stage.camera.position);
    // Ở ruộng thì làng chỉ còn hình nhìn từ xa, rương và cầu đá của làng cũng nghỉ theo.
    const home = regions.detailed("lang");
    relics.group.visible = home;
    if (home) relics.update(live, feet, stage.camera.position);
    fieldsView.group.visible = regions.detailed("ruong-bac-thang");
    if (fieldsView.group.visible) fieldsView.update(live, alpha, hero, feet, stage.camera.position, combat.foes);
    ropeBridge.update(stage.camera.position);
    vfx.update(live, alpha, feet);

    updateViewInfo(stage.camera, chest.set(feet.x, feet.y + 0.95, feet.z), stage.canvas.height / settings.value.graphics.resolution);
    // Vùng bóng lệch về phía đang nhìn, vì sau lưng camera không cần bóng.
    stage.focus(ahead.set(feet.x - Math.sin(camera.angle) * SHADOW_AHEAD, feet.y, feet.z - Math.cos(camera.angle) * SHADOW_AHEAD));
    if (!travelling) regions.update(feet);
    regions.animate(time, dt, stage.camera.position, chest, ahead);
    sky.update(time, stage.camera);
    const dark = THREE.MathUtils.clamp((FALL.fadeY - feet.y) / (FALL.fadeY - FALL.killY), 0, 1);
    combatHud.update(live, stage.camera);
    bench?.update();
    bossBar(live);
    questHud.update(stage.camera, feet);
    hud.update(dt, stage.camera, feet, hero.stamina, Math.max(dark, combat.dark, travelling ? 1 : 0), !stage.paused && !input.locked && !input.touch);
    input.setJumpLabel(hero.state === "air" || hero.state === "glide" ? TEXT.touchGlide : TEXT.touchJump);
  });

  // Biên dịch và gửi lên GPU mọi thứ sẽ hiện khi đánh, kể cả thứ đang ẩn, để cú đánh đầu tiên không khựng.
  const hidden: THREE.Object3D[] = [];
  stage.scene.traverse(object => { if (!object.visible) { hidden.push(object); object.visible = true; } });
  await stage.renderer.compileAsync(stage.scene, stage.camera);
  stage.renderer.render(stage.scene, stage.camera);
  for (const object of hidden) object.visible = false;
  stage.start();
  const { found } = slot, past = new Progress();
  if (found.status === "ready") restoreProgress(found.data, past);
  card.ready({
    journey: found.status === "ready" ? TEXT.savedAt(goalOf(past).text.replace(/\.$/, ""), new Date(found.data.savedAt).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })) : null,
    problem: found.status === "broken" || found.status === "newer" ? found.status : null,
  });

  if (lab) begin(false);
  // Cửa hậu cho kiểm thử tự động. Bản build không có.
  if (import.meta.env.DEV) Object.assign(window, { game: { buffalo, bench, stage, player: hero, camera, world, regions, travel, settings, input, mixer, combat, adventure, relics, progress, growth, save, slot, vfx, cast, camps, THREE } });
}

build().catch(error => {
  console.error(error);
  card.fail();
});
