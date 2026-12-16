import { MathUtils } from 'three';

const { smoothstep, lerp } = MathUtils;
const { abs, sin, cos, hypot, min, max } = Math;

export const reefStart = { x: 36, z: -39 };
export const falls = [
  { x: 29, z: -78, width: 1.6 },
  { x: 43.5, z: -73, width: 0.84 },
];

// Crystal beds shared by the renderer and the walking collision grid.
export const clusters = [
  [30, -83, 3.8, 0.12],
  [32, -85, 2.1, 0.4],
  [41, -83, 4.7, 0.98],
  [43, -81, 2.9, 0.68],
  [26, -76, 4.3, 0.79],
  [46, -76, 3.1, 0.06],
  [36, -88, 2.3, 0.19],
  [28, -69, 4.5, 0.4],
  [44, -67, 4.7, 0.06],
] as const;

// Signed distance in plan view. A narrow, flooded cut joins the open
// ocean to a vaulted chamber. Negative values are inside the walls.
export function caveEdge(x: number, z: number) {
  const u = x - reefStart.x;
  if (abs(u) > 20 || z < -98 || z > -35) return 100;
  const room = hypot(1.17 * u, z + 75) - 16.4;
  const channel = max(abs(u + 0.54 * sin(z * 0.49)) - 5.1, z + 33, -z - 66);
  return (
    min(room, channel) +
    0.33 * sin(x * 1.8 + z * 0.75) +
    0.4 * cos(x * 0.56 - z * 1.1)
  );
}

// The roof descends below sea level at the entrance. Leave headroom
// above the beach at the back, even under the lowest hanging stone.
export function ceiling(x: number, z: number) {
  const u = x - 36,
    v = z + 75;
  const flute =
    0.44 * sin(1.74 * x + 0.6 * z) +
    0.3 * cos(2.83 * z - 0.42 * x) +
    0.15 * sin(5 * x + 3 * z);
  const passage = -2.63 - 0.087 * u * u + 0.55 * flute;
  const dome =
    12.4 -
    0.044 * u * u -
    0.029 * v * v +
    1.1 * flute +
    0.7 * cos(x + z * 0.73);
  return (
    lerp(passage, dome, smoothstep(-z, 59, 68)) + 2.2 * max(0, z + 49) ** 2
  );
}

export function caveFloor(x: number, z: number, outside: number) {
  const edge = caveEdge(x, z);
  if (edge >= 1.6) return outside;
  const sand =
    -10.75 +
    11.85 * smoothstep(-z + 0.06 * (x - 36) ** 2, 67, 86) +
    0.08 * sin(x * 1.76 + z) * cos(z * 2.7) +
    0.12 * cos(x * 0.73 - z * 0.49);
  const floor = lerp(sand, outside, smoothstep(edge, -2.8, 1.6));
  return lerp(outside, floor, smoothstep(-z, 34, 38));
}

// Raise a continuous rim around the hollow before excavating the floor.
export function cliff(x: number, z: number, natural: number) {
  const edge = caveEdge(x, z);
  if (edge >= 5) return natural;
  const ridge =
    max(5.3, ceiling(x, min(z, -49)) + 3.6) +
    0.78 * sin(x * 1.21 + z * 1.63) +
    0.54 * cos(x * 2.15 - z);
  return max(
    natural,
    lerp(-38, ridge, smoothstep(-z, 45, 49) * (1 - smoothstep(edge, 2, 5))),
  );
}

export function caveLight(x: number, z: number) {
  return (1 - smoothstep(caveEdge(x, z), -1, 1.8)) * smoothstep(-z, 44, 55);
}

export const caveShader = /* glsl */ `
  float caveLight(vec2 p) {
    vec2 d=p-vec2(36.,-75.);
    if(abs(d.x)>19. || abs(d.y)>32.)return 0.;
    float room=length(d*vec2(1.17,1.))-16.4;
    float channel=max(abs(d.x+.54*sin(p.y*.49))-5.1,-p.y-66.);
    float edge=min(room,channel)+.33*sin(p.x*1.8+p.y*.75)+.4*cos(p.x*.56-p.y*1.1);
    return (1.-smoothstep(-1.,1.8,edge))*smoothstep(44.,55.,-p.y);
  }
`;

// A travelling pulse launched by a strong swim stroke. Keep the centre
// fixed in world space so the swimmer can chase the light.
export const pulseShader = /* glsl */ `
  uniform vec4 uPulse;
  float bloomAt(vec3 p,float time){
    float age=time-uPulse.w;
    float d=distance(p,uPulse.xyz)-age*6.4;
    return exp(-d*d*.46)*(1.-smoothstep(.2,3.8,age));
  }
`;
