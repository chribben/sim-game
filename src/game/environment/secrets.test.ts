import { test, expect, vi } from 'vitest';
import { createGameRuntime } from '../runtime';
import { dial, secrets, readJournal, saveJournal } from './secrets';
import { depthLimit, bottom } from './terrain';
import { shore } from './coast';
test('the dial is below open water and accessible from the starting lane', () => {
  for (let z = -6; z >= dial.z; z--)
    expect(depthLimit(0, z)).toBeGreaterThan(-dial.y);
  expect(depthLimit(dial.x, dial.z)).toBeGreaterThan(-dial.y);
  expect(bottom(dial.x, dial.z)).toBeLessThan(-31);
});
test('each clue has a distinct discovery and none fire on reset', () => {
  const r = createGameRuntime();
  const found = () => secrets.filter((s) => s.found(r)).map((s) => s.id);
  expect(found()).toEqual([]);
  r.playerPosition.set(dial.x, dial.y, dial.z);
  expect(found()).toEqual(['dial']);
  r.playerPosition.set(14, -11, -13);
  expect(found()).toEqual(['wreck']);
  r.playerPosition.set(36, -1, -71);
  expect(found()).toEqual(['grotto']);
  r.playerPosition.set(-7, shore(-7, -104), -104);
  expect(found()).toEqual(['spring']);
  r.playerPosition.set(0, -6, 0);
  r.depth = 6;
  r.manta.copy(r.playerPosition);
  expect(found()).toEqual([]);
  r.light.night = 1;
  expect(found()).toEqual(['ray']);
  r.depth = 0;
  r.giants.cue = 'calf';
  r.giants.age = 3.4;
  expect(found()).toEqual(['pair']);
});
test('unknown, repeated and corrupt records cannot fill the journal', () => {
  let data = 'invalid';
  vi.stubGlobal('localStorage', {
    getItem: () => data,
    setItem: (_: string, s: string) => {
      data = s;
    },
  });
  try {
    expect(readJournal()).toEqual([]);
    data = '["dial","dial","invented"]';
    expect(readJournal()).toEqual(['dial']);
    saveJournal(['wreck']);
    expect(readJournal()).toEqual(['wreck']);
  } finally {
    vi.unstubAllGlobals();
  }
});
