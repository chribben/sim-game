import { useFrame, useLoader } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { animalMaterial } from './animalMaterial';
import { Loft } from './geometry';
import { Seabirds } from './Seabirds';
import { shore, inArch } from './coast';
import { bottom } from './terrain';
import type { GameRuntime } from '../runtime';

const { sin, cos, PI } = Math;

// Copperband butterflyfish. The dorsal and anal fins extend the disc profile.
// Point the snout forward and put the false eye near the trailing edge.
function butterfly(detail: number) {
  const shape = new Loft();
  const cream = new Color('#fffae7'),
    copper = new Color('#ff8515'),
    ink = new Color('#271905');
  shape.rings(detail * 2, detail, (u, a) => {
    const x = u - 0.5;
    const r = sin(PI * u) ** 0.58;
    const snout = 1 - MathUtils.smoothstep(u, 0.79, 0.98);
    const tail = MathUtils.smoothstep(u, 0.18, 0.39);
    const y =
      0.326 * cos(a) * r * (0.09 + 0.91 * snout) * (0.19 + 0.81 * tail) -
      0.053 * (1 - snout);
    const stripe = cos((x + 0.011 * sin(8 * y) - 0.052 * y) * 25);
    const tint = cream
      .clone()
      .lerp(copper, MathUtils.smoothstep(stripe, -0.036, 0.19));
    if (stripe > -0.2 && stripe < 0.04) tint.lerp(ink, 0.61);
    return [[x, y, 0.081 * r * sin(a) * (0.18 + 0.82 * tail * snout)], tint];
  });
  for (const s of [-1, 1]) {
    shape.rings(8, 16, (u, a) => {
      const w = sin(u * PI) ** 0.78;
      return [
        [
          -0.326 + u * 0.536,
          0.035 * s + s * w * (0.26 + 0.082 * cos(a)),
          0.008 * w * sin(a),
        ],
        u < 0.22 || cos(a) > 0.55 ? copper : cream,
      ];
    });
    for (const eye of [true, false]) {
      shape.rings(6, 10, (u, a) => {
        const r = (eye ? 0.023 : 0.05) * sin(u * PI);
        return [
          [
            (eye ? 0.283 : -0.152) + r * cos(a),
            (eye ? 0.04 : 0.23) + r * sin(a),
            s * ((eye ? 0.047 : 0.055) + 0.012 * cos(PI * u)),
          ],
          u > 0.59 ? cream : ink,
        ];
      });
    }
  }
  shape.rings(6, 12, (u, a) => {
    return [
      [-0.348 - u * 0.157, 0.14 * cos(a) * (0.21 + 0.79 * u), 0.012 * sin(a)],
      u < 0.7 ? cream : copper,
    ];
  });
  return shape.geometry();
}

interface FishAssets {
  near: BufferGeometry;
  far: BufferGeometry;
  source: MeshStandardMaterial;
}

const shoals = [
  {
    name: 'sardine-fish',
    number: 86,
    length: 0.31,
    spacing: 0.64,
    speed: 0.23,
  },
  {
    name: 'yellowfin-tuna',
    number: 18,
    length: 0.84,
    spacing: 1.55,
    speed: 0.24,
  },
  {
    name: 'mahi-mahi-fish',
    number: 12,
    length: 0.68,
    spacing: 1.46,
    speed: 0.2,
  },
  { name: 'butterfly', number: 24, length: 0.36, spacing: 0.85, speed: 0.115 },
];

