import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, DoubleSide, InstancedMesh, Object3D } from 'three';
import type { GameRuntime } from '../runtime';
import { Loft } from './geometry';
import { bottom } from './terrain';

const { sin, cos, PI } = Math;

function jelly() {
  const shape = new Loft();
  const blue = new Color('#80cdff'),
    rose = new Color('#ffa2eb');
  shape.rings(18, 48, (u, a) => {
    const r = 0.33 * sin(u * 1.83);
    const y = 0.215 * cos(u * 1.83) + 0.013 * sin(16 * a) * u ** 4;
    const tint = blue.clone().lerp(rose, 0.25 + 0.25 * cos(12 * a));
    return [
      [r * cos(a), y, r * sin(a)],
      tint.multiplyScalar(0.45 + 0.48 * cos(12 * a) ** 4 + 0.6 * u ** 8),
    ];
  });
  // Four petal-like organs beneath the clear bell.
  for (let i = 0; i < 4; i++) {
    const angle = (i * PI) / 2;
    shape.rings(16, 6, (u, a) => {
      const r = 0.096 + 0.069 * cos(u * PI * 2);
      const s = 0.044 * sin(u * PI * 2);
      return [
        [
          r * cos(angle) + s * sin(angle) + 0.009 * cos(a),
          0.13 + 0.012 * sin(a),
          r * sin(angle) - s * cos(angle),
        ],
        rose,
      ];
    });
  }
  for (let i = 0; i < 24; i++) {
    const angle = (i * PI) / 12;
    const arm = i % 6 === 0;
    shape.rings(15, 4, (u, a) => {
      const r = arm ? 0.075 + 0.038 * sin(u * 21) : 0.29 - 0.09 * u;
      const w = (arm ? 0.045 : 0.004) * (1 - 0.83 * u);
      const theta = angle + 0.13 * sin(15 * u + angle);
      return [
        [
          r * cos(theta) + w * cos(a),
          -0.039 - u * (0.65 + 0.26 * sin(i * 7)),
          r * sin(theta) + w * sin(a),
        ],
        i % 3 === 0 ? rose : blue,
      ];
    });
  }
  return shape.geometry();
}

export function Jellyfish({ runtime }: { runtime: GameRuntime }) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(jelly, []);
  const pose = useMemo(() => new Object3D(), []);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, night: { value: 0 } }),
    [],
  );
  useFrame(() => {
    const group = mesh.current!;
    group.visible = runtime.underwater && runtime.cave < 0.34;
    if (!group.visible) return;
    const t = runtime.time;
    const p = runtime.playerPosition;
    uniforms.time.value = t;
    uniforms.night.value = runtime.light.night;
    // Wrap at the edge of visibility instead of following the player.
    const wrap = (v: number, centre: number) =>
      v - 36 * Math.round((v - centre) / 36);
    for (let i = 0; i < group.count; i++) {
      const x = wrap(4 + 15 * sin(i * 11.74) + t * 0.114, p.x);
      const z = wrap(-5 + 14 * sin(i * 3.47) + 0.52 * cos(t * 0.31 + i), p.z);
      const y = Math.max(
        bottom(x, z) + 3,
        -4.66 - (i % 9) + 0.64 * sin(t * 0.4 + i) + 0.095 * sin(t * 2.35 + i),
      );
      pose.position.set(x, y, z);
      pose.rotation.set(
        0.21 * cos(i + t * 0.42),
        i * 2.3,
        0.24 * sin(t * 0.52 + i),
      );
      pose.scale.setScalar(0.81 + 0.31 * cos(i * 13.4));
      pose.updateMatrix();
      group.setMatrixAt(i, pose.matrix);
    }
    group.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, 16]}
      frustumCulled={false}
      renderOrder={4}
    >
      <shaderMaterial
        args={[{ uniforms }]}
        transparent
        depthWrite={false}
        vertexColors
        side={DoubleSide}
        forceSinglePass
        vertexShader={`
      uniform float time;
      varying vec3 tint;
      varying float strength;
      void main(){
        float phase=time*2.35+float(gl_InstanceID);
        float pulse=sin(phase-position.y*5.);
        float drag=smoothstep(.04,.9,-position.y);
        vec3 p=position;
        p.xz*=1.+.118*pulse;
        p.y*=1.-.092*pulse;
        p.x+=drag*.147*cos(phase+position.y*4.);
        vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
        vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*normal);
        float rim=1.-abs(dot(n,normalize(mv.xyz)));
        strength=(.25+.64*rim*rim+.26*drag)*(1.-smoothstep(8.,17.,length(mv.xyz)))*smoothstep(.6,2.1,-mv.z);
        tint=color*(.94+.23*pulse);
        gl_Position=projectionMatrix*mv;
      }`}
        fragmentShader={`
      uniform float night;
      varying vec3 tint;
      varying float strength;
      void main(){
        gl_FragColor=vec4(tint*(1.+night*1.6),strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}
      />
    </instancedMesh>
  );
}
