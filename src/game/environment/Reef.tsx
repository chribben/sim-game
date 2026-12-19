import { channelDepth, mouthZ, spans, spanPoint } from '../ocean/current';
import { CurrentStream } from './CurrentStream';
import { caveLight } from './grotto';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import type { GameRuntime } from '../runtime';
import { Loft, type Point } from './geometry';
import { shore } from './coast';
import { bottom, TILE } from './terrain';
import { waterLight, whaleShadow } from './underwaterLight';

const tau = Math.PI * 2;
const { sin, cos } = Math;

const vertex = /* glsl */ `
  ${whaleShadow}
  uniform float t;
  varying float shade;
  varying vec3 world;
  varying vec3 N;
  varying vec3 tint;
  void main(){
    #ifdef USE_INSTANCING
      vec4 pos=modelMatrix*instanceMatrix*vec4(position,1.);
      N=normalize(mat3(modelMatrix*instanceMatrix)*normal);
    #else
      vec4 pos=vec4(position,1.);
      N=normal;
    #endif
    #ifdef SAND
      tint=vec3(1.);
    #else
      tint=color;
      #ifdef KELP
        pos.x+=sin(t*1.4+pos.z+pos.y*1.2)*.13*max(0.,position.y-.22);
      #endif
    #endif
    world=pos.xyz;
    shade=shadowAt(world);
    gl_Position=projectionMatrix*viewMatrix*pos;
  }`;

