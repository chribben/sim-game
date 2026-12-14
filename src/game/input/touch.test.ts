import { expect, it } from 'vitest';
import { steer, touch } from './touch';
import { nextLevel } from '../quality';

it('ignores small offsets and caps diagonal joystick speed', () => {
  steer(2, 1, 40);
  expect(Math.hypot(touch.x, touch.forward)).toBe(0);
  steer(0, -23, 40);
  expect(touch.forward).toBeCloseTo(0.5);
  steer(-60, -60, 40);
  expect(touch.x).toBeCloseTo(-Math.SQRT1_2);
  expect(touch.forward).toBeCloseTo(Math.SQRT1_2);
  steer(0, 0, 40);
  expect(Math.hypot(touch.x, touch.forward)).toBe(0);
});

it('keeps graphics stable near 30 fps and changes one level at a time', () => {
  expect(nextLevel('High', 20)).toBe('Medium');
  expect(nextLevel('Medium', 30)).toBe('Medium');
  expect(nextLevel('Low', 58)).toBe('Medium');
  expect(nextLevel('Low', 14)).toBe('Low');
  expect(nextLevel('High', 90)).toBe('High');
});
