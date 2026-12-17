import { MathUtils, Vector4 } from 'three';
import type { GameRuntime } from '../runtime';

export const wakeSamples = 9;
const interval = 0.15;
const lifetime = (wakeSamples - 1) * interval;

// Leave disturbances where the swimmer passed. Turning or stopping should
// never rotate a whole strip of foam or drag it along with the player.
export class SwimmerWake {
  // x, z, normalized age and strength at the time of the stroke.
  readonly samples = Array.from(
    { length: wakeSamples },
    () => new Vector4(0, 0, 1, 0),
  );
  private start = -1;
  private next = 0;
  private index = 0;
  private lastTime = 0;

  update(r: GameRuntime) {
    if (this.start !== r.encounterStart) {
      this.start = r.encounterStart;
      this.next = r.time;
      for (const sample of this.samples) sample.w = 0;
    }
    const elapsed = (r.time - this.lastTime) / lifetime;
    this.lastTime = r.time;
    let active = false;
    for (const sample of this.samples) {
      if (!sample.w) continue;
      sample.z += elapsed;
      if (sample.z >= 1) sample.w = 0;
      else active = true;
    }
    if (
      r.time < this.next ||
      r.current.cue === 'air' ||
      r.landing.flight ||
      r.landing.upright >= 0.5 ||
      r.depth >= 0.32 ||
      r.surf.active
    )
      return active;

    const speed = MathUtils.smoothstep(r.playerSpeed, 0.18, 4.35);
    if (!speed) return active;
    const strength =
      speed *
      (1 - MathUtils.smoothstep(r.depth, 0.04, 0.32)) *
      (1 - r.surf.blend);
    const { x, z } = r.playerPosition;
    this.samples[this.index].set(x, z, 0, strength);
    this.index = (this.index + 1) % wakeSamples;
    this.next = (r.time - this.next < interval ? this.next : r.time) + interval;
    return true;
  }
}
