import { MathUtils } from 'three';
import type { OceanSample } from './waves';

// A train of curved, shore-bound crests off the western islands. The centre
// breaks first. Signed distances are negative on the face, ahead of the lip.
export const BREAK_X = -38;
export const BREAK_SPEED = 8;
const spacing = 48;
const curve = 0.006;
const { smoothstep } = MathUtils;

export function surfStartZ(time: number) {
  // Start fourteen metres ahead of the next crest without resetting the ocean.
  return 12 + MathUtils.euclideanModulo(-time * BREAK_SPEED - 26, spacing);
}

export function crestDistance(x: number, z: number, time: number) {
  const d = z + time * BREAK_SPEED - curve * (x - BREAK_X) ** 2;
  return d - spacing * Math.round(d / spacing);
}

export function breakAmplitude(scale: number) {
  return Math.min(2.35, 1.24 * scale);
}

export function breakWeight(x: number, z: number) {
  return (
    (1 - smoothstep(Math.abs(x - BREAK_X), 15, 29)) *
    smoothstep(z, -46, -26) *
    (1 - smoothstep(z, 69, 89))
  );
}

function rampSlope(u: number) {
  return u > 0 && u < 1 ? 6 * u * (1 - u) : 0;
}

export function applySurfBreak(
  x: number,
  z: number,
  time: number,
  scale: number,
  sample: OceanSample,
) {
  const weight = breakWeight(x, z);
  if (!weight) return;
  const dx = x - BREAK_X;
  const d = crestDistance(x, z, time);
  const amplitude = breakAmplitude(scale);
  const crest = Math.exp((-d * d) / 10);
  const trough = -0.29 * Math.exp(-((d + 6) ** 2) / 22);
  const height = amplitude * (crest + trough);
  const slope =
    -2 * amplitude * weight * ((d * crest) / 10 + ((d + 6) * trough) / 22);
  const edge = 1 - smoothstep(Math.abs(dx), 15, 29);
  const wx = (-Math.sign(dx) * rampSlope((Math.abs(dx) - 15) / 14)) / 14;
  const wz = (rampSlope((z + 46) / 20) - rampSlope((z - 69) / 20)) / 20;
  sample.height += height * weight;
  sample.normal.x -= -2 * curve * dx * slope + height * wx * (weight / edge);
  sample.normal.z -= slope + height * wz * edge;
  sample.verticalVelocity += slope * BREAK_SPEED;
}

// Same height and spatial derivatives for the sea and animal waterlines.
// The fourth channel drives aeration in the existing whitewater shader.
export const breakShader = /* glsl */ `
  vec4 surfBreak(vec2 p, float t, float scale) {
    float x=p.x-(${BREAK_X.toFixed(1)}), z=p.y;
    if(abs(x)>=29. || z<=-46. || z>=89.)return vec4(0.);
    float d=mod(z+t*${BREAK_SPEED.toFixed(1)}-${curve}*x*x+24.,48.)-24.;
    vec3 u=clamp(vec3((abs(x)-15.)/14.,(z+46.)/20.,(z-69.)/20.),0.,1.);
    vec3 ds=6.*u*(1.-u);
    vec3 s=u*u*(3.-2.*u);
    float edge=1.-s.x, reach=s.y-s.z, weight=edge*reach;
    vec2 gradient=vec2(-sign(x)*ds.x*reach/14.,edge*(ds.y-ds.z)/20.);
    float a=min(2.35,1.24*scale);
    float crest=exp(-d*d/10.), trough=-.29*exp(-(d+6.)*(d+6.)/22.);
    float h=a*(crest+trough);
    float slope=-2.*a*weight*(d*crest/10.+(d+6.)*trough/22.);
    float foam=smoothstep(.35,1.45,a)*weight*exp(-.44*(d-.45)*(d-.45));
    return vec4(h*weight,vec2(-2.*${curve}*x,1.)*slope+h*gradient,foam);
  }
`;
