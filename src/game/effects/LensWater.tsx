import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  FramebufferTexture,
  InstancedMesh,
  LinearFilter,
  Vector2,
} from 'three';
import type { GameRuntime } from '../runtime';
import { useGameStore } from '../../state/gameStore';

// Copy the already lit, tone-mapped view only on the short transition out
// of the water. Small quads refract their actual background on the lens.
export function LensWater({ runtime }: { runtime: GameRuntime }) {
  const mesh = useRef<InstancedMesh>(null);
  const state = useRef({
    start: -1,
    submerged: false,
    since: -10,
    camera: useGameStore.getState().camera,
    subject: -1,
  });
  const uniforms = useMemo(
    () => ({
      sceneColor: { value: new FramebufferTexture(1, 1) },
      resolution: { value: new Vector2() },
      elapsed: { value: 0 },
      seed: { value: 0 },
      night: { value: 0 },
    }),
    [],
  );
  useEffect(
    () => () => {
      uniforms.sceneColor.value.dispose();
    },
    [uniforms],
  );

  useFrame(({ gl }) => {
    const lens = state.current;
    const { camera, subject, photo } = useGameStore.getState();
    if (
      lens.start !== runtime.encounterStart ||
      camera !== lens.camera ||
      subject !== lens.subject
    ) {
      lens.camera = camera;
      lens.subject = subject;
      lens.start = runtime.encounterStart;
      lens.submerged = false;
      lens.since = -10;
    }
    if (lens.submerged && !runtime.underwater) lens.since = runtime.time;
    lens.submerged = runtime.underwater;
    const age = runtime.time - lens.since;
    mesh.current!.visible =
      !photo && !runtime.underwater && age >= 0 && age < 2.6;
    if (!mesh.current!.visible) return;
    const size = gl.getDrawingBufferSize(uniforms.resolution.value);
    const texture = uniforms.sceneColor.value;
    if (texture.image.width !== size.x || texture.image.height !== size.y) {
      texture.dispose();
      const frame = new FramebufferTexture(size.x, size.y);
      frame.minFilter = frame.magFilter = LinearFilter;
      uniforms.sceneColor.value = frame;
    }
    uniforms.elapsed.value = age;
    uniforms.seed.value = lens.since;
    uniforms.night.value = runtime.light.night;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, 52]}
      renderOrder={100}
      frustumCulled={false}
      onBeforeRender={(renderer) =>
        renderer.copyFramebufferToTexture(uniforms.sceneColor.value)
      }
    >
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        args={[{ uniforms }]}
        transparent
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        vertexShader={`
      uniform vec2 resolution;
      uniform float elapsed,seed;
      varying vec2 offset;
      varying float strength,distortion;
      float rnd(float n){return fract(sin(n*1.711+seed)*4318.82);}
      void main(){
        float id=float(gl_InstanceID);
        float size=rnd(id+313.);
        float radius=.003+.017*size*size;
        vec2 centre=vec2(rnd(id),rnd(id+73.));
        float drop=max(0.,elapsed-rnd(id+73.)*.33);
        centre.y-=drop*drop*(.05+.24*size);
        centre.x+=.004*sin(drop*8.+id);
        float clear=smoothstep(.04,.31,length(centre-vec2(.5,.46)));
        strength=(1.-smoothstep(.16,1.3+1.3*size,elapsed))*(.3+.7*clear);
        offset=position.xy;
        distortion=radius;
        vec2 scale=vec2(resolution.y/resolution.x,1.+min(.74,drop*size*.76));
        gl_Position=vec4((centre+offset*radius*scale)*2.-1.,0.,1.);
      }`}
        fragmentShader={`
      uniform sampler2D sceneColor;
      uniform vec2 resolution;
      uniform float night;
      varying vec2 offset;
      varying float strength,distortion;
      void main(){
        vec2 p=offset;
        p.x*=1.+p.y*.19;
        float r=length(p);
        if(r>=1.)discard;
        vec2 uv=gl_FragCoord.xy/resolution;
        vec2 bend=p*distortion*vec2(resolution.y/resolution.x,1.)*(2.5+.68*r);
        vec3 c=texture2D(sceneColor,clamp(uv-bend,.001,.999)).rgb;
        float sparkle=exp(-92.*dot(p-vec2(-.39,.51),p-vec2(-.39,.51)));
        c*=1.-.33*smoothstep(.5,.95,r);
        c+=(.57*sparkle+.23*pow(r,6.))*(1.-.64*night);
        gl_FragColor=vec4(c,(1.-smoothstep(.74,1.,r))*.84*strength);
      }`}
      />
    </instancedMesh>
  );
}
