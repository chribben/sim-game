import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { arches, exterior, shore, span } from './coast';
import type { Point } from './geometry';
import type { LandObstacles } from './obstacles';

const { sin, cos, PI, abs } = Math;
const tau = PI * 2;

// The local coordinates run from stem to tip and across the blade. Keep
// flexibility independent of altitude so even mountaintop roots stay put.
const leaf = 1,
  frond = 2,
  bark = 3,
  petal = 4,
  grass = 5,
  stone = 6;
class PlantMesh {
  private positions: number[] = [];
  private tones: number[] = [];
  private blade: number[] = [];
  private indices: number[] = [];

  strip(
    kind: number,
    rows: number,
    columns: number,
    tint: Color,
    sample: (u: number, w: number) => [Point, number, number],
  ) {
    const start = this.positions.length / 3;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= columns; j++) {
        const u = i / rows,
          w = (j * 2) / columns - 1;
        const [p, shade, flex] = sample(u, w);
        this.positions.push(...p);
        this.tones.push(tint.r * shade, tint.g * shade, tint.b * shade);
        this.blade.push(u, w, kind, flex);
        if (i === rows || j === columns) continue;
        const a = start + i * (columns + 1) + j,
          b = a + columns + 1;
        this.indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
  }

  geometry() {
    const geo = new BufferGeometry();
    geo.setIndex(this.indices);
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new Float32BufferAttribute(this.tones, 3));
    geo.setAttribute('blade', new Float32BufferAttribute(this.blade, 4));
    geo.computeVertexNormals();
    return geo;
  }
}

function trunkOffset(h: number, curve: number, u: number) {
  return curve * h * (u + 0.19 * sin(PI * u));
}