function School({
  runtime,
  kind,
  assets,
}: {
  runtime: GameRuntime;
  kind: number;
  assets: FishAssets;
}) {
  const near = useRef<InstancedMesh>(null);
  const far = useRef<InstancedMesh>(null);
  const spec = shoals[kind];
  const { material, update } = useMemo(() => {
    const skin = animalMaterial(assets.source, runtime);
    const material = skin.material;
    const light = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      light.call(material, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float seed=length(instanceMatrix[0].xyz)*77.;
        float wave=swimTime*(10.+2.73*cos(seed))+seed;
        float bend=1.-smoothstep(-.52,.23,position.x);
        transformed.z+=sin(wave+position.x*5.)*bend*bend*.123;
        transformed.x+=.016*bend*cos(2.*wave);
      `,
      );
    };
    material.customProgramCacheKey = () => 'school';
    return skin;
  }, [assets, runtime]);
  useEffect(() => () => material.dispose(), [material]);
  const school = useMemo(
    () => ({
      pose: new Object3D(),
      centre: new Vector3(),
      diff: new Vector3(),
      forward: new Vector3(),
      start: -1,
      curiosity: 0,
    }),
    [],
  );

  useFrame(({ camera }, dt) => {
    const close = near.current!,
      distant = far.current!;
    close.visible = distant.visible = runtime.underwater && runtime.cave < 0.34;
    if (!close.visible) {
      school.curiosity = 0;
      return;
    }
    const p = runtime.playerPosition;
    const t = runtime.time - runtime.encounterStart;
    const { centre, pose, diff, forward } = school;
    if (
      school.start !== runtime.encounterStart ||
      centre.distanceToSquared(p) > 26 ** 2
    ) {
      school.start = runtime.encounterStart;
      school.curiosity = 0;
      centre.copy(p);
    }
    centre.lerp(p, 1 - Math.exp(-0.53 * Math.min(dt, 0.05)));
    // A few butterflyfish venture in from each shoal. A kick sends them
    // back to the reef much faster than they first approached.
    if (kind === 3) {
      const still =
        runtime.depth > 3 && runtime.playerVelocity.lengthSq() < 0.18;
      school.curiosity = MathUtils.damp(
        school.curiosity,
        Number(still),
        still ? 0.63 : 2.4,
        Math.min(dt, 0.05),
      );
    }
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    update();
    close.count = distant.count = 0;
    for (let i = 0; i < spec.number; i++) {
      const seed = i * 137.5;
      const pod = i % 2;
      const phase = kind * 1.67 + pod * 3.1;
      const angle = t * spec.speed + phase + 0.22 * sin(t * 0.4 + phase);
      const along = sin(seed * 3.27) * spec.spacing * 2.35;
      const interest = i % 3 === 0 ? 0 : school.curiosity;
      const radius = 6.5 + cos(seed) * spec.spacing - 4.25 * interest;
      const a = angle + along / radius + interest * 0.67 * sin(seed + t * 0.42);
      const x = centre.x + radius * sin(a);
      const z = centre.z - radius * cos(a) - 1.9 + 1.65 * interest;
      const altitude =
        kind === 3
          ? MathUtils.lerp(-11.6 + pod * 4.8, p.y, interest)
          : Math.min(-2.7, centre.y) + 1.4 * cos(phase);
      const floor = Math.max(bottom(x, z), shore(x, z));
      if (floor > -2.35) continue;
      const y = Math.max(
        floor + Math.min(1.95, -floor * 0.35),
        Math.min(
          -1.6,
          altitude +
            0.72 * sin(seed) +
            0.54 * cos(a + phase) +
            0.23 * sin(seed + 2 * t),
        ),
      );
      pose.position.set(x, y, z);
      diff.subVectors(pose.position, p);
      const distance = diff.length();
      // Bend the school around the swimmer. Offset grows continuously as the
      // swimmer closes in, so fish never pop from one side to the other.
      const turn = 1 - MathUtils.smoothstep(distance, 0.45, 3.8);
      pose.position.addScaledVector(diff.normalize(), turn * (1.42 - interest));
      // Reef fish fold into nearby coral when approached at speed.
      const shelter =
        kind === 3
          ? (1 - MathUtils.smoothstep(distance, 2, 6)) *
            MathUtils.smoothstep(runtime.playerSpeed, 0.25, 2.5)
          : 0;
      pose.position.y = MathUtils.lerp(pose.position.y, floor + 0.37, shelter);
      if (
        inArch(pose.position.x, pose.position.y, pose.position.z, 0.22) ||
        shore(pose.position.x, pose.position.z) > pose.position.y - 0.15
      )
        continue;
      const yaw = -a + turn * 0.75 * sin(seed) + 0.08 * cos(4 * t + seed);
      pose.rotation.set(
        0.16 * sin(t + seed),
        yaw,
        0.12 * cos(seed + 2 * t) + turn * 0.34 * cos(seed),
        'YZX',
      );
      diff.subVectors(pose.position, camera.position);
      const range = diff.length();
      if (range < 0.47 || diff.dot(forward) < 0.29 * range - 1.2) continue;
      pose.scale.setScalar(
        spec.length *
          (0.91 + 0.18 * cos(seed)) *
          MathUtils.smoothstep(range, 0.47, 1.34),
      );
      pose.updateMatrix();
      const mesh = range < spec.length * 13 + 2 ? close : distant;
      mesh.setMatrixAt(mesh.count++, pose.matrix);
    }
    close.instanceMatrix.needsUpdate =
      distant.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh
        ref={near}
        args={[assets.near, material, spec.number]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={far}
        args={[assets.far, material, spec.number]}
        frustumCulled={false}
      />
    </>
  );
}

function Offshore({ runtime, kind }: { runtime: GameRuntime; kind: number }) {
  const { scene } = useLoader(
    GLTFLoader,
    import.meta.env.BASE_URL + 'models/' + shoals[kind].name + '.glb',
  );
  const assets = useMemo(() => {
    const near = scene.getObjectByName('Near') as Mesh;
    const far = scene.getObjectByName('Far') as Mesh;
    return {
      near: near.geometry,
      far: far.geometry,
      source: near.material as MeshStandardMaterial,
    };
  }, [scene]);
  return <School runtime={runtime} kind={kind} assets={assets} />;
}

export function Wildlife({ runtime }: { runtime: GameRuntime }) {
  const reef = useMemo(
    () => ({
      near: butterfly(32),
      far: butterfly(12),
      source: new MeshStandardMaterial({
        vertexColors: true,
        side: DoubleSide,
      }),
    }),
    [],
  );
  return (
    <>
      <Seabirds runtime={runtime} />
      <School runtime={runtime} kind={3} assets={reef} />
      {[0, 1, 2].map((kind) => (
        <Suspense key={kind} fallback={null}>
          <Offshore kind={kind} runtime={runtime} />
        </Suspense>
      ))}
    </>
  );
}
