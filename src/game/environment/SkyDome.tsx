import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  BackSide,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
} from 'three';
import type { GameRuntime } from '../runtime';
import { skyEventsShader, meteorShader } from './skyEvents';
import { skyPalette } from './light';

const sky = /* glsl */ `
  varying vec3 direction;
  uniform float time,coverAmount,flash,bearing;
  ${skyPalette}
  ${skyEventsShader}
  ${meteorShader}

  float hash(vec2 p) {
    vec3 p3=fract(p.xyx*vec3(.1031,.11369,.13787));
    p3+=dot(p3,p3.yzx+19.19);
    return fract((p3.x+p3.y)*p3.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float clouds(vec2 p) {
    float n=0.,amp=.54;
    for(int i=0;i<6;i++) {
      n+=noise(p)*amp;
      p=mat2(1.7,-1.23,1.23,1.7)*p+13.41;
      amp*=.49;
    }
    return n;
  }
  float stars(vec2 p) {
    vec2 cell=floor(p);
    float star=hash(cell);
    vec2 centre=vec2(hash(cell+8.),hash(cell-2.))*.66+.17;
    float r=length(fract(p)-centre);
    return smoothstep(.959,1.,star)*exp(-125.*r*r)*(.73+.27*sin(time*1.5+star*1600.));
  }
  void main(){
    vec3 ray=normalize(direction);
    if(ray.y<-.05){
      // Deep water behind the surface transmission window.
      gl_FragColor=vec4(deepBackground(),1.);
    }else{
      vec3 color=skyLight(ray);
      float sunD=distance(ray,uSunDirection);
      float h=max(ray.y,0.);
      float angle=atan(ray.x,-ray.z);
      if(uNight>.01){
        vec2 st=ray.xz/(1.+h)*144.;
        color+=uNight*smoothstep(.03,.24,h)*(stars(st)+.6*stars(st*1.65))*vec3(1.3,1.9,2.4);
      }
      color+=atmosphere(ray,true)+meteors(angle,h);
      vec3 glow=palette(vec3(1.,.45,.098),vec3(.75,.85,1.),vec3(.25,.55,1.));
      float size=mix(.022,.014,uDay);
      color+=glow*(.42*exp(-sunD*9.)+1.23*exp(-sunD*49.));
      float disk=1.-smoothstep(size-.001,size+.001,sunD);
      color+=glow*disk*mix(14.,3.2,uNight);

      // Two wind speeds and a backlit bank of clouds near the horizon.
      vec2 p=ray.xz/(h+.075)*vec2(.74,1.47);
      p+=vec2(.012,-.003)*time;
      float bank=clouds(p);
      float edge=clouds(p+vec2(.015,-.052));
      float cover=smoothstep(.47,.68,bank)*smoothstep(.004,.072,h);
      float rim=smoothstep(-.075,.12,bank-edge);
      vec3 shadow=palette(vec3(.17,.072,.16),vec3(.41,.6,.79),vec3(.004,.012,.048));
      vec3 lit=palette(vec3(1.38,.46,.235),vec3(1.7,1.8,1.9),vec3(.039,.073,.155));
      vec3 cloud=mix(lit,shadow,clamp(.24+rim*.36+(bank-.54)*2.1,0.,1.));
      cloud+=glow*(1.-rim)*exp(-sunD*3.)*1.32;
      color=mix(color,cloud,cover*(.84-.68*exp(-sunD*8.)));
      float wisp=clouds(p*vec2(.93,3.)+time*.009+5.);
      color=mix(color,lit,smoothstep(.54,.78,wisp)*.28*smoothstep(.01,.16,h));

      if(coverAmount>.002){
        float front=clouds(p*.58+vec2(time*.03,3.8));
        float bankDepth=smoothstep(.15,.83,front*.62+.48*bank);
        vec3 storm=mix(vec3(.32,.44,.55),vec3(.022,.032,.069),bankDepth);
        float veil=clouds(vec2(angle*3.1+time*.085,h*.98));
        storm=mix(storm,vec3(.33,.44,.51),.83*exp(-h*(6.+veil*10.)));
        storm*=1.-uNight*.85;
        color=mix(color,storm,smoothstep(.02,1.08,coverAmount+.12*(front-.5)));
        float fork=bearing+.21*h+.032*noise(vec2(h*23.,bearing))+.013*noise(vec2(h*140.,bearing));
        float bolt=exp(-abs(angle-fork)*715.)*smoothstep(.016,.09,h)*(1.-smoothstep(.31,.41,h));
        color+=vec3(.62,.77,1.)*flash*(bolt*5.+exp(-abs(angle-bearing)*5.4)*.68);
      }
      // Distant volcanic skyline. Both layers meet the sea at the horizon.
      if(h<.36){
        for(int i=0;i<2;i++){
          float layer=float(i);
          vec2 coast=ray.xz*4.3+layer*31.;
          float peaks=clouds(coast);
          float mass=smoothstep(.12,.43,abs(angle+.32));
          float ridge=mass*(.093+.084*cos(5.*angle-.99+layer*.6))*(.36+peaks);
          ridge+=mass*(peaks-.54)*.125 - layer*.048 - .017;
          float land=1.-smoothstep(ridge-.00065,ridge+.00065,ray.y);
          vec3 rock=palette(vec3(.103,.058,.115),vec3(.041,.136,.177),vec3(.003,.009,.023));
          float detail=noise(coast*17.+vec2(ray.y*25.,ray.y*4.));
          rock*=.74+.44*detail;
          float haze=.33-.23*layer+.16*exp(-h*31.);
          color=mix(color,mix(rock,skyLight(ray),haze),land*(1.-coverAmount*.86));
        }
      }
      gl_FragColor=vec4(color,1.);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const sunColor = new Color('#ffb771');
const noonColor = new Color('#ffedcd');
const moonColor = new Color('#86bdff');
const blue = new Color('#86f2ff');
const ambient = new Color('#ffd8ce');
const daylight = new Color('#ceefff');
const midnight = new Color('#6493ec');

export function SkyDome({ runtime }: { runtime: GameRuntime }) {
  const mesh = useRef<Mesh>(null);
  const key = useRef<DirectionalLight>(null);
  const fill = useRef<HemisphereLight>(null);
  const uniforms = useMemo(
    () => ({
      time: { value: 0 },
      coverAmount: { value: 0 },
      flash: { value: 0 },
      bearing: { value: 0 },
      uEvents: { value: runtime.skyEvents.light },
      uStreaks: { value: runtime.skyEvents.streaks },
      uDay: { value: 0 },
      uNight: { value: 0 },
      uSunDirection: { value: runtime.light.direction },
    }),
    [runtime],
  );

  useFrame(({ camera }) => {
    const { day, night, direction } = runtime.light;
    mesh.current!.position.copy(camera.position);
    mesh.current!.visible = !runtime.underwater;
    uniforms.time.value = runtime.time;
    const weather = runtime.weather;
    uniforms.coverAmount.value = weather.cover;
    uniforms.flash.value = weather.flash;
    uniforms.bearing.value = weather.bearing;
    uniforms.uDay.value = day;
    uniforms.uNight.value = night;
    const sun = key.current!;
    const hemi = fill.current!;
    sun.position.copy(direction).multiplyScalar(450);
    sun.color.copy(sunColor).lerp(noonColor, day).lerp(moonColor, night);
    sun.intensity = 3.45 + day * 0.55 - night * 2.35;
    hemi.color.copy(ambient).lerp(daylight, day).lerp(midnight, night);
    hemi.intensity = 1.81 + day * 0.4 - night * 0.91;
    sun.intensity *= 1 - 0.76 * weather.cover;
    hemi.intensity *= 1 - 0.27 * weather.cover + 0.52 * weather.flash;
    hemi.color.lerp(
      blue,
      weather.cover * 0.51 + runtime.skyEvents.light.x * 0.47,
    );
    hemi.intensity += runtime.skyEvents.light.x * 0.24;
    if (runtime.underwater) {
      sun.position.y = 560;
      sun.color.lerp(blue, 0.68);
      hemi.color.lerp(blue, 0.56);
      hemi.intensity = 2.15 - night * 1.45;
    }
  }, -43);
  return (
    <>
      <mesh ref={mesh} renderOrder={-100}>
        <sphereGeometry args={[1100, 48, 28]} />
        <shaderMaterial
          side={BackSide}
          depthWrite={false}
          args={[{ uniforms }]}
          vertexShader={`
          varying vec3 direction;
          void main(){
            direction=position;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`}
          fragmentShader={sky}
        />
      </mesh>
      <directionalLight ref={key} />
      <hemisphereLight ref={fill} groundColor="#17384b" />
    </>
  );
}
