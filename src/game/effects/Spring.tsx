import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, Group } from 'three';
import type { GameRuntime } from '../runtime';

export function Spring({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const { uniforms, seed } = useMemo(
    () => ({
      uniforms: { clock: { value: 0 }, night: { value: 0 } },
      seed: Float32Array.from({ length: 1800 }, () => Math.random()),
    }),
    [],
  );
  useFrame(({ camera }) => {
    uniforms.clock.value = runtime.time;
    uniforms.night.value = runtime.light.night;
    group.current!.visible =
      !runtime.underwater &&
      camera.position.distanceToSquared(group.current!.position) < 70 ** 2;
  });
  return (
    <group ref={group} position={[-7.7, 0, -109.4]}>
      <mesh renderOrder={13}>
        <planeGeometry args={[1, 1, 86, 44]} />
        <shaderMaterial
          args={[{ uniforms }]}
          side={DoubleSide}
          transparent
          depthWrite={false}
          vertexShader={`
      uniform float clock;
      varying vec2 st;
      void main(){
       st=uv;
       float a=uv.x*2.-1.,t=1.-uv.y;
       float billow=sin(21.*a+sin(54.*a))*.073+sin(49.*a+clock*.93)*.035;
       vec3 p=vec3(a*(1.39+.29*t)+billow*t,7.53-7.98*t*t+billow,
         t*3.06+billow*(.66+2.12*t)+sin(clock*3.-t*8.+a*7.)*.063);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`}
          fragmentShader={`
       varying vec2 st;
       uniform float clock,night;
       float hash(float p){return fract(sin(p*47.39)*14351.6);}
       float noise(float x){return mix(hash(floor(x)),hash(floor(x)+1.),smoothstep(0.,1.,fract(x)));}
       void main(){
        float x=st.x,y=st.y;
        float fall=y+clock*.86;
        float a=noise(x*16.)*.68+noise(x*72.+.7*sin(13.*fall))*.32;
        float froth=noise(52.*fall+23.*a)*.26+noise(x*260.+fall)*.3;
        float rim=smoothstep(.01,.13,min(x,1.-x));
        vec3 c=mix(vec3(.05,.29,.31),vec3(.92,1.,1.),a*.78+froth);
        gl_FragColor=vec4(c*(1.-night*.8),rim*smoothstep(.15,.55,a)*(.48+froth+.25*(1.-y)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
       }`}
        />
      </mesh>
      <points renderOrder={14} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[seed, 3]} />
        </bufferGeometry>
        <shaderMaterial
          args={[{ uniforms }]}
          transparent
          depthWrite={false}
          vertexShader={`
       uniform float clock;
       varying float fade;
       void main(){
        float age=fract(position.z+clock*(.72+position.x*.56));
        vec3 p=vec3((position.x-.5)*(2.64+age*2.7),.12+age*(1.-age)*(position.y*4.4+.3),2.7+age*2.6*position.y);
        vec4 v=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*v;
        float haze=step(.73,position.z);
        gl_PointSize=clamp((37.+haze*930.)/-v.z,1.,130.);
        fade=(1.-age)*(.84-.78*haze);
       }`}
          fragmentShader={`
       uniform float night;
       varying float fade;
       void main(){gl_FragColor=vec4(vec3(.85,.96,1.)*(1.-night*.68),fade*(1.-smoothstep(.01,.5,length(gl_PointCoord-.5))));}
      `}
        />
      </points>
    </group>
  );
}
