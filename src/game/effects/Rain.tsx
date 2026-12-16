import { caveLight } from '../environment/grotto';
import { usePreset } from '../quality';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { LineSegments } from 'three';
import type { GameRuntime } from '../runtime';

export function Rain({ runtime }: { runtime: GameRuntime }) {
  const { rain } = usePreset();
  const ref = useRef<LineSegments>(null);
  const { uniforms, positions } = useMemo(() => {
    const positions = new Float32Array(rain * 6);
    // Both vertices of a streak share one position, phase and wind vector.
    for (let i = 0; i < positions.length; i += 6) {
      for (let k = 0; k < 3; k++)
        positions[i + k] = positions[i + k + 3] = Math.random();
    }
    return {
      positions,
      uniforms: {
        t: { value: 0 },
        gust: { value: 0 },
        rain: { value: 0 },
        night: { value: 0 },
      },
    };
  }, [rain]);
  useFrame(({ camera }) => {
    const { rain, gust } = runtime.weather;
    ref.current!.visible =
      rain > 0.01 &&
      !runtime.underwater &&
      caveLight(camera.position.x, camera.position.z) < 0.42;
    uniforms.t.value = runtime.time;
    uniforms.night.value = runtime.light.night;
    uniforms.rain.value = rain;
    uniforms.gust.value = gust;
  });
  return (
    <lineSegments ref={ref} frustumCulled={false} renderOrder={17}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        args={[{ uniforms }]}
        vertexShader={`
    uniform float t,gust,rain,night;
    varying float alpha;
    void main(){
      float top=mod(float(gl_VertexID),2.);
      float y=fract(position.y-t*(1.16+.42*position.x))*11.-1.;
      y+=top*(.1+.21*position.z);
      vec2 offset=position.xz*26.+vec2(.26,.06)*t*11.-y*vec2(.13+gust*.29,.05);
      vec2 xz=mod(offset-cameraPosition.xz+13.,26.)-13.;
      vec3 p=vec3(xz.x+cameraPosition.x,y,xz.y+cameraPosition.z);
      float roof=(1.-smoothstep(6.,10.,abs(p.x)))*(1.-smoothstep(6.,11.,abs(p.z+68.)));
      alpha=rain*(.39-.32*top)*(1.-smoothstep(6.,13.,length(xz)))*smoothstep(.06,.68,y)*(1.-night*.5)*(1.-roof);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`}
        fragmentShader={`
      varying float alpha;
      void main(){gl_FragColor=vec4(.8,.92,1.,alpha);}
    `}
      />
    </lineSegments>
  );
}
