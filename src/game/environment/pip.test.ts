import { describe, it, expect } from 'vitest';
import { Vector3 } from 'three';
import { createGameRuntime } from '../runtime';
import { updatePip, createPip, type PipAction } from './pip';
import {
  mouthZ,
  advanceCurrent,
  channelX,
  channelDepth,
  rings,
} from '../ocean/current';

function setup(fps = 30) {
  const r = createGameRuntime();
  const pos = new Vector3(-6, -1, -5);
  const dt = 1 / fps;
  function tick(action: PipAction | null = null, watching = false) {
    r.time += dt;
    return updatePip(r, dt, pos, 0, 0, action, watching);
  }
  function wait(sec: number, speed = 0) {
    for (let i = 0; i < Math.round(sec * fps); i++) {
      r.playerSpeed = speed;
      r.playerPosition.z -= speed * dt;
      tick();
    }
  }
  return { r, dt, pos, tick, wait };
}

describe('Pip', () => {
  it('answers a whistle and remembers a peaceful meeting after travel', () => {
    const { r, tick, wait } = setup();
    tick('whistle');
    wait(2, 4.35);
    expect(r.pip.trust).toBe(0);
    expect(r.guide.call).toBeGreaterThan(r.pip.whistle);
    wait(6);
    expect(r.pip.mode).toBe('friend');
    expect(r.pip.memory.friend).toBe(true);
    expect(tick('whistle')).toBe(false);
    expect(r.guide.phase).toBe('leave');
    r.pip = createPip(r.pip.memory);
    tick('whistle');
    wait(1);
    expect(r.pip.mode).toBe('friend');
    expect(tick(null, true)).toBe(false);
  });
  it('keeps the normal wreck guide, beaches and surf separate', () => {
    const { r, tick } = setup();
    expect(tick('tag')).toBe(false);
    r.playerPosition.z = -90;
    expect(tick('whistle')).toBe(false);
    r.playerPosition.z = 0;
    r.surf.active = true;
    expect(tick('whistle')).toBe(false);
    r.surf.active = false;
    r.guide.phase = 'lead';
    expect(tick()).toBe(false);
    expect(r.guide.phase).toBe('lead');
  });
  it.each([20, 60, 120])(
    'reverses roles on a real tag, then rewards escaping at %i fps',
    (fps) => {
      const { r, tick, wait } = setup(fps);
      tick('whistle');
      wait(5);
      tick('tag');
      wait(3, 4.35);
      expect(r.pip.mode).toBe('escape');
      wait(6, 4.35);
      expect(r.pip.mode).toBe('result');
      expect(r.pip.memory.tags).toBe(1);
      wait(1);
      expect(r.pip.memory.tags).toBe(1);
    },
  );
  it('can catch a swimmer who stops or win if the player misses', () => {
    const { r, tick, wait } = setup();
    tick('whistle');
    wait(5);
    tick('tag');
    wait(12.1);
    expect(r.pip.cue).toContain('Pip wins');
    tick('tag');
    wait(3, 4.35);
    wait(2);
    expect(r.pip.mode).toBe('result');
    expect(r.pip.memory.tags).toBe(0);
  });
  it.each([20, 60, 120])(
    'races on an independent clock with a winnable finish at %i fps',
    (fps) => {
      for (const steer of [false, true]) {
        const { r, tick, dt } = setup(fps);
        r.pip = createPip({ friend: true, tags: 1, races: 0 }, true);
        r.playerPosition.set(channelX(0), -channelDepth(0), mouthZ);
        r.depth = channelDepth(0);
        advanceCurrent(r, 0, 0, false, false, dt);
        tick();
        expect(r.pip.raceTime).toBe(0);
        let peak = -100;
        let together = 0;
        for (let i = 0; i < fps * 14; i++) {
          const s = mouthZ - r.playerPosition.z;
          const goal = rings.find((ring) => ring.s > s)?.side ?? 0;
          const lane = r.playerPosition.x - channelX(s);
          advanceCurrent(
            r,
            1,
            steer ? Math.sign(goal - lane) : 0,
            false,
            true,
            dt,
          );
          tick();
          peak = Math.max(peak, r.guide.position.y);
          if (
            r.playerPosition.y > 4 &&
            r.guide.position.y > 4 &&
            r.guide.position.distanceTo(r.playerPosition) < 6
          )
            together += dt;
        }
        expect(r.pip.won).toBe(steer);
        expect(r.pip.memory.races).toBe(Number(steer));
        expect(r.pip.memory.tags).toBe(1);
        expect(peak).toBeGreaterThan(4);
        expect(together).toBeGreaterThan(0.8);
      }
    },
  );
});
