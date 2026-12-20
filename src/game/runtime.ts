import { createSkyEvents } from './environment/skyEvents';
import { createGiants } from './environment/giants';
import { createPip } from './environment/pip';
import { createCurrent } from './ocean/current';
import { createGuide } from './environment/guide';
import { createSurf } from './player/bodysurf';
import { Vector3, Vector4 } from 'three';

import type { LandObstacles } from './environment/obstacles';
import { createLanding } from './player/landing';
import { createWeather } from './environment/weather';
import { createLight } from './environment/light';
import { ImpactWaves } from './ocean/impactWaves';
import { DEFAULT_WAVE_HEIGHT } from './ocean/waves';

export interface GameRuntime {
  skyEvents: ReturnType<typeof createSkyEvents>;
  giants: ReturnType<typeof createGiants>;
  pip: ReturnType<typeof createPip>;
  current: ReturnType<typeof createCurrent>;
  guide: ReturnType<typeof createGuide>;
  obstacles?: LandObstacles;
  surf: ReturnType<typeof createSurf>;
  landing: ReturnType<typeof createLanding>;
  turtles: Vector3[];
  manta: Vector3;
  weather: ReturnType<typeof createWeather>;
  light: ReturnType<typeof createLight>;
  cave: number;
  pulse: Vector4;
  depth: number;
  underwater: boolean;
  time: number;
  encounterStart: number;
  whaleProfile: Vector4[];
  dolphins: Vector4[];
  impacts: Vector4[];
  impactMotion: Vector4[];
  impactIndex: number;
  swells: ImpactWaves;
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
    skyEvents: createSkyEvents(),
    giants: createGiants(),
    pip: createPip(),
    current: createCurrent(),
    guide: createGuide(),
    surf: createSurf(),
    landing: createLanding(),
    turtles: [new Vector3(0, -100, 0), new Vector3(0, -100, 0)],
    manta: new Vector3(0, -100, 0),
    weather: createWeather(),
    light: createLight(),
    cave: 0,
    pulse: new Vector4(0, 0, 0, -10),
    depth: 0,
    underwater: false,
    time: 0,
    encounterStart: 0,
    whaleProfile: Array.from({ length: 8 }, () => new Vector4(0, -100, 0, 0)),
    dolphins: Array.from({ length: 9 }, () => new Vector4(0, -100, 0, 0)),
    impacts: Array.from({ length: 32 }, () => new Vector4(0, 0, -10, 0)),
    impactMotion: Array.from({ length: 32 }, () => new Vector4()),
    impactIndex: 0,
    swells: new ImpactWaves(),
    waveScale: DEFAULT_WAVE_HEIGHT,
    playerPosition: new Vector3(0, 0, 0),
    playerVelocity: new Vector3(),
    playerSpeed: 0,
    playerYaw: 0,
    cameraYaw: 0,
    cameraPitch: 0.18,
  };
}
