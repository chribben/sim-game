import {
  Color,
  Float32BufferAttribute,
  MathUtils,
  SkinnedMesh,
  Uint16BufferAttribute,
} from 'three';
import { Loft } from '../environment/geometry';

// Build a continuous sleeve around the same exported skeleton. Neighbouring
// joints share a band of weights so the neoprene folds across elbows and knees.
export function fitSuit(mesh: SkinnedMesh) {
  const part = mesh.name;
  const position = mesh.geometry.attributes.position;
  const head = /^(Head|Cap|Goggle|Nose|Face)/.test(part);
  const ankle = part.startsWith('Ankle');
  const foot = part.startsWith('Foot');
  const hand = part.startsWith('Hand') || part.startsWith('Wrist');
  const trunk = part.startsWith('Anatomical');
  const neck = part.startsWith('Neck');
  if (head || ankle || foot || hand || trunk || neck) {
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      if (trunk) {
        // Curve the collar into the shoulders instead of a horizontal cap.
        const collar = MathUtils.smoothstep(y, 0.49, 0.56);
        position.setXYZ(
          i,
          x * (1 - 0.12 * collar),
          y + collar * (0.05 - 0.245 * Math.abs(x)),
          z * (1 - 0.16 * collar),
        );
      }
      if (neck) position.setXYZ(i, x * 0.9, y - 0.015, z * 0.9);
      if (head)
        position.setXYZ(i, x * 0.92, 0.714 + (y - 0.75) * 0.67, z * 0.79);
      if (ankle)
        position.setXYZ(
          i,
          Math.sign(x) * 0.17 + (x - Math.sign(x) * 0.17) * 0.79,
          -0.72 + (y + 0.72) * 0.67,
          z,
        );
      if (foot) position.setXYZ(i, x, y, -0.021 + (z + 0.021) * 1.48);
      if (hand)
        position.setXYZ(
          i,
          Math.sign(x) * 0.43 + (x - Math.sign(x) * 0.43) * 0.74,
          y,
          z,
        );
    }
    position.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }
  if (/^(Shoulder|Elbow|Forearm|Knee|Shin)/.test(part)) {
    mesh.visible = false;
    return;
  }
  const arm = part.startsWith('Upper_arm');
  if (!arm && !part.startsWith('Thigh')) return;
  const side = part.includes('L') ? 'L' : 'R';
  const sign = side === 'L' ? -1 : 1;
  const first = mesh.skeleton.bones.findIndex(
    (b) => b.name === (arm ? 'UpperArm' : 'Thigh') + side,
  );
  const second = mesh.skeleton.bones.findIndex(
    (b) => b.name === (arm ? 'Forearm' : 'Shin') + side,
  );
  if (first === -1 || second === -1) return;
  // y, lateral centre, lateral and sagittal radii, front-to-back offset
  const rings = arm
    ? [
        [0.555, 0.255, 0.018, 0.02, 0],
        [0.535, 0.29, 0.12, 0.095, 0],
        [0.495, 0.34, 0.131, 0.131, 0],
        [0.42, 0.369, 0.126, 0.136, 0],
        [0.32, 0.401, 0.105, 0.112, 0],
        [0.255, 0.428, 0.087, 0.093, 0],
        [0.163, 0.438, 0.073, 0.078, 0.008],
        [0.085, 0.442, 0.081, 0.082, -0.008],
        [-0.045, 0.44, 0.066, 0.069, -0.01],
        [-0.155, 0.43, 0.052, 0.054, 0],
        [-0.175, 0.43, 0.047, 0.048, 0],
      ]
    : [
        [0.087, 0.138, 0.074, 0.082, 0],
        [0.01, 0.144, 0.151, 0.153, 0],
        [-0.096, 0.15, 0.152, 0.16, -0.004],
        [-0.22, 0.164, 0.128, 0.139, -0.016],
        [-0.332, 0.176, 0.093, 0.107, -0.017],
        [-0.384, 0.18, 0.091, 0.099, -0.012],
        [-0.457, 0.179, 0.093, 0.107, 0.009],
        [-0.515, 0.176, 0.099, 0.108, 0.02],
        [-0.59, 0.175, 0.084, 0.093, 0.012],
        [-0.69, 0.17, 0.061, 0.067, 0],
        [-0.735, 0.17, 0.056, 0.059, 0],
      ];
  const indices: number[] = [],
    weights: number[] = [];
  const shape = new Loft(),
    white = new Color(0xffffff);
  shape.rings(rings.length - 1, 24, (u, a) => {
    const [y, x, rx, rz, z] = rings[Math.round(u * (rings.length - 1))];
    const blend = arm
      ? 1 - MathUtils.smoothstep(y, 0.062, 0.27)
      : 1 - MathUtils.smoothstep(y, -0.48, -0.29);
    indices.push(first, second, 0, 0);
    weights.push(1 - blend, blend, 0, 0);
    return [[x * sign + rx * Math.cos(a), y, z + rz * Math.sin(a)], white];
  });
  const geo = shape.geometry();
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
  geo.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  mesh.geometry.dispose();
  mesh.geometry = geo;
}
