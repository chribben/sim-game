import { create } from 'zustand';

import { clampWaveHeight, DEFAULT_WAVE_HEIGHT } from '../game/ocean/waves';

import type { Forecast } from '../game/environment/weather';
import type { TimeOfDay } from '../game/environment/light';

import type { Activity } from '../game/player/landing';
export const cameras = ['Follow', 'First person', 'Free', 'Wildlife'] as const;
export type View = (typeof cameras)[number];
export const subjects = [
  'Humpback',
  'Dolphin',
  'Sea turtle',
  'Manta ray',
] as const;
interface GameState {
  activity: Activity;
  ledge: boolean;
  camera: View;
  subject: number;
  photo: boolean;
  focus: number;
  aperture: number;
  exposure: number;
  fov: number;
  capture: number;
  setCamera: (camera: View) => void;
  nextSubject: () => void;
  savePhoto: () => void;
  togglePhoto: () => void;
  beach: boolean;
  location: string;
  islandStart: boolean;
  forecast: Forecast;
  sound: 'ready' | 'on' | 'off';
  toggleSound: () => void;
  timeOfDay: TimeOfDay;
  hidden: boolean;
  depth: number;
  waveHeight: number;
  pointerLocked: boolean;
  resetVersion: number;
  setWaveHeight: (height: number) => void;
  setPointerLocked: (locked: boolean) => void;
  requestReset: (island?: boolean, beach?: boolean) => void;
}

export const useGameStore = create<GameState>((set) => ({
  activity: 'Swimming',
  ledge: false,
  camera: 'Follow',
  subject: 0,
  photo: false,
  exposure: 1.08,
  aperture: 0,
  focus: 5,
  fov: 51,
  capture: 0,
  beach: false,
  setCamera: (camera) => set({ camera }),
  nextSubject: () =>
    set((s) => ({
      camera: 'Wildlife',
      subject: (s.subject + 1) % subjects.length,
    })),
  savePhoto: () => set((s) => ({ capture: s.capture + 1 })),
  togglePhoto: () => set((s) => ({ photo: !s.photo, hidden: false })),
  location: 'Open water',
  forecast: 'Auto',
  islandStart: false,
  sound: 'ready',
  toggleSound: () =>
    set((state) => ({ sound: state.sound === 'on' ? 'off' : 'on' })),
  timeOfDay: 'Sunset',
  hidden: false,
  depth: 0,
  waveHeight: DEFAULT_WAVE_HEIGHT,
  pointerLocked: false,
  resetVersion: 0,
  setWaveHeight: (height) => set({ waveHeight: clampWaveHeight(height) }),
  setPointerLocked: (pointerLocked) => set({ pointerLocked }),
  requestReset: (island = false, beach = false) =>
    set((state) => ({
      islandStart: island,
      beach,
      photo: false,
      camera: 'Follow',
      resetVersion: state.resetVersion + 1,
    })),
}));
