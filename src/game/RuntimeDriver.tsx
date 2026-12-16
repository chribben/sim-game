import { caveLight } from './environment/grotto';
import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';

import { useGameStore } from '../state/gameStore';
import { updateWeather } from './environment/weather';
import { shelter } from './environment/coast';
import { updateLight } from './environment/light';
import { clampFrameDelta } from './math';
import type { GameRuntime } from './runtime';

interface RuntimeDriverProps {
  runtime: GameRuntime;
}

export function RuntimeDriver({ runtime }: RuntimeDriverProps) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  useFrame((_, rawDelta) => {
    const delta = clampFrameDelta(rawDelta);
    runtime.time += delta;
    runtime.swells.update(runtime.time);
    updateLight(runtime.light, useGameStore.getState().timeOfDay, delta);
    updateWeather(
      runtime.weather,
      useGameStore.getState().forecast,
      delta,
      runtime.time,
      motion.matches,
    );
    const { x, z } = runtime.playerPosition;
    runtime.cave = caveLight(x, z);
    if (
      runtime.cave > 0.45 &&
      runtime.playerSpeed > 3 &&
      runtime.time - runtime.pulse.w > 3.1
    )
      runtime.pulse.set(x, runtime.playerPosition.y, z, runtime.time);
    const localScale = (1 - 0.73 * shelter(x, z)) * (1 - 0.93 * runtime.cave);
    runtime.waveScale = MathUtils.damp(
      runtime.waveScale,
      Math.min(
        4,
        useGameStore.getState().waveHeight + 0.9 * runtime.weather.gust,
      ) * localScale,
      3.1,
      delta,
    );
  }, -100);

  return null;
}
