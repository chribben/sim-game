import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { MathUtils } from 'three';

import { useGameStore } from '../../state/gameStore';
import type { GameRuntime } from '../runtime';

interface PointerLockInputProps {
  runtime: GameRuntime;
}

const TWO_PI = Math.PI * 2;

export function PointerLockInput({ runtime }: PointerLockInputProps) {
  const canvas = useThree((state) => state.gl.domElement);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.button !== 0 ||
        event.target !== canvas ||
        document.pointerLockElement === canvas
      ) {
        return;
      }

      void Promise.resolve(canvas.requestPointerLock()).catch(() => {
        useGameStore.getState().setPointerLocked(false);
      });
    };

    const onPointerLockChange = () => {
      useGameStore
        .getState()
        .setPointerLocked(document.pointerLockElement === canvas);
    };

    const onPointerLockError = () => {
      useGameStore.getState().setPointerLocked(false);
    };

    const onMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== canvas) {
        return;
      }

      runtime.cameraYaw += event.movementX * 0.00175;
      runtime.cameraYaw =
        MathUtils.euclideanModulo(runtime.cameraYaw + Math.PI, TWO_PI) -
        Math.PI;
      const alternate = useGameStore.getState().camera !== 'Follow';
      runtime.cameraPitch = MathUtils.clamp(
        runtime.cameraPitch + event.movementY * 0.00145,
        alternate ? -1.42 : runtime.depth > 1 ? -0.85 : -0.08,
        alternate ? 1.42 : runtime.landing.upright > 0.2 ? 0.91 : 0.58,
      );
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    document.addEventListener('mousemove', onMouseMove);

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      document.removeEventListener('mousemove', onMouseMove);
    };
  }, [canvas, runtime]);

  return null;
}
