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
    let drag: { id: number; x: number; y: number } | undefined;
    const stop = () => {
      drag = undefined;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.button !== 0 ||
        event.target !== canvas ||
        document.pointerLockElement === canvas
      ) {
        return;
      }

      if (event.pointerType === 'touch') {
        if (!drag) {
          canvas.setPointerCapture(event.pointerId);
          drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
        }
        return;
      }
      if (!canvas.requestPointerLock) return;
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

      rotate(event.movementX * 0.00175, event.movementY * 0.00145);
    };

    const onDrag = (event: PointerEvent) => {
      if (drag?.id !== event.pointerId) return;
      const scale = Math.PI / Math.max(400, canvas.clientWidth * 0.8);
      rotate(
        (event.clientX - drag.x) * scale,
        (event.clientY - drag.y) * scale,
      );
      drag.x = event.clientX;
      drag.y = event.clientY;
    };
    const endDrag = (event: PointerEvent) => {
      if (drag?.id === event.pointerId) stop();
    };

    function rotate(dx: number, dy: number) {
      if (dx || dy) runtime.guide.frameWreck = false;
      runtime.cameraYaw += dx;
      runtime.cameraYaw =
        MathUtils.euclideanModulo(runtime.cameraYaw + Math.PI, TWO_PI) -
        Math.PI;
      const alternate = useGameStore.getState().camera !== 'Follow';
      runtime.cameraPitch = MathUtils.clamp(
        runtime.cameraPitch + dy,
        alternate ? -1.42 : runtime.depth > 1 ? -0.85 : -0.08,
        alternate ? 1.42 : runtime.landing.upright > 0.2 ? 0.91 : 0.58,
      );
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onDrag);
    canvas.addEventListener('lostpointercapture', endDrag);
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', stop);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    document.addEventListener('mousemove', onMouseMove);

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onDrag);
      canvas.removeEventListener('lostpointercapture', endDrag);
      window.removeEventListener('blur', stop);
      document.removeEventListener('visibilitychange', stop);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      document.removeEventListener('mousemove', onMouseMove);
    };
  }, [canvas, runtime]);

  return null;
}
