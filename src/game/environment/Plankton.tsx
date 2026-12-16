import { usePreset } from '../quality';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Points, Vector3 } from 'three';
import type { GameRuntime } from '../runtime';

// Slowly moving motes reveal the current and give the swimmer a sense of
// speed. At night, disturbed plankton flare blue around the moving limbs.
export function Plankton({ runtime }: { runtime: GameRuntime }) {
  const { plankton } = usePreset();
  const cloud = useRef<Points>(null);
  const positions = useMemo(() => {
    const coords = new Float32Array(plankton * 3);
    for (let i = 0; i < coords.length; i++) {
      const n = Math.sin(i * 31.737) * 438.132;
      coords[i] = (n - Math.floor(n)) * 20;
    }
    return coords;
  }, [plankton]);
  const uniforms = useMemo(
    () => ({
      origin: { value: new Vector3() },
      time: { value: 0 },
      night: { value: 0 },
      speed: { value: 0 },
    }),
    [],
  );
  useFrame(() => {
    // The ocean shader handles surface glints. Keep the 3D cloud below
    // the waterline in open water, including when walking on land.
    cloud.current!.visible = runtime.underwater || runtime.cave > 0.1;
    uniforms.origin.value.copy(runtime.playerPosition);
    uniforms.time.value = runtime.time;
    uniforms.night.value = Math.max(runtime.light.night, runtime.cave * 1.24);
    uniforms.speed.value = Math.min(
      1,
      Math.hypot(runtime.playerSpeed, runtime.playerVelocity.y) * 0.45,
    );
  });
  return (
    <points ref={cloud} frustumCulled={false} renderOrder={13}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
        args={[{ uniforms }]}
        vertexShader={`
      uniform vec3 origin;
      uniform float time,night,speed;
      varying vec3 tint;
      void main(){
        float id=float(gl_VertexID);
        float span=id<540.?3.7:20.;
        vec3 flow=vec3(.09,.044,.024)*time+.13*sin(position.zxy+time*.72);
        vec3 local=mod(position+flow-origin,span)-span*.5;
        float r=length(local);
        vec3 world=origin+local;
        vec4 mv=viewMatrix*vec4(world,1.);
        gl_Position=projectionMatrix*mv;
        float activity=.25+.75*speed;
        float flash=activity*night*(.66+.34*sin(id+time*5.));
        float fade=(1.-smoothstep(.26*span,.5*span,r))*smoothstep(.5,2.,-mv.z);
        if(id<540.) {
          fade*=1.-smoothstep(.04,.44,abs(local.y));
          tint=vec3(.04,1.3,2.1)*flash*fade;
        }else{
          fade*=1.-smoothstep(-1.,0.,world.y);
          tint=vec3(.49,.85,1.)*fade*(.2+.67*flash);
        }
        gl_PointSize=clamp((8.+flash*34.)/max(-mv.z,.1),1.,12.);
      }`}
        fragmentShader={`
      varying vec3 tint;
      void main(){
        float d=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(tint,exp(-d*d*39.)+.16*exp(-d*d*12.));
      }`}
      />
    </points>
  );
}
