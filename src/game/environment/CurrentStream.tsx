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
const { sin, cos } = Math;
const random = (i: number) =>
  MathUtils.euclideanModulo(sin(i * 47.57) * 17423.37, 1);

// Silver filaments follow the current. Gold bubble vortices mark optional
// boosts, breaking into a shower of droplets as the swimmer passes through.
export function CurrentStream({ runtime }: { runtime: GameRuntime }) {
  const mesh = useRef<Points>(null);
  const { positions, uniforms, seeds } = useMemo(
    () => ({
      positions: new Float32Array((bubbles + beads * rings.length) * 3),
      uniforms: { pixels: { value: 0 }, t: { value: 0 } },
      seeds: Array.from({ length: bubbles }, (_, i) => ({
        s: random(i + 1) * (runLength + 6),
        speed: 5.6 + random(i + 11) * 3,
        angle: ((i % 7) * 2 * Math.PI) / 7 + 0.23 * random(i + 21),
        radius: 1.9 + random(i + 81) ** 2 * 1.45,
      })),
    }),
    [],
  );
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
    for (let i = 0; i < bubbles; i++) {
      const b = seeds[i];
      const s = ((b.s + time * b.speed) % (runLength + 6)) - 3;
      const lift = Math.max(0, s - runLength);
      const a = b.angle + s * 0.14 - time * 0.85 + lift * 0.28;
      positions[3 * i] = channelX(s) + cos(a) * b.radius;
      positions[3 * i + 1] =
        -channelDepth(s) + sin(a) * b.radius * 0.73 + lift * 1.65;
      positions[3 * i + 2] = mouthZ - s;
    }
    for (const [index, ring] of rings.entries()) {
      const x = channelX(ring.s) + ring.side,
        y = -channelDepth(ring.s);
      const age = time - flow.lastHit;
      const burst = flow.lastRing === index && age < 1 ? age : 0;
      for (let j = 0; j < beads; j++) {
        const k = (bubbles + beads * index + j) * 3;
        const a = j * 2.39996 + time * 0.76;
        const swirl = a * 4 + time * 1.95 + (j % 3) * 2.094;
        const width =
          0.063 + 0.043 * sin(j * 91.2) + 0.32 * (j % 5 === 0 ? 1 : 0);
        const r =
          ringRadius +
          width * cos(swirl) +
          0.032 * sin(7 * a + time * 3) +
          burst * (2 + sin(j * 3));
        positions[k] = x + r * cos(a);
        positions[k + 1] = y + r * sin(a) + burst * burst;
        positions[k + 2] =
          mouthZ - ring.s + width * sin(swirl) + burst * (2 * cos(j * 71) - 4);
      }
    }
    cloud.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={mesh} frustumCulled={false} renderOrder={11}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        args={[{ uniforms }]}
        vertexShader={`
        uniform float t,pixels;
        varying float alpha,gold,spark;
        void main(){
          float i=float(gl_VertexID);
          gold=step(${bubbles}.,i);
          float seed=fract(i*.31783);
          spark=.5+.5*sin(i*38.+t*4.);
          vec4 mv=viewMatrix*vec4(position,1.);
          float d=length(mv.xyz);
          alpha=(1.-smoothstep(14.,29.,d))*smoothstep(.75,2.,d)*(1.-smoothstep(-2.,-.8,position.y));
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
