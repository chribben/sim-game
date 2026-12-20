import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, Color, Fog, Group, Mesh, Points, Vector3 } from 'three';
import { TideDial } from './TideDial';
import { Marigold } from './Marigold';
import { Reef } from './Reef';
import { waterLight } from './underwaterLight';
import { BaitBall } from './BaitBall';
import { Mantas } from './Mantas';
import { Jellyfish } from './Jellyfish';
import type { GameRuntime } from '../runtime';

const vertex = /* glsl */ `
  varying vec3 world;
  void main(){
    world = (modelMatrix * vec4(position,1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  }`;

const water = /* glsl */ `
  varying vec3 world;
  ${waterLight}
  void main(){
    gl_FragColor=vec4(oceanLight(normalize(world-cameraPosition)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function Below({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const dome = useRef<Mesh>(null);

  const bubbles = useRef<Points>(null);
  const uniforms = useMemo(
    () => ({
      t: { value: 0 },
      night: { value: 0 },
      sunlight: { value: runtime.light.direction },
      whale: { value: runtime.whaleProfile },
    }),
    [runtime],
  );
  const fog = useMemo(() => new Fog(new Color('#09677c'), 4, 29), []);
  const air = useRef<Fog | null>(null);
  const trail = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        position: new Vector3(),
        age: i / 35,
      })),
    [],
  );
  const breath = useMemo(
    () =>
      Array.from({ length: 34 }, () => ({
        origin: new Vector3(),
        start: -100,
      })),
    [],
  );
  const positions = useMemo(
    () => new Float32Array((trail.length + breath.length) * 3),
    [trail, breath],
  );
  useFrame(({ camera, scene }, dt) => {
    if (!air.current && scene.fog instanceof Fog) air.current = scene.fog;
    scene.fog = runtime.underwater ? fog : air.current;
    group.current!.visible = runtime.underwater;
    if (!runtime.underwater) {
      for (const bubble of trail) bubble.position.copy(runtime.playerPosition);
      for (const bubble of breath) bubble.start = -100;
      return;
    }
    uniforms.t.value = runtime.time;
    dome.current!.position.copy(camera.position);
    uniforms.night.value = runtime.light.night;
    fog.color
      .set('#09677c')
      .multiplyScalar(
        (1 - 0.88 * runtime.light.night) *
          Math.exp(Math.min(0, camera.position.y) * 0.041),
      );
    const step = Math.min(dt, 0.05);
    trail.forEach((bubble, i) => {
      bubble.age += step;
      const p = bubble.position;
      if (bubble.age >= 2) {
        bubble.age -= 2;
        p.copy(runtime.playerPosition);
        p.x += Math.sin(i * 42) * 0.16 - Math.sin(runtime.playerYaw) * 0.56;
        p.z -= Math.cos(runtime.playerYaw) * 0.56;
      }
      p.y += step * (0.56 + 0.36 * Math.sin(i));
      p.x += step * 0.15 * Math.sin(i + runtime.time * 4);
      p.toArray(positions, i * 3);
    });
    // A soft pulse of fine bubbles leaves the swimmer's mouth on each
    // exhalation. The larger wake bubbles keep rising independently.
    const pulse = runtime.time % 3.8;
    breath.forEach((bubble, i) => {
      const onset = pulse - i * 0.024;
      const j = 3 * (i + trail.length),
        p = bubble.origin;
      if (onset >= 0 && onset < step && runtime.depth > 0.7) {
        p.copy(runtime.playerPosition);
        p.x -= Math.sin(runtime.playerYaw) * 0.81;
        p.z -= Math.cos(runtime.playerYaw) * 0.81;
        bubble.start = runtime.time - onset;
      }
      const age = runtime.time - bubble.start;
      if (age > 2.66) {
        positions[j + 1] = -100;
        return;
      }
      positions[j] = p.x + Math.sin(i * 2.35 + age * 3) * (0.06 + age * 0.058);
      positions[j + 1] = p.y + 0.035 + age * (0.85 + 0.22 * Math.cos(i));
      positions[j + 2] =
        p.z + Math.cos(i * 5.91 + age * 2) * (0.05 + age * 0.067);
    });
    bubbles.current!.geometry.attributes.position.needsUpdate = true;
  }, -50);
  return (
    <group ref={group}>
      <mesh ref={dome}>
        <sphereGeometry args={[45, 48, 32]} />
        <shaderMaterial
          side={BackSide}
          vertexShader={vertex}
          fragmentShader={water}
          args={[{ uniforms }]}
        />
      </mesh>
      <Reef runtime={runtime} uniforms={uniforms} />
      <TideDial runtime={runtime} />
      <Marigold uniforms={uniforms} />
      <BaitBall runtime={runtime} />
      <Mantas runtime={runtime} />
      <Jellyfish runtime={runtime} />
      <points ref={bubbles} frustumCulled={false} renderOrder={12}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader={`
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp((gl_VertexID>=70?.44:1.)*(14.+10.*sin(float(gl_VertexID)))/-p.z,1.,16.);
        }`}
          fragmentShader={`
        void main(){
          float r=length(gl_PointCoord-.5)*2.;
          if(r>1.) discard;
          gl_FragColor=vec4(.8,1.,1.,.07+.52*pow(r,4.));
        }`}
        />
      </points>
    </group>
  );
}
