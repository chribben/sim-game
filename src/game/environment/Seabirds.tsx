import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  InstancedMesh,
  MathUtils,
  MeshStandardMaterial,
  Object3D,
  Group,
} from 'three';
import type { GameRuntime } from '../runtime';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import { shore } from './coast';
import { breachClock } from './cetacean';
import { Loft, type Point } from './geometry';

const { sin, cos, PI } = Math;
function gull() {
  const shape = new Loft();
  const white = new Color('#fffcf3'),
    slate = new Color('#9dabbc');
  const black = new Color('#192236'),
    gold = new Color('#ffb325');
  function oval(centre: Point, r: Point, color: Color) {
    shape.rings(9, 12, (u, a) => {
      const w = sin(u * PI);
      return [
        [
          centre[0] + r[0] * cos(u * PI),
          centre[1] + r[1] * w * cos(a),
          centre[2] + r[2] * w * sin(a),
        ],
        color,
      ];
    });
  }
  shape.rings(22, 16, (u, a) => {
    const w = sin(u * PI) ** 0.63 * (0.69 + 0.51 * u);
    return [
      [
        -0.31 + 0.51 * u,
        0.078 * cos(a) * w + 0.064 * (u - 0.32) ** 2,
        0.089 * sin(a) * w,
      ],
      white.clone().lerp(slate, Math.max(0, cos(a)) * 0.94),
    ];
  });
  oval([0.187, 0.054, 0], [0.104, 0.081, 0.078], white);
  shape.rings(10, 9, (u, a) => {
    const r = (1 - u) ** 0.49;
    return [
      [
        0.244 + 0.139 * u,
        0.055 + 0.019 * cos(a) * r - 0.024 * u ** 5,
        0.025 * sin(a) * r,
      ],
      u > 0.69 && cos(a) < -0.3 ? new Color('#b84020') : gold,
    ];
  });
  for (const s of [-1, 1]) {
    oval([0.227, 0.079, s * 0.064], [0.014, 0.014, 0.009], gold);
    oval([0.227, 0.079, s * 0.07], [0.01, 0.01, 0.006], black);
    oval([0.232, 0.083, s * 0.075], [0.003, 0.003, 0.002], white);
    // Fan the rectrices and feather the trailing edge of the inner wing.
    for (let i = 0; i < 5; i++) {
      shape.rings(6, 5, (u, a) => {
        const w = 0.026 * sin(PI * u) ** 0.38;
        return [
          [
            -0.135 - u * (0.294 - 0.002 * i * i),
            0.003 * cos(a) + 0.045 * u - 0.003 * i,
            0.024 * i * s * u + w * sin(a),
          ],
          white,
        ];
      });
    }
    shape.rings(21, 8, (u, a) => {
      const span = 0.034 + 0.626 * u;
      const chord = (0.149 - 0.043 * u) * sin(PI * u) ** 0.37;
      return [
        [
          0.02 + 0.056 * sin(PI * u) + chord * cos(a),
          0.045 + 0.087 * sin(PI * u * 0.91) + 0.021 * sin(a),
          s * span,
        ],
        sin(a) > 0.1 ? slate : white,
      ];
    });
    for (let i = 0; i < 21; i++) {
      const span = 0.052 + 0.029 * i;
      const tip = Math.max(0, (i - 12) / 8);
      shape.rings(8, 6, (u, a) => {
        const w = 0.043 * sin(PI * u) ** 0.43;
        const x =
          0.084 +
          0.052 * sin(span * 4.8) -
          u * (0.29 + 0.055 * tip) -
          w * sin(a) * tip;
        const y =
          0.035 +
          0.076 * sin(span * 4.45) -
          0.035 * u * u +
          0.005 * cos(a) -
          0.064 * tip * u;
        const z = span + 0.045 * u + 0.154 * tip * u + w * sin(a);
        const tint =
          tip > 0.22 && u > 0.25 && u < 0.98 ? black : u > 0.73 ? white : slate;
        return [[x, y, s * z], tint];
      });
    }
  }
  return shape.geometry();
}

