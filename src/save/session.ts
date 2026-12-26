import * as THREE from "three";
import type { Progress } from "../adventure/Progress";
import { QUEST_FLAGS } from "../data/quest";
import type { Combat } from "../combat/Combat";
import { Growth } from "../growth/Growth";
import { angleDelta } from "../core/random";
import { COMBAT } from "../data/combat";
import type { CollisionWorld } from "../world/Collision";
import { SAVE_VERSION, type SaveData } from "./save";

const DOWN = new THREE.Vector3(0, -1, 0);

/** Chụp hành trình hiện tại thành bản lưu. */
export function captureGame(combat: Combat, progress: Progress, growth = new Growth(progress), savedAt = Date.now()): SaveData {
  const { player, party } = combat, { point, facing } = player.restingPlace, round = (value: number) => Math.round(value * 1000) / 1000;
  return {
    version: SAVE_VERSION, savedAt, station: combat.station.id ?? "", active: party.active.spec.id,
    place: { x: round(point.x), y: round(point.y), z: round(point.z), facing: round(angleDelta(0, facing)) }, // Góc lúc chơi cộng dồn qua từng vòng xoay, chỉ ghi phần trong một vòng.
    members: Object.fromEntries(party.roster.map(({ spec, hp, energy }) => [spec.id, { hp: round(hp), energy: round(energy) }])),
    team: party.team, flasks: combat.flasks,
    growth: { ...growth.earned, heroes: Object.fromEntries([...growth.heroes].map(([id, { weapon, nodes }]) => [id, { weapon, nodes: [...nodes] }])) },
    chests: [...progress.chests], puzzles: [...progress.puzzles], areas: [...progress.areas], stations: [...progress.stations], water: { ...progress.water }, raft: round(progress.raft), flocks: [...progress.flocks],
    quest: Object.fromEntries(QUEST_FLAGS.map(flag => [flag, progress.flags.has(flag)])) as SaveData["quest"],
  };
}

/** Việc đã làm. Tách riêng vì cầu, cổng và phần thưởng phải dựng lại từ đây trước khi đặt người chơi vào chỗ. */
export function restoreProgress(save: SaveData, progress: Progress) {
  for (const id of save.chests) progress.chests.add(id);
  for (const id of save.puzzles) progress.puzzles.add(id);
  Object.assign(progress.water, save.water);
  progress.raft = save.raft;
  for (const id of save.flocks) progress.flocks.add(id);
  for (const id of save.areas) progress.areas.add(id);
  for (const id of save.stations) progress.stations.add(id);
  for (const flag of QUEST_FLAGS) if (save.quest[flag]) progress.flags.add(flag);
}

/** Cấp, vũ khí, cây kỹ năng. Cũng phải xong trước khi đặt máu, vì máu tối đa tính từ đây. */
export function restoreGrowth({ growth: { xp, copper, heroes } }: SaveData, growth: Growth) {
  Object.assign(growth.earned, { xp, copper });
  for (const [id, { weapon, nodes }] of Object.entries(heroes)) growth.heroes.set(id, { weapon, nodes: new Set(nodes) });
}

/** Đội hình, máu, người ra sân và chỗ đứng. Chỗ đã lưu không còn đất (bản đồ đổi, cầu đã tan) thì về trạm. */
export function restoreParty(save: SaveData, combat: Combat, world: CollisionWorld) {
  const { party, player } = combat;
  combat.flasks = Math.min(COMBAT.flask.most, save.flasks);
  combat.station = combat.stations.find(({ id }) => id === save.station) ?? combat.stations[0];
  for (const member of party.roster) {
    const saved = save.members[member.spec.id];
    if (!saved) continue;
    member.hp = Math.min(member.maxHp, saved.hp);
    member.energy = Math.min(COMBAT.energyMax, saved.energy);
  }
  // Đội đã lưu mà gục cả ba thì cho tỉnh lại rồi mới xếp vào.
  if (!party.choose(save.team) && save.team.length === party.members.length) { party.restore(); party.choose(save.team); }
  if (party.wiped) party.restore();
  const wanted = party.members.findIndex(({ spec }) => spec.id === save.active);
  party.index = wanted >= 0 && party.members[wanted].hp > 0 ? wanted : party.members.findIndex(({ hp }) => hp > 0);
  combat.fighter.reset(party.active.spec);

  const { place } = save, { station } = combat, above = place ? world.solidRay(new THREE.Vector3(place.x, place.y + 0.6, place.z), DOWN, 3) : -1;
  // Tính từ mặt đất chứ không từ độ cao đã lưu: lưu ngay sau khi nạp mà cộng thêm mãi thì mỗi lần mở game lại cao lên một chút.
  if (place && above >= 0) player.teleport(new THREE.Vector3(place.x, place.y + 0.6 - above + 0.03, place.z), place.facing);
  else player.teleport(station.point, station.facing);
  player.stamina.refill();
}
