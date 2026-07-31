import { Vector2, Vector3 } from 'three';

export const MIN_WAVE_HEIGHT = 0.2;
export const MAX_WAVE_HEIGHT = 4;
export const DEFAULT_WAVE_HEIGHT = 1.35;

export interface WaveComponent {
  readonly direction: readonly [number, number];
  readonly amplitude: number;
  readonly wavelength: number;
  readonly angularSpeed: number;
  readonly phase: number;
  readonly crestSharpness: number;
}

// This is a directionally spread swell spectrum rather than a collection of
// unrelated sine waves. The longest, most energetic waves travel roughly ENE;
// shorter components fan out around them to keep the surface from looking
// striped. Directions are normalized ahead of time so these exact numbers can
// be sent to GLSL and evaluated by the CPU without a second code path.
//
// crestSharpness adds a small second harmonic. It creates a Stokes-like high,
// narrow crest and a broader trough without horizontal vertex displacement, so
// every rendered (x, z) still has exactly the height returned by sampleOcean().
export const WAVE_COMPONENTS: readonly WaveComponent[] = [
  {
    direction: [0.961262, 0.275637],
    amplitude: 0.205,
    wavelength: 88,
    angularSpeed: 0.837,
    phase: 0.2,
    crestSharpness: 0.12,
  },
  {
    direction: [0.913545, 0.406737],
    amplitude: 0.15,
    wavelength: 61,
    angularSpeed: 1.005,
    phase: 2.1,
    crestSharpness: 0.115,
  },
  {
    direction: [0.992546, 0.121869],
    amplitude: 0.105,
    wavelength: 44,
    angularSpeed: 1.184,
    phase: 4.4,
    crestSharpness: 0.1,
  },
  {
    direction: [0.809017, 0.587785],
    amplitude: 0.067,
    wavelength: 33,
    angularSpeed: 1.367,
    phase: 1.1,
    crestSharpness: 0.09,
  },
  {
    direction: [0.987688, -0.156434],
    amplitude: 0.041,
    wavelength: 26,
    angularSpeed: 1.54,
    phase: 5.3,
    crestSharpness: 0.075,
  },
  {
    direction: [0.656059, 0.75471],
    amplitude: 0.024,
    wavelength: 21,
    angularSpeed: 1.713,
    phase: 3.2,
    crestSharpness: 0.06,
  },
  {
    direction: [0.913545, -0.406737],
    amplitude: 0.014,
    wavelength: 17.5,
    angularSpeed: 1.877,
    phase: 0.7,
    crestSharpness: 0.04,
  },
] as const;

export const WAVE_COUNT = WAVE_COMPONENTS.length;

export interface OceanSample {
  height: number;
  normal: Vector3;
  verticalVelocity: number;
}

export function createOceanSample(): OceanSample {
  return {
    height: 0,
    normal: new Vector3(0, 1, 0),
    verticalVelocity: 0,
  };
}

export function sampleOcean(
  x: number,
  z: number,
  time: number,
  waveScale: number,
  target: OceanSample = createOceanSample(),
): OceanSample {
  if (waveScale === 0) {
    target.height = 0;
    target.verticalVelocity = 0;
    target.normal.set(0, 1, 0);
    return target;
  }

  let height = 0;
  let derivativeX = 0;
  let derivativeZ = 0;
  let verticalVelocity = 0;

  for (const wave of WAVE_COMPONENTS) {
    const waveNumber = (Math.PI * 2) / wave.wavelength;
    const phase =
      waveNumber * (wave.direction[0] * x + wave.direction[1] * z) -
      wave.angularSpeed * time +
      wave.phase;
    const sine = Math.sin(phase);
    const cosine = Math.cos(phase);
    const shapeDerivative =
      cosine + wave.crestSharpness * 2 * Math.sin(phase * 2);

    height +=
      wave.amplitude *
      (sine - wave.crestSharpness * Math.cos(phase * 2));
    derivativeX +=
      wave.amplitude * waveNumber * wave.direction[0] * shapeDerivative;
    derivativeZ +=
      wave.amplitude * waveNumber * wave.direction[1] * shapeDerivative;
    verticalVelocity -=
      wave.amplitude * wave.angularSpeed * shapeDerivative;
  }

  target.height = height * waveScale;
  target.verticalVelocity = verticalVelocity * waveScale;
  target.normal
    .set(-derivativeX * waveScale, 1, -derivativeZ * waveScale)
    .normalize();

  return target;
}

export function clampWaveHeight(value: number): number {
  return Math.min(MAX_WAVE_HEIGHT, Math.max(MIN_WAVE_HEIGHT, value));
}

export const shaderWaveDirections = WAVE_COMPONENTS.map(
  ({ direction }) => new Vector2(direction[0], direction[1]),
);

export const shaderWaveAmplitudes = WAVE_COMPONENTS.map(
  ({ amplitude }) => amplitude,
);

export const shaderWaveNumbers = WAVE_COMPONENTS.map(
  ({ wavelength }) => (Math.PI * 2) / wavelength,
);

export const shaderWaveSpeeds = WAVE_COMPONENTS.map(
  ({ angularSpeed }) => angularSpeed,
);

export const shaderWavePhases = WAVE_COMPONENTS.map(({ phase }) => phase);

export const shaderWaveCrestSharpness = WAVE_COMPONENTS.map(
  ({ crestSharpness }) => crestSharpness,
);
