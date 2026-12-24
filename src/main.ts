import "./ui/style.css";
import * as THREE from "three";
import { FollowCamera } from "./camera/FollowCamera";
import { createInput } from "./core/input";
import { loadInstances } from "./core/models";
import { createStage, STEP } from "./core/stage";
import { TEXT } from "./data/strings";
import { SHADOW_AHEAD } from "./data/look";
import { COLORS, FALL, VEGETATION } from "./data/world";
import { LamAnimator } from "./player/LamAnimator";
import { createLam } from "./player/LamModel";
import { PlayerController } from "./player/PlayerController";
import { createHud } from "./ui/Hud";
import { createStartCard } from "./ui/StartCard";
import { createSky } from "./world/Sky";
import { signTexts } from "./world/Signs";
import { updateViewInfo, windTime } from "./world/toon";
import { buildVillage, ground } from "./world/Village";

const layer = document.querySelector<HTMLElement>("#layer")!;
const card = createStartCard(layer, play);
const stage = createStage(document.querySelector<HTMLElement>("#game")!);
stage.setPaused(true);
const input = createInput(stage.canvas, layer, pause);
let started = false;

function play() {
  if (!started) view?.behind(player!.facing);
  started = true;
  card.hide();
  stage.setPaused(false);
  input.setActive(true);
}
function pause() {
  stage.setPaused(true);
  input.setActive(false);
  card.showPause();
}

let player: PlayerController | undefined;
let view: FollowCamera | undefined;

async function build() {
  // Nhường một nhịp để thẻ "Đang dựng làng" kịp hiện trước khi máy bận.
  await new Promise(resolve => setTimeout(resolve, 30));
  const village = buildVillage(), sky = createSky(), lam = createLam();
  stage.scene.add(village.group, sky.group, lam.group, signTexts(ground));
  const palm = { colors: { leafsGreen: COLORS.palmLeaf, woodBark: COLORS.bark }, tints: COLORS.palmTints, fader: village.fader, crown: { y: 0.8, r: 0.24 } };
  stage.scene.add(...await Promise.all([
    loadInstances("low-poly-curved-palm-tree.glb", village.trees.palms.filter((_, i) => i % 2 === 0), { height: VEGETATION.palms.height, ...palm }),
    loadInstances("low-poly-tall-palm-tree.glb", village.trees.palms.filter((_, i) => i % 2 === 1), { height: VEGETATION.palms.height * 1.1, ...palm }),
  ]));

  const hero = player = new PlayerController({
    world: village.world, spawn: village.spawn, facing: village.facing, killY: village.killY, updrafts: village.updrafts,
    onRespawn: () => camera.behind(hero.facing),
  });
  const camera = view = new FollowCamera(stage.camera, village.world);
  camera.behind(hero.facing);
  // Cho Lam đứng hẳn xuống đất trước khung hình đầu tiên.
  const idle = { x: 0, y: 0, jumpHeld: false, takeJumpPress: () => false };
  for (let i = 0; i < 30; i += 1) hero.step(STEP, idle, camera.angle);
  const animator = new LamAnimator(lam), hud = createHud(layer), feet = new THREE.Vector3(), chest = new THREE.Vector3(), ahead = new THREE.Vector3(), still = { x: 0, y: 0 };
  let time = 0;

  stage.onStep(dt => {
    input.update(dt);
    hero.step(dt, input, camera.angle);
  });
  stage.onFrame((dt, alpha) => {
    time += dt;
    windTime.value = time;
    hero.renderPosition(alpha, feet);
    const facing = hero.renderFacing(alpha);
    lam.group.position.copy(feet);
    animator.update(stage.paused && started ? 0 : dt, hero, facing);

    if (started) camera.update(dt, feet, stage.paused ? still : input.takeLook(), hero.state === "glide");
    else camera.update(dt, feet, { x: dt * 0.05, y: 0 }, false);
    lam.setOpacity(camera.bodyOpacity);

    updateViewInfo(stage.camera, chest.set(feet.x, feet.y + 0.95, feet.z), stage.canvas.height);
    village.update(time, dt, stage.camera.position, chest);
    sky.update(time, stage.camera.position);
    // Vùng bóng lệch về phía đang nhìn, vì sau lưng camera không cần bóng.
    stage.focus(ahead.set(feet.x - Math.sin(camera.angle) * SHADOW_AHEAD, feet.y, feet.z - Math.cos(camera.angle) * SHADOW_AHEAD));
    const dark = THREE.MathUtils.clamp((FALL.fadeY - feet.y) / (FALL.fadeY - FALL.killY), 0, 1);
    hud.update(dt, stage.camera, feet, hero.stamina, dark);
    input.setJumpLabel(hero.state === "air" || hero.state === "glide" ? TEXT.touchGlide : TEXT.touchJump);
  });

  await stage.renderer.compileAsync(stage.scene, stage.camera);
  stage.start();
  card.ready();

  // Cửa hậu cho kiểm thử tự động. Bản build không có.
  if (import.meta.env.DEV) Object.assign(window, { game: { stage, player: hero, camera, village, THREE } });
}

build().catch(error => {
  console.error(error);
  card.fail();
});
