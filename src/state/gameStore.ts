import { create } from 'zustand';

import {
  clampWaveHeight,
  DEFAULT_WAVE_HEIGHT,
} from '../game/ocean/waves';

interface GameState {
  waveHeight: number;
  pointerLocked: boolean;
  resetVersion: number;
  setWaveHeight: (height: number) => void;
  setPointerLocked: (locked: boolean) => void;
  requestReset: () => void;
}

export const useGameStore = create<GameState>((set) => ({
  waveHeight: DEFAULT_WAVE_HEIGHT,
  pointerLocked: false,
  resetVersion: 0,
  setWaveHeight: (height) => set({ waveHeight: clampWaveHeight(height) }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  requestReset: () =>
    set((state) => ({ resetVersion: state.resetVersion + 1 })),
}));
