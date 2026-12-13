import { MathUtils } from 'three';

export const forecasts = ['Auto', 'Clear', 'Shower', 'Storm'] as const;
export type Forecast = (typeof forecasts)[number];
export function createWeather() {
  return {
    cover: 0,
    rain: 0,
    gust: 0,
    storm: 0,
    flash: 0,
    thunder: 0,
    cycle: 0,
    nextBolt: 0,
    bolt: -100,
    bearing: 0,
  };
}

export function updateWeather(
  w: ReturnType<typeof createWeather>,
  mode: Forecast,
  dt: number,
  time: number,
  reduceMotion = false,
) {
  // Let the first crossing reach the cove in clear light, then bring a rain
  // band across it. Clouds lead the rain and trail it as the sky opens.
  if (mode === 'Auto') w.cycle = (w.cycle + dt) % 155;
  const s = MathUtils.smoothstep;
  const band = (a: number, b: number, c: number, d: number) =>
    s(w.cycle, a, b) * (1 - s(w.cycle, c, d));
  const auto = mode === 'Auto';
  const cover = auto
    ? band(28, 53, 79, 111)
    : mode === 'Clear'
      ? 0
      : mode === 'Storm'
        ? 1
        : 0.67;
  const rain = auto
    ? band(43, 58, 77, 91)
    : mode === 'Clear'
      ? 0
      : mode === 'Storm'
        ? 1
        : 0.56;
  const storm = auto ? band(54, 66, 72, 81) : Number(mode === 'Storm');
  w.cover = MathUtils.damp(w.cover, cover, 1.3, dt);
  w.rain = MathUtils.damp(w.rain, rain, 1.1, dt);
  w.storm = MathUtils.damp(w.storm, storm, 1.1, dt);
  w.gust =
    (0.64 * w.cover + 0.36 * w.storm) * (0.87 + 0.13 * Math.cos(time * 1.8));
  if (w.storm > 0.58 && time >= w.nextBolt) {
    w.bolt = time;
    w.bearing = -0.5 + 0.34 * Math.sin(1.7 * time);
    w.nextBolt = time + 8 + 3 * Math.sin(time * 0.49);
  }
  const age = time - w.bolt;
  w.flash = reduceMotion ? 0 : w.storm * Math.exp(-age * 3.1);
  w.thunder = age >= 2.2 && age < 4 ? w.bolt : -100;
}
