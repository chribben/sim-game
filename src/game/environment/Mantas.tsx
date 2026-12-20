import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, DoubleSide, Mesh } from 'three';
import type { GameRuntime } from '../runtime';
import { Loft, type Point } from './geometry';
import { bottom } from './terrain';
import { waterLight, whaleShadow } from './underwaterLight';

const { sin, cos, abs, PI } = Math;

// Body and both pectoral fins are a single continuous hydrofoil, with
// closed cross sections from the left wingtip to the right wingtip.
function manta() {
  const shape = new Loft();
  const back = new Color('#14283d'),
    chalk = new Color('#c6d9db'),
    edge = new Color('#334758');
  const mouth = new Color('#050d18');
  shape.rings(96, 56, (u, a) => {
    const z = (u - 0.5) * 5.1,
      s = abs(z) / 2.55;
    const chord = (1 - s) ** 0.69;
    const front =
      0.98 - 1.42 * s ** 1.42 + 0.13 * Math.exp(-((s - 0.16) ** 2) * 100);
    const x = front - 2.22 * chord * (0.5 - 0.5 * cos(a));
    const thickness = (0.094 + 0.198 * Math.exp(-s * s * 12)) * chord;
    const y =
      sin(a) * thickness * (0.9 + 0.3 * cos(a)) + 0.036 * chord * cos(a);
    const shoulder = x + 0.96 * abs(z);
    const mark =
      s > 0.127 && s < 0.54 && shoulder > 1.09 && shoulder < 1.38 && x > 0.03;
    const upper = mark ? chalk : back.clone().lerp(edge, 0.26 + 0.36 * cos(a));
    const rim = s > 0.77 || cos(a) < -0.88;
    const lower = rim ? edge : chalk;
    return [[x, y, z], sin(a) > 0.02 ? upper : lower];
  });
  function oval(c: Point, rx: number, ry: number, rz: number, tint: Color) {
    shape.rings(9, 12, (u, a) => [
      [
        c[0] + rx * cos(PI * u),
        c[1] + ry * sin(PI * u) * cos(a),
        c[2] + rz * sin(PI * u) * sin(a),
      ],
      tint,
    ]);
  }
  oval([0.985, 0.022, 0], 0.065, 0.069, 0.323, mouth);
  for (const s of [-1, 1]) {
    oval([0.814, 0.083, s * 0.417], 0.104, 0.064, 0.08, edge);
    oval([0.86, 0.102, s * 0.468], 0.049, 0.046, 0.032, mouth);
    // Rolled cephalic fins frame the open mouth.
    shape.rings(18, 16, (u, a) => {
      const w = 0.137 * (1 - 0.79 * u ** 3);
      return [
        [
          0.73 + 0.74 * u,
          -0.02 - 0.16 * sin(u * 2.7) + w * 0.67 * cos(a),
          s * (0.355 + 0.16 * sin(PI * u) + w * sin(a)),
        ],
        cos(a) > 0.16 ? back : chalk,
      ];
    });
    for (let i = 0; i < 5; i++) {
      const x = 0.52 - i * 0.14;
      oval(
        [x, -0.229 - 0.024 * cos(x * 4), s * 0.32],
        0.022,
        0.026,
        0.172,
        edge,
      );
    }
    for (let i = 0; i < 11; i++) {
      oval(
        [
          -0.18 - 0.27 * sin(i * 11 + s),
          -0.221 + 0.048 * cos(i * 7),
          s * (0.22 + 0.18 * sin(i * 3)),
        ],
        0.036,
        0.025,
        0.03,
        back,
      );
    }
  }
  shape.rings(12, 10, (u, a) => [
    [
      -0.87 - 0.27 * u + 0.26 * (1 - u) * cos(a),
      0.018 + 0.34 * u,
      0.039 * (1 - u) * sin(a),
    ],
    back,
  ]);
  shape.rings(36, 8, (u, a) => {
    const r = 0.056 * (1 - 0.9 * u);
    return [[-0.92 - 2.56 * u, 0.012 + r * sin(a), r * cos(a)], back];
  });
  return shape.geometry();
}