const fragment = /* glsl */ `
  varying float shade;
  varying vec3 world;
  varying vec3 N;
  varying vec3 tint;
  ${waterLight}
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.103,.109,.137));
    q+=dot(q,q.yzx+17.1);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  void main(){
    vec3 ray=world-cameraPosition;
    float d=length(ray);
    if(d>31.) discard;
    vec2 p=world.xz+world.y*vec2(.38,.47);
    vec3 normal=normalize(N);
    if(dot(normal,ray)>0.)normal=-normal;
    float sun=max(0.,dot(normal,normalize(vec3(sunlight.x*.58,1.,sunlight.z*.58))));
    float shimmer=caustic(p);
    vec2 uv=world.xz+world.y*vec2(.73,-.84);
    float grain=noise(uv*5.)*.46+noise(uv*19.)*.32+noise(uv*52.)*.22;
    vec3 rockTint=mix(vec3(.026,.067,.095),vec3(.16,.29,.21),smoothstep(.26,.65,grain));
    rockTint=mix(rockTint,vec3(.32,.08,.105),smoothstep(.62,.85,grain));
    vec3 color;
    #ifdef SAND
      float ridge = sin(p.y*11.+sin(p.x*1.6+p.y*.8)*2.+sin(p.y*4.));
      float gravel = grain-.5;
      float rock = max(1.-smoothstep(.43,.88,normal.y),smoothstep(-18.9,-16.3,world.y+sin(p.x*4.+p.y)*.45));
      float strata=world.y+noise(world.xz*.63)*.7;
      float fissure=pow(.5+.5*sin(strata*5.7+grain*2.),5.);
      rockTint=mix(rockTint,vec3(.065,.14,.17)*(.5+grain)*(1.-.59*fissure),
        (1.-smoothstep(-22.,-13.,world.y))*(1.-smoothstep(.34,.95,normal.y)));
      vec3 sand=vec3(.46,.79,.69)*(.71+ridge*.08+gravel*.043);
      color=mix(sand,rockTint,rock);
    #else
      float living=smoothstep(.15,.32,max(tint.r,max(tint.g,tint.b)));
      color=mix(rockTint,tint*vec3(1.25,1.08,1.24),living);
    #endif
    float deep=max(0.,-world.y-11.);
    color*=vec3(.37,.34,.43)+sun*(.88+1.19*shimmer)*(1.-shade*.92);
    color*=exp(-deep*vec3(.17,.098,.065))*(1.-shade*.36);
    color*=1.-night*.89;
    #ifndef SAND
      color+=night*tint.gbr*vec3(.13,.75,1.3)*smoothstep(.31,.82,max(tint.r,tint.g));
    #endif
    vec3 haze=oceanLight(ray/d);
    color=mix(color,haze,1.-exp(-.027*d));
    color=mix(color,haze,smoothstep(9.,29.,d));
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function seabed() {
  const geo = new PlaneGeometry(TILE, TILE, 192, 192).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, bottom(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  return geo;
}

const colonies = ['branch', 'sponge', 'plate', 'kelp', 'fan', 'rock'] as const;
type Colony = (typeof colonies)[number];

function colony(kind: Colony) {
  const shape = new Loft();
  const base = new Color('#274640');
  const top = new Color('#6d8356');
  shape.rings(9, 15, (u, a) => {
    const y = -0.48 - 0.88 * cos(Math.PI * u);
    const r =
      (0.81 + 0.071 * sin(5 * a + 3 * u) + 0.13 * cos(3 * a)) *
      sin(Math.PI * u) ** 0.64;
    return [
      [cos(a) * r, y + 0.165 * sin(4 * a + u * 5) * r, sin(a) * r * 0.85],
      base
        .clone()
        .lerp(top, u * u * u)
        .multiplyScalar(0.46 + u * 0.42 + 0.17 * sin(a * 7)),
    ];
  });

  if (kind === 'branch' || kind === 'fan') {
    const fan = kind === 'fan';
    const root = new Color(fan ? '#8a145e' : '#c53c29');
    const tip = new Color(fan ? '#fa8aff' : '#ffb875');
    const branch = (
      start: Point,
      angle: number,
      length: number,
      width: number,
      level: number,
    ) => {
      const dx = length * sin(angle),
        dy = length * cos(angle);
      const dz = (fan ? 0.04 : 0.29) * sin(angle * 3 + level);
      shape.rings(3, 5, (u, a) => {
        const radius = width * (u === 1 && level === 0 ? 0.07 : 1 - 0.47 * u);
        const color = root
          .clone()
          .lerp(tip, level === 0 ? 0.34 + u * 0.66 : 0.18 * u);
        return [
          [
            start[0] + u * dx + cos(a) * radius * cos(angle),
            start[1] + u * dy - cos(a) * radius * sin(angle),
            start[2] + u * dz + sin(a) * radius,
          ],
          color,
        ];
      });
      if (level > 0) {
        const end: Point = [start[0] + dx, start[1] + dy, start[2] + dz];
        branch(end, angle * 0.83 - 0.52, length * 0.7, width * 0.66, level - 1);
        branch(
          end,
          angle * 0.69 + 0.49,
          length * 0.76,
          width * 0.69,
          level - 1,
        );
      }
    };
    for (let i = -2; i <= 2; i++)
      branch(
        [i * 0.07, 0.23, i * 0.049],
        i * 0.53,
        fan ? 0.48 : 0.35,
        0.064,
        fan ? 3 : 2,
      );
  } else if (kind === 'sponge') {
    const outer = new Color('#ff941d'),
      inside = new Color('#702313'),
      rim = new Color('#ffe68f');
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4;
      const h = 0.63 + 0.42 * cos(i * 3 + 0.4);
      shape.rings(5, 10, (u, a) => {
        const j = Math.round(u * 5);
        const r = [0.095, 0.135, 0.138, 0.11, 0.08, 0.04][j];
        const rise = [0, 0.58, 0.98, 1, 0.97, 0.51][j];
        const dist = i === 0 ? 0 : 0.26 + rise * 0.13;
        const tint = [inside, outer, outer, rim, outer, inside][j];
        return [
          [
            cos(angle) * dist + cos(a) * r,
            0.2 + rise * h,
            sin(angle) * dist + sin(a) * r,
          ],
          tint,
        ];
      });
    }
  } else if (kind === 'plate' || kind === 'rock') {
    const body = new Color(kind === 'rock' ? '#844ce8' : '#ee4164'),
      edge = new Color(kind === 'rock' ? '#63dcff' : '#ffd389');
    for (let i = 0; i < 6; i++) {
      const angle = i * 2.4;
      shape.rings(5, 16, (u, a) => {
        const r =
          (0.41 + 0.067 * sin(5 * a + i) + 0.025 * cos(9 * a)) *
          (0.15 + 0.85 * sin(u * Math.PI));
        const y =
          0.27 + i * 0.105 + u * 0.13 + r * (0.26 + 0.14 * cos(a * 3 + angle));
        return [
          [cos(angle) * 0.29 + cos(a) * r, y, sin(angle) * 0.29 + sin(a) * r],
          body
            .clone()
            .lerp(edge, u === 0.6 ? 0.97 : 0.1)
            .multiplyScalar(0.52 + 0.48 * u),
        ];
      });
    }
  } else if (kind === 'kelp') {
    const leaf = new Color('#7eca54');
    for (let i = 0; i < 13; i++) {
      const angle = i * 2.4;
      shape.rings(7, 4, (u, a) => {
        const w = 0.074 * sin(Math.PI * u) ** 0.7;
        const dist = 0.14 + u * 0.44 + 0.15 * sin(u * 6 + i);
        const h = 0.15 + u * (1.12 + 0.48 * cos(i * 13.4));
        return [
          [
            cos(angle) * dist + w * cos(a + u),
            h,
            sin(angle) * dist + w * sin(a + u) * 0.5,
          ],
          base.clone().lerp(leaf, u),
        ];
      });
    }
  }
  return shape.geometry();
}

// The crowned section of each arch uses the same profile as the collision
// test. Extend both legs into the seabed and dress the ledges with corals.
function currentReef() {
  const shape = new Loft();
  const patches: Partial<Record<Colony, Patch[]>> = {};
  const basalt = new Color('#274743');
  for (const s of spans) {
    const z = mouthZ - s;
    shape.rings(100, 24, (u, a) => {
      const angle = Math.max(0, Math.min(1, (u - 0.2) / 0.6)) * Math.PI;
      const { x, y } = spanPoint(s, angle);
      const drop = Math.max(0, Math.abs(u - 0.5) - 0.3) * 68;
      const r =
        1.01 +
        0.12 * cos(5 * a + 11 * u) +
        0.09 * sin(52 * u + 3 * a) +
        0.11 * sin(83 * u + s) +
        0.05 * sin(141 * u + 7 * a);
      return [
        [
          x + cos(angle) * r * cos(a),
          y - drop + sin(angle) * r * cos(a),
          z + 1.4 * r * sin(a),
        ],
        basalt,
      ];
    });
    for (let i = 0; i < 90; i++) {
      const a = i * 2.4 + s;
      const sign = i % 2 ? 1 : -1;
      const angle =
        i < 50
          ? sign > 0
            ? 0
            : Math.PI
          : Math.PI * (0.03 + (0.94 * (i - 50)) / 40);
      const { x, y } = spanPoint(s, angle);
      const kind = colonies[i % colonies.length];
      const size = (0.82 + 0.42 * cos(i * 13.8)) * (i < 50 ? 1.45 : 0.74);
      (patches[kind] ??= []).push({
        x: x + cos(angle) * cos(a) * 1.03,
        y:
          i < 50
            ? -channelDepth(s) - 1.9 - (i % 25) * 0.34
            : y + sin(angle) * cos(a),
        z: z + 1.5 * sin(a),
        angle: a,
        size,
      });
    }
  }
  return { stone: shape.geometry(), patches };
}

interface Patch {
  x: number;
  y: number;
  z: number;
  size: number;
  angle: number;
}

function reefLayout() {
  // Fixed seed so the same channel is waiting when the swimmer returns.
  let seed = 127;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const patches: Record<Colony, Patch[]> = {
    branch: [],
    sponge: [],
    plate: [],
    kelp: [],
    fan: [],
    rock: [],
  };
  for (let i = 0; i < 1800; i++) {
    const x = (rand() - 0.5) * TILE,
      z = (rand() - 0.5) * TILE;
    const y = bottom(x, z);
    if (y < -21 || (y < -18.4 && rand() > 0.043)) continue;
    const kind = colonies[Math.floor(rand() * colonies.length)];
    const size = (kind === 'rock' ? 0.79 : 0.45) + rand() * 0.8;
    patches[kind].push({ x, y: y - 0.06, z, size, angle: rand() * tau });
  }
  return patches;
}

type ReefUniforms = { t: { value: number }; night: { value: number } };

function Garden({
  kind,
  patches,
  fixed,
  uniforms,
  runtime,
}: {
  kind: Colony;
  patches: Patch[];
  fixed: Patch[];
  uniforms: ReefUniforms;
  runtime: GameRuntime;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => colony(kind), [kind]);
  const cache = useMemo(() => {
    const pose = new Object3D();
    const nearby: { position: Vector3; matrix: Matrix4; fixed: boolean }[] = [];
    const centre = new Vector3(Infinity, 0, 0);
    let count = 0;
    function add(patch: Patch, x: number, z: number, anchored: boolean) {
      let y = patch.y;
      if (!anchored) {
        // The island sand sits above the offshore reef tile.
        const sand = shore(x, z);
        if (sand > y) {
          if (sand > -3 || caveLight(x, z) > 0.05 || (Math.abs(x) < 2.9 && z > -83))
            return;
          y = sand - 0.1;
        }
      }
      pose.position.set(x, y, z);
      pose.rotation.y = patch.angle;
      pose.scale.setScalar(patch.size);
      pose.updateMatrix();
      const entry = nearby[count++] ??= {
        position: new Vector3(), matrix: new Matrix4(), fixed: false,
      };
      entry.position.set(x, patch.y, z); // Preserve the original culling centre.
      entry.matrix.copy(pose.matrix);
      entry.fixed = anchored;
    }
    function refresh(eye: Vector3) {
      // Four metres of padding keeps all visible patches in the pool between
      // rebuilds, even across a tile boundary or during a quick camera turn.
      if ((eye.x - centre.x) ** 2 + (eye.z - centre.z) ** 2 <= 4 ** 2) return count;
      centre.copy(eye);
      count = 0;
      const x0 = Math.round(eye.x / TILE) * TILE;
      const z0 = Math.round(eye.z / TILE) * TILE;
      for (let dx = -TILE; dx <= TILE; dx += TILE) {
        for (let dz = -TILE; dz <= TILE; dz += TILE) {
          for (const patch of patches) {
            const x = x0 + patch.x + dx, z = z0 + patch.z + dz;
            if ((x - eye.x) ** 2 + (z - eye.z) ** 2 <= 36 ** 2)
              add(patch, x, z, false);
          }
        }
      }
      for (const patch of fixed) add(patch, patch.x, patch.z, true);
      return count;
    }
    return { nearby, refresh };
  }, [patches, fixed]);
  const forward = useMemo(() => new Vector3(), []);
  const offset = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    if (!runtime.underwater) return;
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const total = cache.refresh(camera.position);
    let count = 0;
    for (let i = 0; i < total; i++) {
      const entry = cache.nearby[i];
      offset.subVectors(entry.position, camera.position);
      if (entry.fixed ? offset.lengthSq() > 30 ** 2 :
        offset.lengthSq() > 32 ** 2 || offset.dot(forward) < 0.35 * offset.length() - 3)
        continue;
      mesh.current!.setMatrixAt(count++, entry.matrix);
    }
    mesh.current!.count = count;
    const matrices = mesh.current!.instanceMatrix;
    matrices.clearUpdateRanges();
    if (count) {
      matrices.addUpdateRange(0, count * 16);
      matrices.needsUpdate = true;
    }
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, patches.length * 4 + fixed.length]}
      frustumCulled={false}
    >
      <shaderMaterial
        vertexColors
        side={DoubleSide}
        args={[{ uniforms }]}
        defines={kind === 'kelp' ? { KELP: 1 } : {}}
        vertexShader={vertex}
        fragmentShader={fragment}
      />
    </instancedMesh>
  );
}

export function Reef({
  runtime,
  uniforms,
}: {
  runtime: GameRuntime;
  uniforms: ReefUniforms;
}) {
  const terrain = useMemo(seabed, []);
  const current = useMemo(currentReef, []);
  const patches = useMemo(reefLayout, []);
  const floor = useRef<InstancedMesh>(null);
  const pose = useMemo(() => new Object3D(), []);
  useFrame(({ camera }) => {
    if (!runtime.underwater) return;
    const x0 = Math.round(camera.position.x / TILE) * TILE;
    const z0 = Math.round(camera.position.z / TILE) * TILE;
    let count = 0;
    for (let x = x0 - TILE; x <= x0 + TILE; x += TILE) {
      for (let z = z0 - TILE; z <= z0 + TILE; z += TILE) {
        if (
          Math.abs(x - camera.position.x) > TILE / 2 + 31 ||
          Math.abs(z - camera.position.z) > TILE / 2 + 31
        )
          continue;
        pose.position.set(x, 0, z);
        pose.updateMatrix();
        floor.current!.setMatrixAt(count++, pose.matrix);
      }
    }
    floor.current!.count = count;
    floor.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh
        ref={floor}
        args={[terrain, undefined, 9]}
        frustumCulled={false}
      >
        <shaderMaterial
          defines={{ SAND: 1 }}
          args={[{ uniforms }]}
          vertexShader={vertex}
          fragmentShader={fragment}
        />
      </instancedMesh>
      <mesh geometry={current.stone}>
        <shaderMaterial
          vertexColors
          side={DoubleSide}
          args={[{ uniforms }]}
          vertexShader={vertex}
          fragmentShader={fragment}
        />
      </mesh>
      <CurrentStream runtime={runtime} />
      {colonies.map((kind) => (
        <Garden
          runtime={runtime}
          key={kind}
          kind={kind}
          patches={patches[kind]}
          fixed={current.patches[kind] ?? []}
          uniforms={uniforms}
        />
      ))}
    </>
  );
}
