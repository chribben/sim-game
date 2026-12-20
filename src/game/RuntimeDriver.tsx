import { useRef } from 'react';
import { secrets, saveJournal } from './environment/secrets';
import { caveLight } from './environment/grotto';
import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';

import { useGameStore } from '../state/gameStore';
import { updateWeather } from './environment/weather';
import { shelter } from './environment/coast';
import { updateSkyEvents, skyTime, skyWeather } from './environment/skyEvents';
import { updateLight } from './environment/light';
import { clampFrameDelta } from './math';
import type { GameRuntime } from './runtime';

interface RuntimeDriverProps {
  runtime: GameRuntime;
}

export function RuntimeDriver({ runtime }: RuntimeDriverProps) {
  const noticeUntil = useRef(0);
  // Read the swimmer after movement, never the camera or a reset's old position.
  useFrame(() => {
    const state = useGameStore.getState();
    if (state.newSecret && runtime.time >= noticeUntil.current)
      useGameStore.setState({ newSecret: null });
    if (
      state.discoveries.length === secrets.length ||
      state.camera === 'Free' ||
      state.camera === 'Wildlife' ||
      state.photo
    )
      return;
    for (const entry of secrets) {
      if (state.discoveries.includes(entry.id) || !entry.found(runtime))
        continue;
      const discoveries = [...state.discoveries, entry.id];
      noticeUntil.current = runtime.time + 4;
      useGameStore.setState({ discoveries, newSecret: entry.id });
      saveJournal(discoveries);
      break;
    }
  });
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  useFrame((_, rawDelta) => {
    const delta = clampFrameDelta(rawDelta);
    runtime.time += delta;
    runtime.swells.update(runtime.time);
    const { skyMode, forecast, timeOfDay } = useGameStore.getState();
    updateLight(
      runtime.light,
      skyTime(skyMode, timeOfDay),
      delta,
      skyMode !== 'Natural',
    );
    updateWeather(
      runtime.weather,
      skyWeather(skyMode, forecast),
      delta,
      runtime.time,
      motion.matches,
    );
    updateSkyEvents(
      runtime.skyEvents,
      skyMode,
      runtime.light.night,
      runtime.weather.cover,
      delta,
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
