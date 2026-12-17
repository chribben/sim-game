import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Points } from 'three';
import type { GameRuntime } from '../runtime';

// A short-lived heart of pearlescent bubbles. Leave it at the greeting
// position and let individual bubbles drift apart as they rise.
export function PipBubbles({ runtime }: { runtime: GameRuntime }) {
  const ref = useRef<Points>(null);
  const { coords, uniforms } = useMemo(() => {
    const coords = new Float32Array(220 * 3);
    for (let i = 0; i < 220; i++) {
      const a = (i / 220) * Math.PI * 2;
      coords[i * 3] = Math.sin(a) ** 3;
      coords[i * 3 + 1] =
        (13 * Math.cos(a) -
          5 * Math.cos(a * 2) -
          2 * Math.cos(a * 3) -
          Math.cos(a * 4)) /
        16;
      coords[i * 3 + 2] = 0.12 * Math.sin(i * 13.8);
    }
    return { coords, uniforms: { age: { value: 0 }, pixels: { value: 0 } } };
  }, []);
  useFrame(({ camera, viewport, size }) => {
    const { pip, time } = runtime;
    const cloud = ref.current!;
    const age = time - pip.celebrate;
    cloud.visible = age < 2.25 && !pip.racing && pip.mode !== 'away';
    if (!cloud.visible) return;
    uniforms.age.value = age;
    uniforms.pixels.value = size.height * viewport.dpr;
    cloud.position.copy(pip.gift);
    cloud.rotation.y = Math.atan2(
      camera.position.x - pip.gift.x,
      camera.position.z - pip.gift.z,
    );
  }, -32);
  return (
    <points ref={ref} frustumCulled={false} renderOrder={12}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[coords, 3]} />
      </bufferGeometry>
      <shaderMaterial
        args={[{ uniforms }]}
        transparent
        depthWrite={false}
        vertexShader={`
    uniform float age,pixels;
    varying float alpha,seed;
    void main(){
      float i=float(gl_VertexID);
      seed=fract(i*.618034);
      float open=smoothstep(.03,.61,age);
      float drift=smoothstep(1.02,2.4,age);
      vec3 p=position*open*.83;
      p.y+=open*.94+age*(.52+drift*seed*.72);
      p+=vec3(cos(i),sin(i*18.),cos(i*9.))*(.047+drift*.64);
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(pixels*(.039+.11*seed)/max(.1,-mv.z),1.,30.);
      alpha=open*(1.-smoothstep(1.3,2.25,age))*smoothstep(.4,2.,-mv.z);
    }`}
        fragmentShader={`
      varying float alpha,seed;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float rim=1.-smoothstep(.01,.12,abs(length(p)-.34));
        float glare=1.-smoothstep(.025,.16,length(p+vec2(.13,.21)));
        vec3 pearl=mix(vec3(.47,.99,1.),vec3(1.,.75,.65),seed);
        gl_FragColor=vec4(mix(pearl,vec3(1.),glare),alpha*(rim*.84+glare+.26*exp(-dot(p,p)*14.)));
      }`}
      />
    </points>
  );
}
