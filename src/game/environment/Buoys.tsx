import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Group, Quaternion, Vector3 } from 'three';

import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';

interface BuoysProps {
  runtime: GameRuntime;
}

interface BuoyProps extends BuoysProps {
  position: readonly [number, number];
  accent?: 'coral' | 'ivory';
  scale?: number;
}

const WORLD_UP = new Vector3(0, 1, 0);
const BUOY_POSITIONS = [
  { position: [-17, -27] as const, accent: 'coral' as const, scale: 1 },
  { position: [7, -39] as const, accent: 'ivory' as const, scale: 0.9 },
  { position: [-38, -57] as const, accent: 'coral' as const, scale: 1.15 },
  { position: [87, -145] as const, accent: 'ivory' as const, scale: 1.25 },
];

function Buoy({ runtime, position, accent = 'coral', scale = 1 }: BuoyProps) {
  const groupRef = useRef<Group>(null);
  const scratch = useMemo(
    () => ({
      sample: createOceanSample(),
      alignment: new Quaternion(),
    }),
    [],
  );
  const accentColor = accent === 'coral' ? '#e66f50' : '#eee8d4';

  useFrame(() => {
    const group = groupRef.current;
    if (!group) {
      return;
    }

    group.visible = !runtime.underwater;
    const surface = sampleOcean(
      position[0],
      position[1],
      runtime.time,
      runtime.waveScale,
      scratch.sample,
      runtime.swells,
    );
    group.position.set(position[0], surface.height - 0.14, position[1]);
    scratch.alignment.setFromUnitVectors(WORLD_UP, surface.normal);
    group.quaternion.slerp(scratch.alignment, 0.12);
  }, -45);

  return (
    <group ref={groupRef} scale={scale}>
      <mesh position-y={0.12}>
        <cylinderGeometry args={[0.32, 0.42, 0.58, 18]} />
        <meshStandardMaterial color={accentColor} roughness={0.48} />
      </mesh>
      <mesh position-y={0.51}>
        <torusGeometry args={[0.25, 0.055, 8, 24]} />
        <meshStandardMaterial color="#071723" roughness={0.35} />
      </mesh>
      <mesh position-y={0.86}>
        <cylinderGeometry args={[0.045, 0.06, 0.72, 10]} />
        <meshStandardMaterial color="#142c36" roughness={0.52} />
      </mesh>
      <mesh position-y={1.24}>
        <sphereGeometry args={[0.095, 12, 8]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.8}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export function Buoys({ runtime }: BuoysProps) {
  return BUOY_POSITIONS.map(({ position, accent, scale }) => (
    <Buoy
      key={`${position[0]}:${position[1]}`}
      runtime={runtime}
      position={position}
      accent={accent}
      scale={scale}
    />
  ));
}
