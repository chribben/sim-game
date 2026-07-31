import { useEffect, useRef } from 'react';

import { useGameStore } from '../../state/gameStore';

export type GameKey =
  | 'KeyW'
  | 'KeyA'
  | 'KeyS'
  | 'KeyD'
  | 'ShiftLeft'
  | 'ShiftRight';

const movementCodes = new Set<GameKey>([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ShiftLeft',
  'ShiftRight',
]);

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

export function useKeyboard() {
  const pressed = useRef(new Set<GameKey>());

  useEffect(() => {
    const clearPressed = () => pressed.current.clear();

    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) {
        return;
      }

      if (event.code === 'KeyR' && !event.repeat) {
        useGameStore.getState().requestReset();
        return;
      }

      if (movementCodes.has(event.code as GameKey)) {
        pressed.current.add(event.code as GameKey);
        if (useGameStore.getState().pointerLocked) {
          event.preventDefault();
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (movementCodes.has(event.code as GameKey)) {
        pressed.current.delete(event.code as GameKey);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearPressed();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearPressed);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearPressed);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearPressed();
    };
  }, []);

  return pressed;
}
