import { useMemo } from 'react';

import { Buoys } from './environment/Buoys';
import { CloudLayer } from './environment/CloudLayer';
import { SkyDome, SUN_POSITION } from './environment/SkyDome';
import { SwimmerWake } from './effects/SwimmerWake';
import { PointerLockInput } from './input/PointerLockInput';
import { Ocean } from './ocean/Ocean';
import { Swimmer } from './player/Swimmer';
import { createGameRuntime } from './runtime';
import { RuntimeDriver } from './RuntimeDriver';

export function GameScene() {
  const runtime = useMemo(() => createGameRuntime(), []);

  return (
    <>
      <color attach="background" args={['#8fc5d2']} />
      <fog attach="fog" args={['#a9ced4', 135, 630]} />

      <SkyDome />
      <CloudLayer runtime={runtime} />

      <hemisphereLight args={['#cbeaff', '#153a42', 1.7]} />
      <directionalLight
        position={SUN_POSITION}
        color="#ffd6a0"
        intensity={3.1}
      />
      <ambientLight color="#85b7c4" intensity={0.32} />

      <RuntimeDriver runtime={runtime} />
      <PointerLockInput runtime={runtime} />
      <Ocean runtime={runtime} />
      <SwimmerWake runtime={runtime} />
      <Buoys runtime={runtime} />
      <Swimmer runtime={runtime} />
    </>
  );
}
