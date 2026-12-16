import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Points } from 'three';
import type { GameRuntime } from '../runtime';
import { shore } from './coast';

// Small groups amongst the flower heads. Flashes share a loose rhythm
// within each group. Each insect still has an independent flight path.
function meadow() {
  const anchors: number[] = [];
  for (let i = 0; i < 180; i++) {
    const patch = Math.floor(i / 9);
    const x = (patch % 2 === 0 ? -1 : 1) * (1.55 + 1.26 * Math.sin(i * 42.1));
    const z = -102 - patch * 0.94 + 0.75 * Math.cos(4.5 * i);
    anchors.push(x, shore(x, z) + 1.35 + 0.73 * Math.sin(i * 1.72), z);
  }
  return new Float32Array(anchors);
}

export function Fireflies({ runtime }: { runtime: GameRuntime }) {
  const lights = useRef<Points>(null);
  const position = useMemo(meadow, []);
  const uniforms = useMemo(
    () => ({
      clock: { value: 0 },
      glow: { value: 0 },
      person: { value: runtime.playerPosition },
    }),
    [runtime],
  );
  useFrame(({ camera }) => {
    const glow = runtime.light.night * (1 - runtime.weather.rain);
    lights.current!.visible =
      glow > 0.01 &&
      !runtime.underwater &&
      Math.hypot(camera.position.x, camera.position.z + 111) < 41;
    uniforms.clock.value = runtime.time;
    uniforms.glow.value = glow;
  });
  return (
    <points ref={lights} frustumCulled={false} renderOrder={12}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[position, 3]} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        args={[{ uniforms }]}
        vertexShader={`
      uniform float clock,glow;
      uniform vec3 person;
      varying float flash;
      void main(){
        float id=float(gl_VertexID);
        float a=id*8.46+clock*(.65+.25*sin(id));
        vec3 p=position+vec3(.69*sin(a),.27*cos(2.7*a)+.14*sin(4.1*a),.56*cos(a*1.36));
        vec3 delta=p-person;
        float startle=1.-smoothstep(.42,2.1,length(delta));
        p+=startle*vec3(delta.x*.84,.98,delta.z*.84);
        vec4 v=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        float cycle=clock*2.85+floor(id/9.)*41.7+sin(id*91.3)*1.46;
        flash=glow*(.052+pow(.5+.5*cos(cycle),4.))*
          smoothstep(.5,2.,-v.z)*(1.-smoothstep(12.,29.,-v.z));
        gl_PointSize=clamp((124.+flash*116.)/max(.1,-v.z),2.,62.);
      }`}
        fragmentShader={`
      varying float flash;
      void main(){
        float r=2.*length(gl_PointCoord-.5);
        float glow=.41*exp(-r*4.6)+1.6*exp(-175.*r*r);
        gl_FragColor=vec4(vec3(1.,.88,.21),glow*flash*(1.-smoothstep(.65,1.,r)));
      }`}
      />
    </points>
  );
}
