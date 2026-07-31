import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';

import { useGameStore } from '../state/gameStore';
import { clampFrameDelta } from './math';
import type { GameRuntime } from './runtime';

interface RuntimeDriverProps {
  runtime: GameRuntime;
}

export function RuntimeDriver({ runtime }: RuntimeDriverProps) {
  useFrame((state, rawDelta) => {
    const delta = clampFrameDelta(rawDelta);
    runtime.time = state.clock.elapsedTime;
    runtime.waveScale = MathUtils.damp(
      runtime.waveScale,
      useGameStore.getState().waveHeight,
      3.1,
      delta,
    );
  }, -100);

  return null;
}
