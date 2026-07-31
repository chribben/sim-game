import { Vector3 } from 'three';

import { DEFAULT_WAVE_HEIGHT } from './ocean/waves';

export interface GameRuntime {
  time: number;
  waveScale: number;
  playerPosition: Vector3;
  playerVelocity: Vector3;
  playerSpeed: number;
  playerYaw: number;
  cameraYaw: number;
  cameraPitch: number;
}

export function createGameRuntime(): GameRuntime {
  return {
    time: 0,
    waveScale: DEFAULT_WAVE_HEIGHT,
    playerPosition: new Vector3(0, 0, 0),
    playerVelocity: new Vector3(),
    playerSpeed: 0,
    playerYaw: 0,
    cameraYaw: 0,
    cameraPitch: 0.18,
  };
}
