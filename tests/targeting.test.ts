import { expect, test } from "vitest";
import { arena, camp } from "./combatHelpers";

const setup = () => arena([camp(["lantern", 0, 6], ["lantern", 5, 6], ["lantern", -5, 6])]);

test("Tab khóa con giữa màn hình, Tab lần nữa thì bỏ", () => {
  const { combat, input, play } = setup();
  input.tap("lock");
  play(1 / 60);
  expect(combat.targeting.target).toBe(combat.foes[0]);
  input.tap("lock");
  play(1 / 60);
  expect(combat.targeting.target).toBeNull();
});

test("vẩy sang phải chọn con bên phải màn hình, sang trái chọn con bên trái", () => {
  const { combat, input, play } = setup();
  input.tap("lock");
  play(1 / 60);
  combat.flick(1);
  play(1 / 60);
  // Nhìn về -z thì bên phải là +x.
  expect(combat.targeting.target).toBe(combat.foes[1]);
  combat.flick(-1);
  play(1 / 60);
  expect(combat.targeting.target).toBe(combat.foes[0]);
});

test("con đang khóa chết thì chuyển sang con gần nhất, chạy quá xa thì bỏ khóa", () => {
  const { combat, player, input, play } = setup();
  input.tap("lock");
  play(1 / 60);
  combat.foes[0].hit(1e6, 0, 1, 0);
  play(1 / 60);
  const next = combat.targeting.target!;
  expect(combat.foes.slice(1)).toContain(next);
  player.teleport(player.position.clone().setX(-28).setZ(-28));
  play(1 / 60);
  expect(combat.targeting.target).toBeNull();
});

test("đang khóa thì đánh về phía mục tiêu dù bấm đi hướng khác", () => {
  const { combat, player, input, play } = setup();
  input.tap("lock");
  play(1 / 60);
  input.x = 1;
  play(0.2);
  input.tap("attack");
  play(0.15);
  const { position } = combat.targeting.target!;
  expect(Math.cos(player.facing - Math.atan2(position.x - player.position.x, position.z - player.position.z))).toBeGreaterThan(0.9);
});