export function Seabirds({ runtime }: { runtime: GameRuntime }) {
  const catchRef = useRef<Group>(null);
  const dive = useMemo(
    () => ({ last: -1, sample: createOceanSample(), start: -1 }),
    [],
  );
  const flock = useRef<InstancedMesh>(null);
  const { geometry, material, time, pose } = useMemo(() => {
    const geometry = gull();
    const material = new MeshStandardMaterial({
      vertexColors: true,
      side: DoubleSide,
      roughness: 0.71,
    });
    const time = { value: 0 };
    material.onBeforeCompile = (shader) => {
      shader.uniforms.flight = time;
      shader.vertexShader =
        'uniform float flight;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float seed=float(gl_InstanceID)*4.73;
        float phase=flight*(10.+sin(seed))+seed;
        float climb=smoothstep(5.1,7.2,instanceMatrix[3].y);
        float activeBeat=max(climb,smoothstep(.04,.77,sin(flight*1.35+seed)));
        float elbow=abs(position.z)-.081;
        float wrist=max(elbow-.29,0.);
        float lift=.44*sin(phase)*activeBeat+.092;
        float sweep=lift+.59*sin(phase-.91)*activeBeat-.29;
        float span=clamp(elbow,0.,.29);
        transformed.y+=span*sin(lift)+wrist*sin(sweep);
        transformed.z+=sign(position.z)*(span*(cos(lift)-1.)+wrist*(cos(sweep)-1.));
        transformed.x-=wrist*.19*activeBeat*cos(phase);
      `,
        );
    };
    return { geometry, material, time, pose: new Object3D() };
  }, []);
  useFrame(() => {
    const mesh = flock.current!;
    mesh.visible = !runtime.underwater && runtime.cave < 0.4;
    const prey = catchRef.current!;
    prey.visible = false;
    if (!mesh.visible) return;
    const t = runtime.time;
    const flying = t - runtime.encounterStart;
    const wind = runtime.weather.gust;
    if (dive.start !== runtime.encounterStart) {
      dive.start = runtime.encounterStart;
      dive.last = -1;
    }
    time.value = t;
    const age = breachClock(t - runtime.encounterStart);
    const back = runtime.whaleProfile[3];
    for (let i = 0; i < mesh.count; i++) {
      const radius = 9 + (i % 6) * 3.3;
      const hunt = i === 0;
      // The lead gull folds into a dive as it crosses the shoal.
      const orbit = (2 * PI * radius) / 4.4;
      const elapsed = flying - 14;
      const strike = elapsed - orbit * Math.round(elapsed / orbit);
      const a = hunt
        ? (elapsed * 4.4) / radius
        : (t * (4.4 + 0.83 * sin(i))) / radius + i * 2.4 + 0.22 * wind;
      const wave = 2 * a + i * 78.23;
      pose.position.set(
        runtime.playerPosition.x + radius * sin(a),
        3.7 + 1.6 * sin(wave) + i * 0.06,
        runtime.playerPosition.z - radius * cos(a) - 5,
      );
      // Nearby gulls beat upward as the whale breaks the surface, then
      // glide back down once the splash has cleared.
      const range = Math.hypot(
        pose.position.x - back.x,
        pose.position.z - back.z,
      );
      const reaction = age - 0.09 * sin(i * 5);
      const climb =
        (1 - MathUtils.smoothstep(range, 4, 12)) *
        MathUtils.smoothstep(reaction, -1.32, 0.08) *
        (1 - MathUtils.smoothstep(reaction, 0.28, 2.85));
      // Keep the near flock above the chase camera on a breaking wave.
      pose.position.y +=
        3.85 * climb + 4.2 * runtime.surf.blend + (runtime.surf.outer ? 6 : 0);
      pose.rotation.set(
        0.24 * cos(wave),
        -a,
        0.13 * cos(wave) +
          climb * (0.52 - 0.8 * MathUtils.smoothstep(reaction, -0.5, 0.4)),
        'YZX',
      );
      const p = pose.position;
      const land = shore(p.x, p.z);
      const roof =
        (1 - MathUtils.smoothstep(Math.abs(p.x), 11, 22)) *
        (1 - MathUtils.smoothstep(Math.abs(p.z + 68), 10, 19));
      p.y += wind * (0.74 + 0.53 * sin(t * 2.7 + i));
      if (hunt && elapsed > -4 && land < -1.6 && roof < 0.12) {
        const water = sampleOcean(
          p.x,
          p.z,
          t,
          runtime.waveScale,
          dive.sample,
          runtime.swells,
        ).height;
        const contact =
          1 -
          MathUtils.smoothstep(Math.abs(strike), 0, strike < 0 ? 1.32 : 1.88);
        p.y = MathUtils.lerp(p.y, water - 0.11, contact);
        pose.rotation.z += 0.89 * sin(strike * 2.7) * contact;
        if (strike >= 0 && strike < 0.15 && t - dive.last > 2) {
          dive.last = t;
          runtime.swells.emit('sip', p.x, p.z, -a, t);
          const index = runtime.impactIndex;
          runtime.impactMotion[index].set(cos(a), sin(a), water, 0.24);
          runtime.impacts[index].set(p.x, p.z, t, 0.17);
          runtime.impactIndex = (index + 1) % runtime.impacts.length;
        }
        if (strike > 0 && strike < 3.6 && t - dive.last < 3.8) {
          prey.visible = true;
          prey.rotation.copy(pose.rotation);
          prey.position
            .set(0.32, 0.021, 0)
            .applyQuaternion(pose.quaternion)
            .add(p);
          prey.scale.setScalar(1 - MathUtils.smoothstep(strike, 2.7, 3.6));
        }
      }
      p.y = Math.max(p.y, land + 2.8, roof * 17.7);
      pose.scale.setScalar(0.87 + 0.16 * cos(i * 24));
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group ref={catchRef}>
        <mesh scale={[0.028, 0.038, 0.143]}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshStandardMaterial color="#bad4da" />
        </mesh>
        <mesh position-z={-0.145} rotation-x={Math.PI / 2}>
          <coneGeometry args={[0.048, 0.08, 4]} />
          <meshStandardMaterial color="#788faa" />
        </mesh>
      </group>
      <instancedMesh
        ref={flock}
        args={[geometry, material, 15]}
        frustumCulled={false}
      />
    </>
  );
}
