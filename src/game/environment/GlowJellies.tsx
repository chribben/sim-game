import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
} from 'three';
import { usePreset } from '../quality';
import type { GameRuntime } from '../runtime';
import { Loft } from './geometry';
import { shore } from './coast';
import { pulseShader } from './grotto';

const { sin, cos, PI } = Math;

// Share one translucent bell and its trailing oral arms across a swarm.
// Distant, thumbnail-sized animals use a much lighter mesh.
function swarm(close: boolean, count: number) {
  const shape = new Loft();
  const white = new Color(1, 1, 1);
  shape.rings(close ? 10 : 4, close ? 28 : 8, (u, a) => {
    const r = sin(u * 1.92);
    return [
      [
        r * cos(a),
        0.73 * cos(u * 1.92) + 0.062 * cos(12 * a) * u ** 5,
        r * sin(a),
      ],
      white,
    ];
  });
  const arms = close ? 12 : 3;
  for (let i = 0; i < arms; i++) {
    const a = (2 * PI * i) / arms;
    shape.rings(close ? 11 : 3, 3, (u, k) => {
      const thick = i % 3 === 0;
      const r = thick ? 0.27 + 0.09 * sin(u * 17) : 0.83 - 0.29 * u;
      const width = (thick ? 0.096 : 0.019) * (1 - 0.9 * u);
      const bend = a + 0.27 * sin(u * 11 + i);
      return [
        [
          r * cos(bend) + width * cos(k),
          -0.14 - u * (1.9 + 0.7 * sin(i * 7)),
          r * sin(bend) + width * sin(k),
        ],
        white,
      ];
    });
  }
  const base = shape.geometry();
  const geo = new InstancedBufferGeometry();
  geo.setIndex(base.index);
  for (const name of ['position', 'normal'])
    geo.setAttribute(name, base.getAttribute(name));
  const seeds = new Float32Array(count * 4);
  let seed = close ? 234 : 4582;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < count; i++) {
    const approach = i % 5 === 0;
    const a = rand() * 2 * PI;
    const r = 3 + Math.sqrt(rand()) * 8;
    const x =
      36 +
      (approach ? (rand() > 0.5 ? 1 : -1) * (1.6 + rand() * 1.8) : r * cos(a));
    const z = approach ? -42 - 23 * rand() : -71 + r * sin(a) * 0.94;
    const floor = shore(x, z);
    if (floor > -3.4) {
      i--;
      continue;
    }
    const top = approach || z > -64 ? -4.5 : -1;
    const y = top + (floor + 1.53 - top) * rand();
    seeds.set(
      [
        x,
        y,
        z,
        close ? 0.19 + rand() ** 2 * 0.42 : 0.025 + rand() ** 3 * 0.102,
      ],
      4 * i,
    );
  }
  geo.setAttribute('home', new InstancedBufferAttribute(seeds, 4));
  geo.instanceCount = count;
  return geo;
}

export function GlowJellies({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const { fish } = usePreset();
  const crowds = useMemo(
    () => [
      swarm(false, Math.floor(fish * 0.86)),
      swarm(true, Math.floor(fish / 24)),
    ],
    [fish],
  );
  const uniforms = useMemo(
    () => ({
      clock: { value: 0 },
      uPulse: { value: runtime.pulse },
      person: { value: runtime.playerPosition },
    }),
    [runtime],
  );
  useFrame(({ camera }) => {
    group.current!.visible =
      runtime.underwater &&
      Math.abs(camera.position.x - 36) < 38 &&
      Math.abs(camera.position.z + 63) < 47;
    uniforms.clock.value = runtime.time;
  });
  return (
    <group ref={group}>
      {crowds.map((geo, i) => (
        <mesh key={i} geometry={geo} frustumCulled={false} renderOrder={5 + i}>
          <shaderMaterial
            transparent
            depthWrite={false}
            side={DoubleSide}
            forceSinglePass
            args={[{ uniforms }]}
            vertexShader={`
      ${pulseShader}
      attribute vec4 home;
      uniform float clock;
      uniform vec3 person;
      varying vec3 pigment;
      varying float strength;
      void main(){
        float id=float(gl_InstanceID);
        float phase=clock*(1.65+.43*cos(id))+id*4.29;
        float pulse=sin(phase);
        vec3 p=position;
        float arm=smoothstep(.15,.55,-p.y);
        p.xz*=1.+.17*sin(phase-1.6*p.y);
        p.y*=1.-pulse*.125;
        p.x+=arm*.29*sin(phase+p.y*2.);
        vec3 centre=home.xyz+vec3(.39*cos(id+clock*.5),.43*sin(id*3.+clock*.44)+pulse*.11,.34*sin(clock*.46-id));
        vec3 away=centre-person;
        centre+=away*(1.-smoothstep(.2,2.4,length(away)));
        vec4 mv=viewMatrix*vec4(centre+home.w*p,1.);
        gl_Position=projectionMatrix*mv;
        float rim=1.-abs(dot(normalMatrix*normal,normalize(mv.xyz)));
        float veins=pow(abs(cos(6.*atan(p.z,p.x+.00001))),12.);
        float lip=1.-smoothstep(.018,.11,abs(position.y+.23));
        float surge=bloomAt(centre,clock);
        float hue=.5+.5*cos(id*1.89+home.z*.19);
        vec3 tint=mix(vec3(.006,.84,1.8),vec3(.67,.14,1.64),hue);
        pigment=(tint+vec3(.11,.18,.27)*(veins+rim+lip)+vec3(.04,1.3,1.1)*surge)*(1.+pulse*.24);
        strength=(.102+.43*rim*rim+.21*veins+.38*lip+arm*.22+.28*surge)
          *smoothstep(1.45,3.8,-(viewMatrix*vec4(centre,1.)).z)*(1.-smoothstep(6.,22.,length(mv.xyz)));
      }`}
            fragmentShader={`
      varying vec3 pigment;
      varying float strength;
      void main(){
        gl_FragColor=vec4(pigment,strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}
          />
        </mesh>
      ))}
    </group>
  );
}