export function nursery(obstacles: LandObstacles) {
  const trees = new PlantMesh(),
    close = new PlantMesh();
  let seed = 6259;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const wood = new Color('#967158'),
    stem = new Color('#5c872e');
  const greens = [
    '#27683d',
    '#30784c',
    '#719338',
    '#416e22',
    '#4a852e',
    '#246750',
  ].map((c) => new Color(c));
  const green = () => greens[Math.floor(rand() * greens.length)];

  function bush(x: number, y: number, z: number, r: number) {
    const detailed = abs(x) < 17 && z < -94;
    const base = green();
    const phase = rand() * tau;
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + phase,
        dx = cos(a),
        dz = sin(a);
      const tint = base.clone().multiplyScalar(0.73 + rand() * 0.63);
      const width = (0.14 + 0.15 * rand()) * r;
      const len = (0.86 + 0.44 * rand()) * r;
      const spread = 0.24 + 0.136 * i;
      trees.strip(leaf, detailed ? 8 : 3, detailed ? 4 : 2, tint, (u, w) => {
        const edge = sin(PI * u) ** 0.73;
        const across = w * edge * width;
        const fold = abs(w) * edge * width;
        const f = len * spread * u;
        const height = len * (1.84 * u - u * u * (0.48 + i * 0.148)) - 0.14;
        return [
          [
            x + f * dx - across * dz,
            y + height - fold * 0.49 + across * 0.16 * sin(6 * u + a),
            z + f * dz + across * dx,
          ],
          (0.21 + u * 0.88) * (1 - 0.24 * abs(w)),
          u * u * r * 0.54,
        ];
      });
    }
  }

  function palm(
    x: number,
    y: number,
    z: number,
    h: number,
    lean = rand() * tau,
  ) {
    const curve = 0.15 + rand() * 0.24;
    for (const height of [0.1, 0.8, 1.5]) {
      const f = trunkOffset(h, curve, (height + 0.5) / (h + 0.5));
      obstacles.add(x + cos(lean) * f, y, z + sin(lean) * f, 0.22, h);
    }
    const tipX = x + cos(lean) * curve * h,
      tipZ = z + sin(lean) * curve * h;
    trees.strip(bark, 26, 9, wood, (u, w) => {
      const r =
        (0.13 + 0.14 * (1 - u) ** 4 + 0.037 * u ** 8) *
        (0.98 + 0.045 * cos(81 * u));
      const f = trunkOffset(h, curve, u);
      return [
        [
          x + cos(lean) * f + r * cos(PI * w),
          y - 0.5 + u * (h + 0.5),
          z + sin(lean) * f + r * sin(PI * w),
        ],
        0.53 + 0.35 * u + 0.1 * sin(u * 76),
        0.49 * u * u,
      ];
    });
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4 + lean + rand() * 0.26;
      const len = (2.51 + rand() * 1.34) * Math.min(1, h / 5);
      const pitch = (i / 14) * 1.46 - 0.87;
      const tint = new Color(
        i === 0
          ? '#976e32'
          : i < 5
            ? '#347136'
            : i < 11
              ? '#609627'
              : '#9dbb3c',
      );
      const width = 0.38 + rand() * 0.21;
      trees.strip(frond, 14, 4, tint, (u, w) => {
        const cross = width * sin(PI * u) ** 0.66;
        const f = len * u * (1 - 0.38 * pitch * pitch) + abs(w) * cross * 0.51;
        const drop =
          len * ((1.17 + pitch) * u - 1.42 * u * u) -
          cross * (0.26 * abs(w) + 0.55 * w * w);
        return [
          [
            tipX + cos(a) * f - sin(a) * w * cross,
            y + h + drop,
            tipZ + sin(a) * f + cos(a) * w * cross,
          ],
          (0.32 + 0.81 * u ** 0.49) * (1 - 0.19 * w * w),
          0.49 + u * u * 1.6,
        ];
      });
    }
    if (abs(x) < 17 && z < -93)
      for (let j = 0; j < 7; j++) {
        const a = j * 2.4 + lean,
          r = 0.124 + 0.051 * rand();
        close.strip(
          stone,
          5,
          6,
          new Color(j % 3 ? '#928536' : '#655031'),
          (u, w) => {
            const f = r * sin(PI * u);
            return [
              [
                tipX + 0.26 * cos(a) + f * cos(PI * w),
                y + h - 0.14 - 0.49 * u - 0.22 * (j % 2),
                tipZ + 0.26 * sin(a) + f * sin(PI * w),
              ],
              1 - 0.54 * u,
              0.49,
            ];
          },
        );
      }
  }

  // Red and gold heliconias on the disturbed edges of the footpath.
  function bloom(x: number, y: number, z: number, size: number) {
    const twist = rand() * tau;
    const stalk = (u: number): Point => [
      x + size * 0.24 * u * u * cos(twist),
      y + size * (u - 0.075),
      z + size * 0.24 * u * u * sin(twist),
    ];
    close.strip(grass, 6, 4, stem, (u, w) => {
      const p = stalk(u);
      p[0] += 0.016 * cos(w * PI);
      p[2] += 0.016 * sin(w * PI);
      return [p, 0.46 + u * 0.64, u * 0.52];
    });
    for (let j = 0; j < 7; j++) {
      const f = 0.59 + j * 0.068;
      const b = stalk(f);
      const a = twist + PI * j + 0.16 * j;
      const r = size * (0.21 - 0.015 * j);
      close.strip(
        petal,
        5,
        4,
        new Color(j < 4 ? '#df2319' : '#f55c0d'),
        (u, w) => {
          const lateral = r * 0.29 * sin(PI * u) * w;
          return [
            [
              b[0] + r * u * cos(a) - lateral * sin(a),
              b[1] + r * (u * u * 0.88 + 0.32 * abs(w) * sin(PI * u)),
              b[2] + r * u * sin(a) + lateral * cos(a),
            ],
            0.52 + u * 0.69 - 0.19 * w * w,
            f * 0.52,
          ];
        },
      );
    }
  }

  // Ground cover is a separate batch so it can be culled from the sea.
  function verge() {
    // A few salt-tolerant palms lean over the low banks, where the
    // exposed sand is below the general forest's elevation cutoff.
    for (const [x, z, height, angle] of [
      [-3.48, -103.7, 5.6, 0.94],
      [3.85, -104.5, 6.45, 2.77],
      [-3.63, -109.6, 6.7, 0.32],
      [3.65, -112.6, 4.7, 1.42],
      [-3.6, -115.3, 5.1, 1.98],
      [7.38, -101.86, 5.16, 1.73],
      [10.1, -100.42, 6.13, 1.34],
      [-12.12, -100.9, 5.71, 0.56],
    ]) {
      const y = shore(x, z);
      if (y > 0.52) palm(x, y, z, height, angle);
    }
    for (let i = 0; i < 2300; i++) {
      const z = -101 - rand() * 21,
        x = (rand() - 0.5) * 24;
      const y = shore(x, z, exterior);
      const trail = abs(x + 0.49 * sin(0.56 * z));
      if (
        y < 0.49 ||
        trail < 0.83 + rand() * 0.49 ||
        (z < -119 && abs(x) < 3) ||
        Math.hypot(shore(x + 0.25, z) - y, shore(x, z + 0.25) - y) > 0.29
      )
        continue;
      const tuft = (0.12 + rand() * 0.43) * Math.min(1, trail - 0.5, y * 0.93);
      const tint = green();
      for (let j = 0; j < 9; j++) {
        const a = rand() * tau;
        const length = tuft * (0.61 + rand() * 0.64);
        const spread = 0.19 + rand() * 0.84;
        const width = 0.014 + 0.029 * rand();
        close.strip(grass, 3, 1, tint, (u, w) => {
          const f = length * (0.19 + u * u * spread),
            side = w * width * (1 - u * u);
          return [
            [
              x + f * cos(a) - side * sin(a),
              y - 0.082 + length * u * (1.18 - 0.48 * spread * u),
              z + f * sin(a) + side * cos(a),
            ],
            0.16 + u * 1.65,
            u * u * 0.47,
          ];
        });
      }
      if (trail > 1.5 && trail < 6 && rand() < 0.047)
        bloom(x, y, z, 0.7 + rand() * 0.78);
      // Ferns form low fans between the grass tufts and larger leaves.
      if (trail > 1.31 && trail < 5.5 && rand() < 0.185) {
        const scale = 0.33 + 0.52 * rand();
        const color = green()
          .clone()
          .lerp(new Color('#96b84b'), rand() * 0.62);
        for (let j = 0; j < 7; j++) {
          const a = j * 2.4 + x;
          const len = scale * (0.78 + rand() * 0.68);
          close.strip(frond, 7, 2, color, (u, w) => {
            const lateral = len * 0.16 * w * sin(PI * u) ** 0.77;
            const f = len * (0.26 + 0.135 * j) * u + 0.67 * abs(lateral);
            const h =
              len * (1.64 * u - (0.41 + j * 0.165) * u * u) -
              abs(lateral) * 0.7;
            return [
              [
                x + f * cos(a) - lateral * sin(a),
                y - 0.058 + h,
                z + f * sin(a) + lateral * cos(a),
              ],
              0.23 + u * 0.81,
              u * u * 0.54,
            ];
          });
        }
      }
    }
    // Clusters on both sides of the beach entrance and by the spring.
    for (const [x, z] of [
      [-2.25, -104],
      [2.5, -105],
      [-2, -109],
      [2.35, -113],
      [-4.7, -105],
      [2.7, -117],
    ]) {
      const y = shore(x, z);
      if (y < 0.35) continue;
      bush(x, y, z, 0.81);
      obstacles.add(x, y, z, 0.42, 1.2);
      for (let i = 0; i < 3; i++) {
        const px = x + 0.42 * cos(i * 2.4),
          pz = z + 0.42 * sin(i * 2.4);
        bloom(px, shore(px, pz), pz, 1.04 + rand() * 0.59);
      }
    }
    for (let i = 0; i < 480; i++) {
      const x = rand() * 25 - 12,
        z = -96 - rand() * 10;
      const y = shore(x, z);
      if (
        y < 0.18 ||
        y > 1.4 ||
        abs(x) < 0.68 ||
        abs(y - shore(x, z + 0.15)) > 0.1
      )
        continue;
      const shell = i % 4 === 0,
        r = 0.024 + rand() * 0.072;
      const tint = new Color(shell ? '#ffceb1' : i % 3 ? '#98745a' : '#61554c');
      close.strip(stone, 4, 9, tint, (u, w) => {
        const f =
          r * sin(PI * u) ** 0.76 * (shell ? 1 + 0.09 * cos(w * PI * 8) : 1);
        return [
          [
            x + f * cos(PI * w),
            y + r * (u - 0.45) * 0.7,
            z + 0.67 * f * sin(PI * w),
          ],
          0.35 + 0.81 * u,
          0,
        ];
      });
    }
  }

  // Trailing vines hang from the front and back faces of the two arches.
  function vines() {
    for (const arch of arches.slice(0, 2))
      for (const side of [-1, 1]) {
        for (let i = 0; i < 62; i++) {
          const s = 0.207 + rand() * 0.586;
          const { x, y, z, width } = span(arch, s);
          if (y < 1.6) continue;
          const length = Math.min(y - 0.7, 1.1 + rand() * 4.6);
          const phase = rand() * tau,
            tint = green();
          const vine = (u: number): Point => [
            x + 0.12 * sin(phase + u * 6),
            y + width * 0.53 - u * length,
            z + side * arch.length * (0.71 + 0.38 * Math.min(1, u * 4)),
          ];
          trees.strip(grass, 8, 3, stem, (u, w) => {
            const p = vine(u);
            p[0] += 0.02 * sin(w * PI);
            p[2] += 0.02 * cos(w * PI);
            return [p, 0.4, u * u];
          });
          const count = Math.floor(length * 4.2);
          for (let j = 1; j <= count; j++) {
            const v = j / count,
              b = vine(v),
              a = phase + j * 2.4;
            const r = 0.18 + 0.24 * rand();
            trees.strip(leaf, 3, 2, tint, (u, w) => {
              const f = r * u,
                cross = r * 0.42 * sin(u * PI) * w;
              return [
                [
                  b[0] + cos(a) * f - sin(a) * cross,
                  b[1] + r * (0.2 * u - 1.2 * u * u) - abs(cross) * 0.42,
                  b[2] + sin(a) * f + cos(a) * cross,
                ],
                0.42 + 0.7 * u,
                v * v + 0.19 * u,
              ];
            });
          }
        }
      }
  }
  return { trees, close, bush, palm, verge, vines };
}