const vertex = /* glsl */ `
  uniform float beat;
  varying vec3 tint;
  varying vec3 world;
  varying vec3 N;
  varying float shade;
  ${whaleShadow}
  void main(){
    vec3 p=position;
    float span=max(abs(p.z)-.39,0.);
    // The tips and trailing edge follow the leading edge with a delay.
    float phase=beat*1.86-span*.71+p.x*.62;
    float angle=(.12+.49*sin(phase))*span*.51;
    p.y+=span*sin(angle);
    p.z+=sign(p.z)*span*(cos(angle)-1.);
    float tail=max(0.,-p.x-1.16);
    p.z+=.074*tail*tail*sin(beat*1.9-tail*1.75);
    p.y-=.036*tail*tail;
    float tilt=sign(position.z)*(angle+span*(.061+.25*sin(phase)-.18*span*cos(phase)));
    vec3 n=normal;
    n.yz=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*n.yz;
    N=normalize(mat3(modelMatrix)*n);
    tint=color;
    world=(modelMatrix*vec4(p,1.)).xyz;
    shade=shadowAt(world);
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const fragment = /* glsl */ `
  ${waterLight}
  varying vec3 world,tint,N;
  varying float shade;
  void main(){
    vec3 view=cameraPosition-world;
    vec3 n=normalize(N)*sign(dot(N,view));
    float light=smoothstep(-.37,.96,n.y);
    float shimmer=caustic(world.xz+world.y*vec2(.38,.47));
    float rim=pow(1.-clamp(dot(normalize(view),n),0.,1.),3.);
    vec3 c=tint*vec3(.69,1.,1.)*(.44+light*(.67+shimmer*1.55));
    c=(c+rim*vec3(.04,.21,.23))*(1.-shade*.72);
    float depth=exp(min(0.,world.y+7.)*.058);
    float d=length(view);
    c=mix(c,vec3(.004,.124,.17),smoothstep(2.,24.,d));
    c*=depth*(1.-.88*night);
    #ifdef MOONVEIL
      float fleck=smoothstep(.88,.99,sin(world.x*17.+world.z*8.)*cos(world.z*12.-t));
      float shine=.55+.45*sin(world.z*3.-t*1.7);
      c+=smoothstep(.55,.9,night)*vec3(.31,.82,1.)*(.09+rim*.48+fleck*shine);
    #endif
    // Both wingtips should blend into the water before the ray is culled.
    c=mix(c,oceanLight(-view/d),smoothstep(16.,23.,d));
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function Ray({ runtime, deep }: { runtime: GameRuntime; deep: boolean }) {
  const mesh = useRef<Mesh>(null);
  const geometry = useMemo(manta, []);
  const uniforms = useMemo(
    () => ({
      t: { value: 0 },
      beat: { value: 0 },
      night: { value: 0 },
      sunlight: { value: runtime.light.direction },
      whale: { value: runtime.whaleProfile },
    }),
    [runtime],
  );
  useFrame(({ camera }) => {
    const body = mesh.current!;
    const t = runtime.time - runtime.encounterStart;
    const a = deep ? t * 0.128 - 0.4 : t * 0.211 - 0.76;
    const x = deep ? 0.3 + 2.35 * sin(a) : -8.7 * sin(a);
    const z = deep ? -14 + 6.6 * cos(a) : -1.7 - 4.3 * cos(a);
    const cruising = deep
      ? -15.1 + 2.47 * sin(2 * a)
      : -6.54 + 0.77 * sin(1.6 * a);
    const y = Math.max(bottom(x, z) + 3, cruising);
    body.position.set(x, y + 0.086 * cos(t * 1.86), z);
    if (!deep) runtime.manta.copy(body.position);
    body.visible =
      runtime.underwater &&
      body.position.distanceToSquared(camera.position) < 27 ** 2;
    if (!body.visible) return;
    const yaw = deep
      ? Math.atan2(6.6 * sin(a), 2.35 * cos(a))
      : Math.atan2(-4.3 * sin(a), -8.7 * cos(a));
    body.rotation.set(
      0.26 * sin(a * 2 + 0.6),
      yaw,
      0.083 * cos(a * 1.6),
      'YZX',
    );
    uniforms.t.value = runtime.time;
    uniforms.beat.value = t + (deep ? 1.6 : 0);
    uniforms.night.value = runtime.light.night;
  });
  return (
    <mesh ref={mesh} geometry={geometry} scale={deep ? 1.08 : 0.84}>
      <shaderMaterial
        args={[{ uniforms }]}
        vertexColors
        side={DoubleSide}
        defines={deep ? {} : { MOONVEIL: 1 }}
        vertexShader={vertex}
        fragmentShader={fragment}
      />
    </mesh>
  );
}

export function Mantas({ runtime }: { runtime: GameRuntime }) {
  return (
    <>
      <Ray runtime={runtime} deep={false} />
      <Ray runtime={runtime} deep />
    </>
  );
}
