import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Points } from 'three';
import type { GameRuntime } from '../runtime';
export function Drips({ runtime: r }: { runtime: GameRuntime }) {
  const ref = useRef<Points>(null);
  const { uniforms, seed } = useMemo(
    () => ({
      uniforms: {
        clock: { value: 0 },
        yaw: { value: 0 },
        wet: { value: 0 },
        stride: { value: 0 },
      },
      seed: Float32Array.from({ length: 240 }, () => Math.random()),
    }),
    [],
  );
  useFrame(() => {
    const l = r.landing;
    const m = ref.current!;
    m.visible = l.upright > 0.8 && l.wet > 0.15 && !l.flight && !r.underwater;
    m.position.copy(r.playerPosition);
    uniforms.clock.value = r.time;
    uniforms.yaw.value = r.playerYaw;
    uniforms.wet.value = l.wet;
    uniforms.stride.value = l.stride;
  });
  return (
    <points ref={ref} frustumCulled={false} renderOrder={12}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[seed, 3]} />
      </bufferGeometry>
      <shaderMaterial
        args={[{ uniforms }]}
        transparent
        depthWrite={false}
        vertexShader={`
    uniform float clock,yaw,wet,stride;
    varying float alpha;
    void main(){
     float phase=fract(clock*(1.01+position.z)+position.y);
     float side=sign(position.x-.5);
     float arm=step(.51,position.z);
     vec3 q=vec3(side*(.21+.088*arm),.49-.74*arm-1.42*phase*phase,.12+.12*position.x+arm*side*.17*cos(stride-1.8*phase)+phase*.17);
     q.xz=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*q.xz;
     vec4 v=modelViewMatrix*vec4(q,1.);
     alpha=step(position.y,wet*.46)*(1.-phase)*.71;
     gl_Position=projectionMatrix*v;gl_PointSize=clamp(10./-v.z,1.,4.);
    }`}
        fragmentShader={`varying float alpha;void main(){gl_FragColor=vec4(.74,.93,1.,alpha*(1.-smoothstep(.29,.5,length(gl_PointCoord-.5))));}`}
      />
    </points>
  );
}
