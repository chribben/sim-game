import { GlowCave } from './environment/GlowCave';
import { lazy, Suspense, useMemo } from 'react';

import { Spring } from './effects/Spring';
import { Viewfinder } from './effects/Viewfinder';
import { Drips } from './effects/Drips';
import { Footprints } from './effects/Footprints';
import { Skylight } from './environment/Skylight';
import { Islands } from './environment/Islands';
import { Buoys } from './environment/Buoys';
import { Encounters } from './environment/Encounters';
import { Wildlife } from './environment/Wildlife';
import { Plankton } from './environment/Plankton';
import { SkyDome } from './environment/SkyDome';
import { SwimmerWake } from './effects/SwimmerWake';
import { OceanAudio } from './effects/Soundscape';
import { Rain } from './effects/Rain';
import { LensWater } from './effects/LensWater';
import { PointerLockInput } from './input/PointerLockInput';
import { Ocean } from './ocean/Ocean';
import { Swimmer } from './player/Swimmer';
import { createGameRuntime } from './runtime';
import { RuntimeDriver } from './RuntimeDriver';

const Below = lazy(() =>
  import('./environment/Below').then(({ Below }) => ({ default: Below })),
);

export function GameScene() {
  const runtime = useMemo(() => createGameRuntime(), []);

  return (
    <>
      <color attach="background" args={['#8fc5d2']} />
      <fog attach="fog" args={['#a9ced4', 135, 630]} />

      <SkyDome runtime={runtime} />
      <ambientLight color="#85b7c4" intensity={0.32} />

      <RuntimeDriver runtime={runtime} />
      <Viewfinder />
      <PointerLockInput runtime={runtime} />
      <OceanAudio runtime={runtime} />
      <Rain runtime={runtime} />
      <LensWater runtime={runtime} />
      <Encounters runtime={runtime} />
      <Wildlife runtime={runtime} />
      <Suspense fallback={null}>
        <Below runtime={runtime} />
      </Suspense>
      <Plankton runtime={runtime} />
      <Footprints runtime={runtime} />
      <Drips runtime={runtime} />
      <Spring runtime={runtime} />
      <Skylight runtime={runtime} />
      <Islands runtime={runtime} />
      <GlowCave runtime={runtime} />
      <Ocean runtime={runtime} />
      <SwimmerWake runtime={runtime} />
      <Buoys runtime={runtime} />
      <Swimmer runtime={runtime} />
    </>
  );
}
