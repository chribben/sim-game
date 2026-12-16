import { MathUtils, Vector2, Vector3 } from 'three';
import { shore, coast } from '../environment/coast';
import { applySurfBreak } from './surfBreak';
import type { ImpactWaves } from './impactWaves';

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
  swells?: ImpactWaves,
): OceanSample {
  if (waveScale === 0 && !swells) {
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
      wave.amplitude * (sine - wave.crestSharpness * Math.cos(phase * 2));
    derivativeX +=
      wave.amplitude * waveNumber * wave.direction[0] * shapeDerivative;
    derivativeZ +=
      wave.amplitude * waveNumber * wave.direction[1] * shapeDerivative;
    verticalVelocity -= wave.amplitude * wave.angularSpeed * shapeDerivative;
  }

  target.height = height * waveScale;
  target.verticalVelocity = verticalVelocity * waveScale;
  target.normal.set(-derivativeX * waveScale, 1, -derivativeZ * waveScale);
  // Match the near-shore height and phase derivative in oceanVertexShader.
  // The small lateral fold of the crest is only used for rendering.
  if (z < -35 && z > -151 && Math.abs(x) < 111) {
    const bed = shore(x, z);
    if (bed > -3 && bed < 1.21) {
      const d = coast.step;
      const dx = (shore(x + d, z) - shore(x - d, z)) / (2 * d);
      const dz = (shore(x, z + d) - shore(x, z - d)) / (2 * d);
      const smooth = MathUtils.smoothstep;
      const beach =
        (1 - smooth(Math.hypot(dx, dz), 0.42, 1.3)) *
        smooth(bed, -3, -1) *
        (1 - smooth(bed, 0.48, 1.21));
      const front =
        bed * 3.25 - 1.91 * time + 0.22 * Math.sin(x * 1.7 + 0.23 * z);
      const lip =
        (0.5 + 0.5 * Math.cos(front)) ** 7 *
        beach *
        (1 - smooth(bed, -0.55, 0.09));
      const tilt =
        -0.21 * Math.sin(front - 0.45) * beach -
        (1.33 * Math.sin(front) * lip) / Math.max(0.05, 1 + Math.cos(front));
      target.height +=
        beach * (0.115 + 0.21 * Math.cos(front - 0.45)) + 0.19 * lip;
      target.verticalVelocity -= 1.91 * tilt;
      target.normal.x -= tilt * 3.25 * dx;
      target.normal.z -= tilt * 3.25 * dz;
    }
  }
  applySurfBreak(x, z, time, waveScale, target);
  swells?.apply(x, z, target);
  target.normal.normalize();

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
