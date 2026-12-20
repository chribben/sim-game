import { useEffect, useRef } from 'react';

import { skies, skyTime, skyWeather } from '../environment/skyEvents';
import { forecasts } from '../environment/weather';
import { times } from '../environment/light';
import { cameras, useGameStore } from '../../state/gameStore';

import { isGameKey, type GameKey } from './movement';

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

function ignoreKey(event: KeyboardEvent) {
  if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented)
    return true;
  if (
    event.target instanceof HTMLButtonElement &&
    (event.code === 'Enter' || event.code === 'Space')
  )
    return true;
  return (
    isEditableTarget(event.target) &&
    !(event.target instanceof HTMLInputElement && event.target.type === 'range')
  );
}

// The menu is available before the first WebGL frame. Make its keyboard
// shortcuts available at the same time, even while the models are loading.
export function useShortcuts() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (ignoreKey(event) || event.repeat) return;

      const s = useGameStore.getState();
      if (event.code === 'KeyQ' && !s.photo && !s.hidden)
        return s.toggleJournal();
      if (s.journal) return;
      if (event.code === 'KeyK') return s.play('whistle');
      if (event.code === 'KeyL') return s.play('tag');
      if (event.code === 'KeyO') return s.play('race');
      if (event.code === 'KeyX') return s.requestReset('monster');
      if (event.code === 'KeyU') return s.requestReset('giants');
      if (event.code === 'KeyJ') {
        s.requestReset('current');
        return;
      }
      if (event.code === 'KeyG') {
        s.requestReset('reef');
        return;
      }
      if (event.code === 'KeyF') {
        s.requestReset('surf');
        return;
      }
      if (event.code === 'KeyB') {
        s.requestReset('beach');
        return;
      }
      if (event.code === 'KeyP') {
        s.togglePhoto();
        return;
      }
      if (event.code === 'KeyV') {
        s.setCamera(cameras[(cameras.indexOf(s.camera) + 1) % cameras.length]);
        return;
      }
      if (/^Digit[1-4]$/.test(event.code)) {
        s.setCamera(cameras[Number(event.code.at(-1)) - 1]);
        return;
      }
      if (event.code === 'KeyN') {
        s.nextSubject();
        return;
      }
      if (event.code === 'Enter' && s.photo) {
        s.savePhoto();
        return;
      }
      if (event.code === 'KeyI') {
        useGameStore.getState().requestReset('island');
        return;
      }
      if (event.code === 'KeyZ') {
        useGameStore.setState({
          skyMode: skies[(skies.indexOf(s.skyMode) + 1) % skies.length],
        });
        return;
      }
      if (event.code === 'KeyY') {
        useGameStore.setState((state) => ({
          skyMode: 'Natural',
          forecast:
            forecasts[
              (forecasts.indexOf(skyWeather(state.skyMode, state.forecast)) +
                1) %
                forecasts.length
            ],
        }));
        return;
      }
      if (event.code === 'KeyT') {
        useGameStore.setState((state) => ({
          skyMode: 'Natural',
          timeOfDay:
            times[
              (times.indexOf(skyTime(state.skyMode, state.timeOfDay)) + 1) %
                times.length
            ],
        }));
        return;
      }

      if (event.code === 'KeyH') {
        useGameStore.setState((state) => ({ hidden: !state.hidden }));
        return;
      }

      if (event.code === 'KeyR') {
        useGameStore.getState().requestReset();
        return;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

export function useKeyboard() {
  const pressed = useRef(new Set<GameKey>());

  useEffect(() => {
    const clearPressed = () => pressed.current.clear();

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        useGameStore.getState().journal ||
        !isGameKey(event.code) ||
        ignoreKey(event)
      )
        return;
      const arrow = event.code.startsWith('Arrow');
      if (arrow && isEditableTarget(event.target)) return;
      pressed.current.add(event.code);
      if (arrow || useGameStore.getState().pointerLocked)
        event.preventDefault();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (isGameKey(event.code)) pressed.current.delete(event.code);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearPressed();
      }
    };

    const unsubscribe = useGameStore.subscribe((s, prev) => {
      if (s.journal && !prev.journal) clearPressed();
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearPressed);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unsubscribe();
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearPressed);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      clearPressed();
    };
  }, []);

  return pressed;
}
