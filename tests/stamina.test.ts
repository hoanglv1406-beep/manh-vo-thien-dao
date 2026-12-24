import { expect, test } from "vitest";
import { PLAYER } from "../src/data/player";
import { Stamina } from "../src/player/Stamina";

test("hồi sau khoảng nghỉ, không hồi khi chưa nghỉ", () => {
  const stamina = new Stamina();
  stamina.drain(50);
  stamina.update(PLAYER.stamina.regenDelay * 0.9, true);
  expect(stamina.value).toBe(50);
  for (let i = 0; i < 60; i += 1) stamina.update(1 / 60, true);
  expect(stamina.value).toBeGreaterThan(70);
  stamina.update(1, false);
  const held = stamina.value;
  stamina.update(0.1, true);
  expect(stamina.value).toBe(held);
});

test("cạn thì kiệt sức cho tới mức recoverAt, không âm, không vượt trần", () => {
  const stamina = new Stamina();
  stamina.drain(9999);
  expect(stamina.value).toBe(0);
  expect(stamina.exhausted).toBe(true);
  expect(stamina.spend(1)).toBe(false);
  while (stamina.value < PLAYER.stamina.recoverAt - 1) stamina.update(1 / 60, true);
  expect(stamina.exhausted).toBe(true);
  for (let i = 0; i < 600; i += 1) stamina.update(1 / 60, true);
  expect(stamina.exhausted).toBe(false);
  expect(stamina.value).toBe(PLAYER.stamina.max);
});

test("không đủ thì không trừ", () => {
  const stamina = new Stamina();
  stamina.drain(90);
  expect(stamina.spend(15)).toBe(false);
  expect(stamina.value).toBe(10);
});
