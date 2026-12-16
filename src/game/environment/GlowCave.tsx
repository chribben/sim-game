import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Color, DoubleSide, Group, PointLight } from 'three';
import type { GameRuntime } from '../runtime';
import { Loft } from './geometry';
import { caveEdge, ceiling, falls, pulseShader, clusters } from './grotto';
import { shore } from './coast';
import { GlowJellies } from './GlowJellies';

const { sin, cos } = Math;

function formations() {
  const crystals = new Loft();
  let seed = 84651;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const lights: number[] = [],
    sizes: number[] = [];
  function light(x: number, y: number, z: number, r: number, hue: number) {
    lights.push(x, y, z);
    sizes.push(r, hue);
  }
  const mint = new Color(0.005, 1.14, 1.42),
    violet = new Color(0.45, 0.095, 1.26);
  function geode(x: number, z: number, h: number, hue: number) {
    const base = shore(x, z);
    const tint = mint.clone().lerp(violet, hue);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const len = h * (i === 0 ? 1 : 0.2 + 0.66 * rand());
      const width = len * (0.081 + 0.092 * rand());
      const s = i === 0 ? 0.04 : 0.57 * rand();
      const dx = x + cos(a) * s * h * 0.47,
        dz = z + sin(a) * s * h * 0.47;
      const y = Math.min(shore(dx, dz), base) - 0.19;
      crystals.rings(5, 6, (u, k) => {
        const radius = width * (u === 1 ? 0.01 : 1 - 0.23 * u);
        return [
          [
            dx + cos(a) * u * s * len + radius * cos(k),
            y + u * len,
            dz + sin(a) * u * s * len + radius * sin(k),
          ],
          tint.clone().multiplyScalar(0.06 + u * u * 1.14),
        ];
      });
    }
    light(x, base + h * 0.7, z, h * 1.6, hue);
  }
  // Frame the strand and the passage without blocking the swim line.
  for (const [x, z, h, hue] of clusters) geode(x, z, h, hue);
  for (let i = 0; i < 36; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -43 - rand() * 26;
    geode(36 + side * (2.98 + rand() * 0.63), z, 1 + rand() * 2.2, rand());
  }
  // Pendants taper to a bright tip. Tiny stationary lights follow their
  // contours, with an occasional long string of glowworms beneath them.
  for (let i = 0; i < 970; i++) {
    const x = 23 + 26 * rand(),
      z = -88 + 24 * rand();
    if (caveEdge(x, z) > -1.6) continue;
    const y = ceiling(x, z);
    if (y < 4) continue;
    const h = 0.29 + rand() ** 3 * 2.9,
      w = 0.12 + h * 0.12;
    const hue = rand();
    crystals.rings(5, 6, (u, a) => {
      const r = w * (1 - u) ** 1.35;
      return [
        [
          x + r * cos(a) + 0.11 * u,
          y + 0.49 - u * h + (1 - u) ** 3 * 1.36,
          z + r * sin(a),
        ],
        mint
          .clone()
          .lerp(violet, hue)
          .multiplyScalar(0.028 + u ** 5 * 0.81),
      ];
    });
    for (let j = 0; j < (i % 4 ? 1 : 7); j++) {
      light(x + 0.11, y + 0.49 - h - 0.16 * j, z, 0.073 + rand() * 0.109, hue);
    }
  }
  for (let i = 0; i < 3600; i++) {
    const z = -89 + 48 * rand();
    const x = 36 + (rand() - 0.5) * (z < -63 ? 26 : 9);
    if (caveEdge(x, z) > -1) continue;
    light(
      x,
      shore(x, z) + 0.06 + rand() ** 4 * 0.45,
      z,
      0.057 + rand() * 0.162,
      rand() * 0.65,
    );
  }
  for (const { x, z, width } of falls) light(x, 0.63, z, 4.9 * width, 0);
  // Age and direction of each spray particle are fixed across frames.
  const spray = new Float32Array(2 * 450 * 3);
  for (let i = 0; i < spray.length; i += 3)
    spray.set([rand() * 6.283, rand(), rand()], i);
  return {
    spray,
    stone: crystals.geometry(),
    lights: new Float32Array(lights),
    sizes: new Float32Array(sizes),
  };
}

