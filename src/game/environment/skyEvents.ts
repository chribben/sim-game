import { MathUtils, Vector4 } from 'three';
import type { TimeOfDay } from './light';
import type { Forecast } from './weather';

export const skies = ['Natural', 'Aurora', 'Meteors', 'Halo'] as const;
export type SkyMode = (typeof skies)[number];

export function skyTime(mode: SkyMode, time: TimeOfDay): TimeOfDay {
  if (mode === 'Natural') return time;
  if (mode === 'Halo') return time === 'Night' ? 'Night' : 'Sunset';
  return 'Night';
}
export function skyWeather(mode: SkyMode, forecast: Forecast): Forecast {
  return mode === 'Natural' ? forecast : 'Clear';
}

export function createSkyEvents() {
  return {
    // Strengths of the three phenomena and the curtain drift clock.
    light: new Vector4(0, 0, 0, 0),
    streaks: [new Vector4(), new Vector4(), new Vector4()],
    clearNight: 0,
    fair: 0,
    shower: 0,
    previous: 'Natural' as SkyMode,
  };
}
const { smoothstep, damp } = MathUtils;
function windowWeight(t: number, start: number, end: number, fade: number) {
  return (
    smoothstep(t, start, start + fade) * (1 - smoothstep(t, end - fade, end))
  );
}

// Count suitable viewing time. Cloudy nights and daytime don't consume a
// shower. The natural schedules are suspended while previewing an event.
export function updateSkyEvents(
  s: ReturnType<typeof createSkyEvents>,
  mode: SkyMode,
  night: number,
  cover: number,
  dt: number,
  reduced: boolean,
) {
  const clear = 1 - smoothstep(cover, 0.19, 0.77);
  const dark = clear * smoothstep(night, 0.38, 0.95);
  if (mode === 'Natural') {
    s.clearNight = (s.clearNight + dark * dt) % 214;
    s.fair = (s.fair + clear * dt) % 173;
  }
  const curtain =
    mode === 'Natural'
      ? windowWeight(s.clearNight, 37, 74, 8)
      : Number(mode === 'Aurora');
  const shower =
    mode === 'Natural'
      ? windowWeight(s.clearNight, 7, 23, 2) +
        windowWeight(s.clearNight, 135, 150, 2)
      : Number(mode === 'Meteors');
  const halo =
    mode === 'Natural'
      ? windowWeight(s.fair, 26, 48, 5)
      : Number(mode === 'Halo');
  const v = s.light;
  v.x = damp(v.x, curtain * dark, 2, dt);
  v.y = damp(v.y, shower * dark, 3, dt);
  v.z = damp(v.z, halo * clear, 2, dt);
  if (!reduced) v.w += dt;
  if (s.previous !== mode) s.shower = 0;
  s.previous = mode;
  if (v.y < 0.001) return;
  if (!reduced) s.shower += dt;
  for (let i = 0; i < s.streaks.length; i++) {
    const clock = s.shower * (0.67 - 0.079 * i) + i * 0.42;
    const n = Math.floor(clock);
    const p = reduced ? 0.42 + i * 0.08 : clock - n;
    // A changing radiant, with a bright stream crossing the initial view.
    const angle =
      i === 0
        ? 0.37 * Math.sin(n * 4.3)
        : i === 1
          ? -0.61 + 0.25 * Math.cos(n * 1.7)
          : 2.25 * Math.cos(n * 2.7 + 0.3);
    const h = 0.37 + 0.06 * Math.sin(1.7 * n + i * 4);
    const gain = windowWeight(p, 0.02, 0.94, 0.17);
    s.streaks[i].set(
      angle + 0.46 * (p - 0.5),
      h - p * 0.225,
      0.49 + 0.13 * Math.cos(n + i),
      gain * (reduced ? 0.45 : 1),
    );
  }
}

// Share the low-frequency bands with the sea. The thin filaments only
// need to be evaluated on the dome, not on every moving wave.
export const skyEventsShader = /* glsl */ `
 uniform vec4 uEvents;
 vec3 atmosphere(vec3 ray,bool detail){
   if(ray.y<=0.||ray.y>.88)return vec3(0.);
   vec3 c=vec3(0.);
   float h=ray.y;
   if(uEvents.x>.001){
     float a=atan(ray.x,-ray.z);
     float t=uEvents.w*.18;
     float f=a+.17*h+.05*sin(6.*a+t);
     float fold=.055*sin(f*5.+t)+.026*sin(f*11.-t*.71)+.011*sin(23.*f+t);
     float y=h-.214-fold;
     float glow=smoothstep(-.032,.018,y)*exp(-max(0.,y)*10.);
     float shafts=.67+.26*sin(33.*f+t*2.)+.07*sin(82.*f-t*1.4);
     if(detail){
       float strands=sin(283.*f+sin(87.*f+t)*4.+t);
       shafts+=.16*strands+.09*sin(f*571.+strands+t*.7);
     }
     vec3 tint=mix(vec3(.015,.94,.49),vec3(.32,.08,.72),smoothstep(.017,.18,y));
     c+=tint*glow*(.21+shafts*shafts)*(.68+.32*cos(f*3.-t));
     c+=vec3(.024,.23,.32)*exp(-abs(h-.22+.55*fold+.032*sin(7.*a-t))*19.);
     c*=uEvents.x*smoothstep(.03,.095,h)*(1.-smoothstep(.43,.75,h));
   }
   if(uEvents.z>.001){
     // Angular radius of a 22 degree ice halo, with red on the inside.
     float delta=dot(ray,uSunDirection)-.927184;
     float ring=exp(-abs(delta)*94.);
     vec3 spectrum=mix(vec3(1.,.38,.13),vec3(.34,.68,1.),smoothstep(-.006,.007,-delta));
     float parhelia=exp(-58.*abs(ray.y-uSunDirection.y));
     c+=uEvents.z*ring*(spectrum*(.72+parhelia*2.6)+.14)*(1.-.72*uNight)*smoothstep(0.,.04,h);
   }
   return c;
 }
`;

export const meteorShader = /* glsl */ `
 uniform vec4 uStreaks[3];
 vec3 meteors(float angle,float h){
   if(uEvents.y<.001||h<.035||h>.55)return vec3(0.);
   vec3 c=vec3(0.);
   for(int i=0;i<3;i++){
     vec4 m=uStreaks[i];
     vec2 q=vec2(angle,h)-m.xy;
     vec2 axis=normalize(vec2(-1.,m.z));
     float along=clamp(dot(q,axis),0.,.18);
     float dist=length(q-axis*along);
     float tail=exp(-along*19.)*(1.-smoothstep(.11,.18,along));
     float head=exp(-length(q)*170.);
     c+=m.w*(vec3(.57,.84,1.)*tail*(3.4*exp(-dist*720.)+.34*exp(-dist*116.))+vec3(3.,2.52,1.81)*head);
   }
   return c*uEvents.y*smoothstep(.035,.1,h);
 }
`;
