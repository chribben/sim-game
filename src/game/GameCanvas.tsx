import { Canvas } from '@react-three/fiber';
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three';

import { GameScene } from './GameScene';

export function GameCanvas() {
  return (
    <Canvas
      className="game-canvas"
      camera={{
        fov: 51,
        near: 0.1,
        far: 1_500,
        position: [0, 4.2, 7.2],
      }}
      dpr={[1, 1.5]}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        stencil: false,
      }}
      onCreated={({ gl }) => {
        gl.outputColorSpace = SRGBColorSpace;
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
        gl.domElement.setAttribute(
          'aria-label',
          'Interactive ocean. Click to capture the mouse and swim.',
        );
      }}
    >
      <GameScene />
    </Canvas>
  );
}
