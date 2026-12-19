import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { MathUtils, Points } from 'three';
import type { GameRuntime } from '../runtime';
import {
  channelDepth,
  channelX,
  mouthZ,
  ringRadius,
  rings,
  runLength,
} from '../ocean/current';
import { BREAK_X } from '../ocean/surfBreak';

const bubbles = 2600,
  beads = 720;
const { sin } = Math;
const random = (i: number) =>
  MathUtils.euclideanModulo(sin(i * 47.57) * 17423.37, 1);

// Silver filaments follow the current. Gold bubble vortices mark optional
// boosts, breaking into a shower of droplets as the swimmer passes through.
export function CurrentStream({ runtime }: { runtime: GameRuntime }) {
  const mesh = useRef<Points>(null);
  // Static seeds for stream particles and world-space centres for ring beads.
  const { positions, radii, uniforms } = useMemo(() => {
    const count = bubbles + beads * rings.length;
    const positions = new Float32Array(count * 3);
    const radii = new Float32Array(count);
    for (let i = 0; i < bubbles; i++) {
      positions[3 * i] = random(i + 1) * (runLength + 6);
      positions[3 * i + 1] = 5.6 + random(i + 11) * 3;
      positions[3 * i + 2] = ((i % 7) * 2 * Math.PI) / 7 + 0.23 * random(i + 21);
      radii[i] = 1.9 + random(i + 81) ** 2 * 1.45;
    }
    rings.forEach((ring, index) => {
      const centre = [channelX(ring.s) + ring.side, -channelDepth(ring.s), mouthZ - ring.s];
      for (let j = 0; j < beads; j++) {
        const i = bubbles + index * beads + j;
        positions.set(centre, i * 3);
        radii[i] = 0.063 + 0.043 * sin(j * 91.2) + (j % 5 === 0 ? 0.32 : 0);
      }
    });
    const uniforms = {
      pixels: { value: 0 },
      t: { value: 0 },
      lastRing: { value: -1 },
      burst: { value: 0 },
    };
    return { positions, radii, uniforms };
  }, []);
  useFrame(({ camera, size, viewport }) => {
    const cloud = mesh.current!;
    const eye = camera.position;
    cloud.visible =
      runtime.underwater &&
      eye.z > mouthZ - runLength - 36 &&
      eye.z < mouthZ + 40 &&
      Math.abs(eye.x - BREAK_X) < 40;
    if (!cloud.visible) return;
    const time = runtime.time,
      flow = runtime.current;
    uniforms.pixels.value = size.height * viewport.dpr;
    uniforms.t.value = time;
    uniforms.lastRing.value = flow.lastRing;
    const age = time - flow.lastHit;
    uniforms.burst.value = age >= 0 && age < 1 ? age : 0;
  });
  return (
    <points ref={mesh} frustumCulled={false} renderOrder={11}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-radiusSeed" args={[radii, 1]} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        args={[{ uniforms }]}
        vertexShader={`
        uniform float t,pixels,lastRing,burst;
        attribute float radiusSeed;
        varying float alpha,gold,spark;
        void main(){
          float i=float(gl_VertexID);
          gold=step(${bubbles}.,i);
          float seed=fract(i*.31783);
          spark=.5+.5*sin(i*38.+t*4.);
          vec3 p=position;
          if (gold < .5) {
            float s=mod(position.x+t*position.y,${runLength + 6}.0)-3.;
            float lift=max(0.,s-${runLength}.0);
            float a=position.z+s*.14-t*.85+lift*.28;
            // Match channelX and channelDepth in ocean/current.ts.
            float x=${BREAK_X}.0+4.2*sin(s*.111)*smoothstep(0.,18.,s)*(1.-smoothstep(84.,108.,s));
            float depth=7.1+1.05*sin(s*.135)-1.4*smoothstep(99.,110.,s);
            p=vec3(x+cos(a)*radiusSeed,-depth+sin(a)*radiusSeed*.73+lift*1.65,${mouthZ}.0-s);
          } else {
            float bead=i-${bubbles}.0;
            float j=mod(bead,${beads}.0);
            float hit=floor(bead/${beads}.0)==lastRing ? burst : 0.;
            float a=j*2.39996+t*.76;
            float swirl=a*4.+t*1.95+mod(j,3.)*2.094;
            float r=${ringRadius}+radiusSeed*cos(swirl)+.032*sin(7.*a+t*3.)+hit*(2.+sin(j*3.));
            p+=vec3(r*cos(a),r*sin(a)+hit*hit,radiusSeed*sin(swirl)+hit*(2.*cos(j*71.)-4.));
          }
          vec4 mv=viewMatrix*vec4(p,1.);
          float d=length(mv.xyz);
          alpha=(1.-smoothstep(14.,29.,d))*smoothstep(.75,2.,d)*(1.-smoothstep(-2.,-.8,p.y));
          gl_Position=projectionMatrix*mv;
          float width=mix(.023,.087,seed*seed)*(1.+gold*1.17);
          gl_PointSize=clamp(width*pixels/max(.1,-mv.z),1.2,46.);
        }`}
        fragmentShader={`
        varying float alpha,gold,spark;
        void main(){
          vec2 uv=gl_PointCoord-.5;
          float radius=length(uv);
          float rim=1.-smoothstep(.01,.105,abs(radius-.31));
          float glint=1.-smoothstep(.02,.15,length(uv+vec2(.13,.21)));
          float mist=exp(-radius*radius*14.);
          float density=.36*rim+glint+mist*(.21+gold*.54);
          vec3 tone=mix(vec3(.58,.94,1.),vec3(1.,.61+.28*spark,.13),gold);
          gl_FragColor=vec4(mix(tone,vec3(1.),glint+.2*spark),alpha*density*(.58+.42*spark));
        }`}
      />
    </points>
  );
}
