import { MathUtils, Vector3 } from 'three';

export const times = ['Day', 'Sunset', 'Night', 'Cycle'] as const;
export type TimeOfDay = (typeof times)[number];

// Use a continuous phase for both the sky and its reflection. The sun sets
// before the moon rises. The two share a bearing to keep the horizon in view.
export function createLight() {
  return {
    phase: 0,
    cycle: 0,
    direction: new Vector3(),
    day: 0,
    night: 0,
  };
}

export function updateLight(
  light: ReturnType<typeof createLight>,
  mode: TimeOfDay,
  delta: number,
  preview = false,
) {
  if (mode === 'Cycle') light.cycle += (Math.PI * 2 * delta) / 180;
  const target =
    mode === 'Cycle' ? Math.sin(light.cycle) : times.indexOf(mode) - 1;
  light.phase = MathUtils.damp(light.phase, target, 2.4, delta);
  if (!preview && mode !== 'Cycle') light.cycle = Math.asin(light.phase);
  light.day = MathUtils.smoothstep(-light.phase, 0, 1);
  light.night = MathUtils.smoothstep(light.phase, 0, 1);
  const height =
    0.088 +
    0.31 * light.day -
    0.18 * Math.sin(Math.PI * light.night) +
    0.065 * light.night;
  light.direction.set(-0.374, height, -1).normalize();
}

export const skyPalette = /* glsl */ `
  uniform float uDay;
  uniform float uNight;
  uniform vec3 uSunDirection;

  vec3 palette(vec3 sunset, vec3 noon, vec3 night) {
    return mix(mix(sunset, noon, uDay), night, uNight);
  }
  vec3 deepBackground() {
    return palette(vec3(.003,.073,.089),vec3(.003,.18,.22),vec3(.001,.012,.042));
  }
  vec3 skyLight(vec3 ray) {
    float h = max(0., ray.y);
    float sun = max(dot(ray, uSunDirection), 0.);
    vec3 top = palette(vec3(.075,.12,.33), vec3(.016,.23,.62), vec3(.002,.005,.03));
    vec3 middle = palette(vec3(.53,.19,.28), vec3(.105,.47,.9), vec3(.014,.025,.113));
    vec3 low = palette(vec3(1.,.43,.17), vec3(.73,1.04,1.28), vec3(.049,.117,.235));
    vec3 band = mix(low, middle, smoothstep(0.,.21,h));
    vec3 color = mix(band, top, smoothstep(.105,.41,h));
    color += palette(vec3(.83,.22,.036),vec3(.55,.65,.82),vec3(.02,.07,.17))*pow(sun,9.);
    return color;
  }`;
