import { readJournal, type SecretId } from '../game/environment/secrets';
import type { Pip, PipAction, Memory } from '../game/environment/pip';
import type { GiantCue } from '../game/environment/giants';
import type { CurrentCue } from '../game/ocean/current';
import type { SurfCue } from '../game/player/bodysurf';
import { create } from 'zustand';

import { clampWaveHeight, DEFAULT_WAVE_HEIGHT } from '../game/ocean/waves';

import type { SkyMode } from '../game/environment/skyEvents';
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
type Start =
  | 'monster'
  | 'giants'
  | 'ocean'
  | 'island'
  | 'beach'
  | 'surf'
  | 'reef'
  | 'current'
  | 'race';
interface GameState {
  journal: boolean;
  toggleJournal: () => void;
  discoveries: SecretId[];
  newSecret: SecretId | null;
  pipMode: Pip['mode'];
  pipAvailable: boolean;
  pipMemory: Memory;
  pipCue: string;
  pipRace: boolean;
  pipAction: PipAction | null;
  pipTrust: number;
  play: (action: PipAction) => void;
  giantCue: GiantCue;
  currentCue: CurrentCue;
  rings: number;
  nextRing: number;
  guideCue: string;
  surfCue: SurfCue;
  rideMeters: number;
  outerRide: boolean;
  carves: number;
  airs: number;
  trick: '' | 'glide' | 'reverse' | 'ready' | 'air' | 'roll';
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
  start: Start;
  location: string;
  skyMode: SkyMode;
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
  requestReset: (start?: Start) => void;
}

export const useGameStore = create<GameState>((set) => ({
  journal: false,
  discoveries: readJournal(),
  newSecret: null,
  toggleJournal: () => set((s) => ({ journal: !s.journal, newSecret: null })),
  pipMode: 'away',
  pipAvailable: false,
  pipMemory: { friend: false, tags: 0, races: 0 },
  pipCue: '',
  pipRace: false,
  pipAction: null,
  pipTrust: 0,
  play: (action) => {
    const state = useGameStore.getState();
    if (state.photo || state.camera === 'Wildlife' || state.camera === 'Free')
      return;
    if (action === 'race') {
      if (
        state.pipMemory.friend &&
        (state.pipMode === 'friend' || state.pipMode === 'result')
      )
        state.requestReset('race');
      return;
    }
    set({
      pipAction: action,
      sound: state.sound === 'ready' ? 'on' : state.sound,
    });
  },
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
  start: 'ocean',
  giantCue: '',
  currentCue: '',
  rings: 0,
  nextRing: 0,
  guideCue: '',
  surfCue: '',
  rideMeters: 0,
  outerRide: false,
  carves: 0,
  airs: 0,
  trick: '',
  setCamera: (camera) => set({ camera }),
  nextSubject: () =>
    set((s) => ({
      camera: 'Wildlife',
      subject: (s.subject + 1) % subjects.length,
    })),
  savePhoto: () => set((s) => ({ capture: s.capture + 1 })),
  togglePhoto: () => set((s) => ({ photo: !s.photo, hidden: false })),
  location: 'Open water',
  skyMode: 'Natural',
  forecast: 'Auto',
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
  requestReset: (start = 'ocean') =>
    set((state) => ({
      start,
      newSecret: null,
      giantCue: '',
      sound: start === 'giants' && state.sound === 'ready' ? 'on' : state.sound,
      pipAction: null,
      pipMode: 'away',
      pipCue: '',
      pipRace: start === 'race',
      pipAvailable: false,
      photo: false,
      camera: 'Follow',
      guideCue: '',
      resetVersion: state.resetVersion + 1,
    })),
}));
