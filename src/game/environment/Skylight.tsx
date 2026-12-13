import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, DoubleSide, Mesh } from 'three';
import type { GameRuntime } from '../runtime';

// The slit between the two spans illuminates a narrow strip of mist. The
// surface shader adds the corresponding pool of light beneath the opening.
export function Skylight({ runtime }: { runtime: GameRuntime }) {
  const ref = useRef<Mesh>(null);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, gain: { value: 0 }, day: { value: 0 } }),
    [],
  );
  useFrame(({ camera }) => {
    const d = camera.position.distanceTo(ref.current!.position);
    ref.current!.visible = !runtime.underwater && d < 80;
    uniforms.time.value = runtime.time;
    uniforms.gain.value =
      (1 - runtime.weather.cover * 0.93) *
      (1 - runtime.light.night) *
      Math.min(1, d / 7);
    uniforms.day.value = runtime.light.day;
  });
  return (
    <mesh ref={ref} position={[-0.85, 4.35, -67.3]} renderOrder={11}>
      <planeGeometry args={[7.4, 8.9]} />
      <shaderMaterial
        args={[{ uniforms }]}
        transparent
        depthWrite={false}
        side={DoubleSide}
        blending={AdditiveBlending}
        vertexShader={`
      varying vec2 st;
      void main(){
       st=uv;
       vec3 p=position;
       p.x-=p.y*.32;
       p.z-=p.y*.15;
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`}
        fragmentShader={`
      varying vec2 st;
      uniform float time,gain,day;
      void main(){
       float q=(st.x-.5)*(.76+.22*st.y);
       float pencil=sin(q*71.+.32*sin(time*.78))+sin(q*28.-time*.17)+cos(q*173.);
       float alpha=(1.-smoothstep(.064,.355,abs(q)))*(.115+.026*pencil);
       alpha*=smoothstep(.0,.21,st.y)*(1.-smoothstep(.6,.98,st.y));
       gl_FragColor=vec4(mix(vec3(1.,.64,.31),vec3(.85,1.,1.),day),gain*alpha);
      }`}
      />
    </mesh>
  );
}
