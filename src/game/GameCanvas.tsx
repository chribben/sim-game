import { useRef } from 'react';
import { usePreset, useQuality, nextLevel, touchDevice } from './quality';
import { Canvas, useFrame } from '@react-three/fiber';
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three';

import { useGameStore } from '../state/gameStore';
import { GameScene } from './GameScene';

function AdaptiveQuality() {
  const sample = useRef({ elapsed: 0, frames: 0, fast: 0 });
  useFrame((_, delta) => {
    const { automatic, preference } = useQuality.getState();
    const s = sample.current;
    if (preference !== 'Auto' || document.hidden || delta > 1) {
      s.elapsed = s.frames = s.fast = 0;
      return;
    }
    s.elapsed += delta;
    s.frames++;
    if (s.elapsed < 4) return;
    const fps = s.frames / s.elapsed;
    s.elapsed = s.frames = 0;
    // Require sustained headroom before increasing the render workload.
    s.fast = fps > 52 ? s.fast + 1 : 0;
    if (fps < 27 || s.fast >= 3) {
      useQuality.setState({ automatic: nextLevel(automatic, fps) });
      s.fast = 0;
    }
  });
  return null;
}

export function GameCanvas() {
  const paused = useGameStore((s) => s.journal);
  const { dpr } = usePreset();
  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'}
      className="game-canvas"
      camera={{
        fov: 51,
        near: 0.1,
        far: 1_500,
        position: [0, 4.2, 7.2],
      }}
      dpr={touchDevice ? Math.min(window.devicePixelRatio, dpr) : [1, 1.5]}
      gl={{
        antialias: !touchDevice,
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
          touchDevice
            ? 'Interactive ocean. Drag to look around.'
            : 'Interactive ocean. Click to capture the mouse and swim.',
        );
      }}
    >
      {touchDevice && <AdaptiveQuality />}
      <GameScene />
    </Canvas>
  );
}
