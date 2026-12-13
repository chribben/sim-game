import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { InstancedMesh, Object3D, Vector4 } from 'three';
import type { GameRuntime } from '../runtime';
import { shore } from '../environment/coast';
import { createOceanSample, sampleOcean } from '../ocean/waves';

const count = 44;
export function Footprints({ runtime: r }: { runtime: GameRuntime }) {
  const ref = useRef<InstancedMesh>(null);
  const marks = useMemo(
    () => ({
      list: Array.from({ length: count }, () => new Vector4(0, 0, 0, -100)),
      pose: new Object3D(),
      sample: createOceanSample(),
      sides: new Float32Array(count),
      index: 0,
      step: 0,
      start: -1,
    }),
    [],
  );
  useFrame(() => {
    const m = marks,
      foot = r.landing;
    if (m.start !== r.encounterStart) {
      m.list.forEach((v) => (v.w = -100));
      m.index = m.step = 0;
      m.start = r.encounterStart;
    }
    const phase = Math.floor((foot.stride + 0.12) / Math.PI);
    if (
      phase !== m.step &&
      foot.upright > 0.8 &&
      !foot.flight &&
      r.playerSpeed > 0.2
    ) {
      const side = phase % 2 ? -1 : 1,
        a = r.playerYaw;
      const x =
        r.playerPosition.x + Math.cos(a) * 0.12 * side - Math.sin(a) * 0.28;
      const z =
        r.playerPosition.z - Math.sin(a) * 0.12 * side - Math.cos(a) * 0.28;
      const h = shore(x, z);
      if (h < 0.24) r.swells.emit('sip', x, z, a, r.time);
      if (h >= -0.55 && h < 2.1) {
        const idx = m.index++ % count;
        m.list[idx].set(x, z, a, r.time);
        m.sides[idx] = side;
      }
    }
    m.step = phase;
    let active = 0;
    m.list.forEach((v, index) => {
      const age = r.time - v.w;
      if (age > 27) return;
      const x = v.x,
        z = v.y;
      const y = shore(x, z);
      if (
        age > 0.6 &&
        sampleOcean(x, z, r.time, r.waveScale, m.sample).height > y + 0.06
      ) {
        v.w = -100;
        return;
      }
      const p = m.pose;
      p.position.set(x, y + 0.014, z);
      p.rotation.set(
        -Math.atan2(shore(x, z + 0.075) - shore(x, z - 0.075), 0.15),
        v.z,
        Math.atan2(shore(x + 0.075, z) - shore(x - 0.075, z), 0.15),
        'ZXY',
      );
      // The local Y axis is perpendicular to the decal, so it can carry
      // the foot side and fading strength without distorting its silhouette.
      p.scale.set(
        1,
        1 + m.sides[index] * Math.min(1, (27 - age) * 0.24) * 0.8,
        1,
      );
      p.updateMatrix();
      ref.current!.setMatrixAt(active++, p.matrix);
    });
    ref.current!.count = active;
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, count]}
      frustumCulled={false}
      renderOrder={8}
    >
      <planeGeometry args={[0.21, 0.354]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        vertexShader={`
    varying vec2 p; varying float fade;
    void main(){p=uv*2.-1.;
      float side=length(instanceMatrix[1].xyz)-1.;
      p.x*=sign(side);
      fade=abs(side);
      vec3 q=vec3(position.x,0.,-position.y);
      gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(q,1.);}
   `}
        fragmentShader={`
    varying vec2 p; varying float fade;
    void main(){
      float d=min(length((p-vec2(0.,-.48))*vec2(2.6,3.35)),length((p-vec2(0.,.26))*vec2(1.86,2.52)));
      d=min(d,length((p-vec2(.13,-.09))*vec2(3.43,2.25)));
      for(int i=0;i<5;i++){
        float x=(float(i)-2.)*.205;
        d=min(d,length((p-vec2(x,.715-.55*x*x-.13*x))*vec2(9.7,10.))*(1.+x*.59));
      }
      d+=.14*(fract(sin(dot(floor(p*61.),vec2(98.4,13.2)))*4273.)-.5);
      float edge=smoothstep(.64,1.05,d);
      gl_FragColor=vec4(mix(vec3(.24,.149,.061),vec3(.99,.88,.68),edge),.46*fade*(1.-smoothstep(.76,1.42,d)));
    }`}
      />
    </instancedMesh>
  );
}
