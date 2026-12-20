import { describe, it, expect } from 'vitest';
import { createLight, updateLight } from './light';
import {
  createSkyEvents,
  updateSkyEvents,
  skyTime,
  skyWeather,
  type SkyMode,
} from './skyEvents';

function run(
  s: ReturnType<typeof createSkyEvents>,
  seconds: number,
  mode: SkyMode = 'Natural',
  night = 1,
  cover = 0,
  reduced = false,
) {
  for (let i = 0; i < seconds * 20; i++)
    updateSkyEvents(s, mode, night, cover, 0.05, reduced);
}
describe('rare skies', () => {
  it('saves the next shower for darkness and resumes after a storm', () => {
    const s = createSkyEvents();
    run(s, 100, 'Natural', 0);
    expect(s.clearNight).toBe(0);
    run(s, 12);
    expect(s.light.y).toBeGreaterThan(0.95);
    const elapsed = s.clearNight;
    run(s, 20, 'Natural', 1, 1);
    expect(s.clearNight).toBe(elapsed);
    expect(s.light.y).toBeLessThan(0.001);
    run(s, 2);
    expect(s.light.y).toBeGreaterThan(0.95);
    run(s, 36);
    expect(s.light.x).toBeGreaterThan(0.95);
    expect(s.light.y).toBeLessThan(0.001);
    run(s, 35);
    expect(s.light.x).toBeLessThan(0.001);
  });
  it('can show a halo during the day without a night effect', () => {
    const s = createSkyEvents();
    run(s, 35, 'Natural', 0);
    expect(s.light.z).toBeGreaterThan(0.95);
    expect(s.light.x + s.light.y).toBe(0);
  });
  it('does not consume the natural schedule or change cycle phase during previews', () => {
    const s = createSkyEvents(),
      light = createLight();
    updateLight(light, 'Cycle', 1);
    const cycle = light.cycle;
    updateLight(light, skyTime('Aurora', 'Cycle'), 1, true);
    expect(light.cycle).toBe(cycle);
    run(s, 65, 'Aurora');
    expect(s.fair + s.clearNight).toBe(0);
    expect(skyTime('Halo', 'Night')).toBe('Night');
    expect(skyTime('Natural', 'Cycle')).toBe('Cycle');
    expect(skyWeather('Meteors', 'Storm')).toBe('Clear');
    expect(skyWeather('Natural', 'Storm')).toBe('Storm');
  });
  it('holds streaks and curtains still under reduced motion', () => {
    const s = createSkyEvents();
    run(s, 5, 'Meteors', 1, 0, true);
    const frozen = s.streaks.map((v) => v.clone());
    run(s, 5, 'Meteors', 1, 0, true);
    expect(s.streaks).toEqual(frozen);
    expect(s.light.w).toBe(0);
  });
});