export function GlowCave({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const lamp = useRef<PointLight>(null);
  const { stone, lights, sizes, spray } = useMemo(formations, []);
  const uniforms = useMemo(
    () => ({
      clock: { value: 0 },
      pixels: { value: 0 },
      below: { value: 0 },
      uPulse: { value: runtime.pulse },
    }),
    [runtime],
  );
  useFrame(({ camera, size, viewport }) => {
    const p = camera.position;
    group.current!.visible = Math.abs(p.x - 36) < 43 && Math.abs(p.z + 69) < 50;
    uniforms.clock.value = runtime.time;
    uniforms.below.value = Number(runtime.underwater);
    uniforms.pixels.value = size.height * viewport.dpr;
    lamp.current!.position.copy(runtime.playerPosition);
    lamp.current!.position.y += 2;
    lamp.current!.intensity = runtime.cave * 5;
  });
  return (
    <>
      <pointLight ref={lamp} color="#59e6ff" distance={7} intensity={0} />
      <group ref={group}>
        <GlowJellies runtime={runtime} />
        <mesh geometry={stone}>
          <shaderMaterial
            vertexColors
            side={DoubleSide}
            args={[{ uniforms }]}
            vertexShader={`
            varying vec3 world,tint;
            void main(){
              world=position;tint=color;
              gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
            }`}
            fragmentShader={`
            ${pulseShader}
            uniform float clock,below;
            varying vec3 world,tint;
            void main(){
              // Deep crystals must not leak into the swimmer's small
              // surface transmission window when the reef floor is culled.
              if(below<.5 && world.y< -1.6)discard;
              vec3 n=normalize(cross(dFdx(world),dFdy(world)));
              vec3 dir=normalize(cameraPosition-world);
              float rim=pow(1.-abs(dot(n,dir)),3.);
              float flare=.5+.5*sin(world.x*3.+world.z+clock*.73);
              vec3 color=tint*(.28+rim+flare*.56+.48*abs(n.y)+bloomAt(world,clock)*2.6);
              color+=vec3(.11,.18,.38)*dot(tint,tint)*.42;
              gl_FragColor=vec4(color,1.);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`}
          />
        </mesh>
        <points renderOrder={12} frustumCulled={false}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[lights, 3]} />
            <bufferAttribute attach="attributes-sizeHue" args={[sizes, 2]} />
          </bufferGeometry>
          <shaderMaterial
            transparent
            blending={AdditiveBlending}
            depthWrite={false}
            args={[{ uniforms }]}
            vertexShader={`
            ${pulseShader}
            uniform float clock,pixels;
            attribute vec2 sizeHue;
            varying vec3 tint;
            varying float haze;
            void main(){
              vec4 mv=viewMatrix*vec4(position,1.);
              gl_Position=projectionMatrix*mv;
              float surge=bloomAt(position,clock);
              haze=step(1.,sizeHue.x);
              gl_PointSize=clamp(pixels*sizeHue.x*(1.+surge*.91)/max(-mv.z,.1),1.,350.);
              tint=mix(vec3(.09,.93,1.),vec3(.63,.24,1.),sizeHue.y);
              tint*=(.73+.27*sin(position.x*2.+position.z+1.6*clock)+surge*2.)*smoothstep(.2,1.6,-mv.z);
            }`}
            fragmentShader={`
            varying vec3 tint;
            varying float haze;
            void main(){
              vec2 p=gl_PointCoord-.5;
              float r=dot(p,p);
              float alpha=mix(exp(-r*36.)+.25*exp(-r*12.),.23*exp(-r*15.),haze);
              gl_FragColor=vec4(tint,alpha);
            }`}
          />
        </points>
        <points frustumCulled={false} renderOrder={13}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[spray, 3]} />
          </bufferGeometry>
          <shaderMaterial
            transparent
            depthWrite={false}
            args={[{ uniforms }]}
            vertexShader={`
              uniform float clock,pixels;
              varying float fade;
              void main(){
                float age=fract(position.z+clock*(.74+.61*position.y));
                float a=position.x;
                vec3 source=gl_VertexID<450?vec3(29.,0.,-78.):vec3(43.5,0.,-73.);
                float width=gl_VertexID<450?1.6:.84;
                vec2 flow=vec2(cos(a),sin(a))*width*(.42+.41*position.y+age*.88);
                float y=.08+age*(1.-age)*(.66+position.z*2.7);
                vec4 mv=viewMatrix*vec4(source+vec3(flow.x,y,flow.y),1.);
                gl_Position=projectionMatrix*mv;
                float mist=step(.73,position.z);
                gl_PointSize=clamp(pixels*(.018+.06*position.z+mist*(.53+age)) / max(.1,-mv.z),1.,118.);
                fade=(1.-age)*(.76-.68*mist)*smoothstep(.32,1.3,-mv.z);
              }`}
            fragmentShader={`
              varying float fade;
              void main(){
                gl_FragColor=vec4(.54,.91,1.,fade*(1.-smoothstep(.015,.5,length(gl_PointCoord-.5))));
              }`}
          />
        </points>
        {falls.map(({ x, z, width }) => (
          <mesh
            key={x}
            position={[x, 0, z]}
            scale={[width, ceiling(x, z) + 1.4, width]}
            renderOrder={11}
          >
            <cylinderGeometry args={[0.53, 1, 1, 48, 38, true]} />
            <shaderMaterial
              transparent
              depthWrite={false}
              side={DoubleSide}
              forceSinglePass
              args={[{ uniforms }]}
              vertexShader={`
            uniform float clock;
            varying vec2 st;
            void main(){
              st=uv;
              vec3 p=position;
              float angle=uv.x*6.283185;
              float flow=clock+uv.y*2.;
              p.xz*=.71+.21*sin(angle*7.+sin(flow))+.13*sin(angle*19.+flow)+.09*sin(angle*37.-flow);
              p.y=.99-(1.-uv.y)*(1.-uv.y)*1.02;
              gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
            }`}
              fragmentShader={`
            uniform float clock;
            varying vec2 st;
            void main(){
              float flow=st.y+clock*.58;
              float a=st.x*6.283185+.015*sin(24.*flow);
              float streak=.5+.2*cos(a*17.)+.17*sin(a*43.+flow*7.)+.18*sin(a*91.-flow*3.);
              float spray=.5+.5*cos(flow*132.+streak*9.);
              float mist=1.-smoothstep(.0,.13,st.y);
              vec3 color=mix(vec3(.006,.17,.42),vec3(.49,1.54,1.72),streak*spray+mist*.6);
              gl_FragColor=vec4(color,.05+.53*streak*streak+.22*mist);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`}
            />
          </mesh>
        ))}
      </group>
    </>
  );
}
