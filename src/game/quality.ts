import { create } from 'zustand';

export const levels = ['Low', 'Medium', 'High'] as const;
type Level = (typeof levels)[number];
export type Preference = Level | 'Auto';
export const touchDevice =
  typeof window !== 'undefined' &&
  window.matchMedia('(pointer: coarse)').matches;

const presets = {
  Low: {
    refraction: false,
    gardenRange: 36,
    dpr: 0.75,
    segments: 192,
    fish: 600,
    rain: 1200,
    plankton: 800,
  },
  Medium: {
    refraction: true,
    gardenRange: 50,
    dpr: 1,
    segments: 288,
    fish: 1400,
    rain: 2500,
    plankton: 1200,
  },
  High: {
    refraction: true,
    gardenRange: 72,
    dpr: 1.5,
    segments: 384,
    fish: 2400,
    rain: 4500,
    plankton: 1800,
  },
};

export const useQuality = create<{
  preference: Preference;
  automatic: Level;
}>(() => ({ preference: 'Auto', automatic: touchDevice ? 'Medium' : 'High' }));

export function usePreset() {
  return useQuality(
    ({ preference, automatic }) =>
      presets[preference === 'Auto' ? automatic : preference],
  );
}

export function nextLevel(level: Level, fps: number): Level {
  const index = levels.indexOf(level);
  if (fps < 27 && index > 0) return levels[index - 1];
  if (fps > 52 && index < levels.length - 1) return levels[index + 1];
  return level;
}
