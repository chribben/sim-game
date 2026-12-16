import { useMemo } from 'react';
import { Color, DoubleSide, Vector3 } from 'three';
import { Loft, type Point } from './geometry';
import { waterLight } from './underwaterLight';
import { wreck } from './wreck';

const { sin, cos, PI } = Math;

// Build the entire skeleton, rigging and encrustations as one draw call.
function ship() {
  const shape = new Loft();
  const oak = new Color('#995434'),
    tar = new Color('#4b2821');
  const brass = new Color('#ffc361'),
    rope = new Color('#967053');
  const cross = new Vector3(),
    side = new Vector3(),
    axis = new Vector3();
  function spar(
    start: Point,
    end: Point,
    r: number,
    tint = tar,
    sag = 0,
    tip = r,
  ) {
    axis
      .set(end[0] - start[0], end[1] - start[1], end[2] - start[2])
      .normalize();
    side.set(0, 0, 1);
    if (Math.abs(axis.z) > 0.95) side.set(1, 0, 0);
    cross.crossVectors(axis, side).normalize();
    side.crossVectors(cross, axis);
    shape.rings(sag ? 14 : 3, 8, (u, a) => {
      const s = r + (tip - r) * u;
      const p = new Vector3(...start)
        .lerp(new Vector3(...end), u)
        .addScaledVector(cross, s * cos(a))
        .addScaledVector(side, s * sin(a));
      p.y -= 4 * sag * u * (1 - u);
      return [[p.x, p.y, p.z], tint];
    });
  }

  // Rounded bilges flare out of the sand. The missing planks on the
  // near side expose the frames, with uneven ends at the break.
  function hull(x: number, f: number, sign: number): Point {
    const width = 2.03 * (1 - 0.023 * x * x) * sin(1.71 * f);
    return [x, 3.35 * f + 0.025 * x * x - 0.14 * sign * width, sign * width];
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const split = s === 1 && i > 2 && i < 9;
      const spans = split
        ? [
            [-5.8, -1.9 + cos(i * 13.8)],
            [1.2 + sin(i * 4.8), 6.4],
          ]
        : [[-5.8, 6.4]];
      for (const [left, right] of spans) {
        const tint =
          i === 9
            ? brass
            : i === 8
              ? tar
              : oak.clone().multiplyScalar(0.73 + 0.21 * sin(i * 7.7));
        shape.rings(36, 4, (u, a) => {
          const x = left + u * (right - left);
          const f = (i + 0.5 + 0.647 * cos(a + PI / 4)) / 10;
          const p = hull(x, f, s);
          p[2] += s * 0.096 * sin(a + PI / 4);
          return [
            p,
            tint
              .clone()
              .multiplyScalar(0.67 + 0.27 * f + 0.18 * cos(x * 8 + i)),
          ];
        });
      }
    }
    for (let i = 0; i < 17; i++) {
      const x = -5.66 + i * 0.73;
      const h =
        s === 1 && Math.abs(x) < 2.3
          ? 0.67 + 0.37 * sin(i * 2.7)
          : 1.09 + 0.052 * sin(i * 14);
      shape.rings(14, 6, (u, a) => {
        const p = hull(x, u * h, s);
        p[0] += 0.097 * cos(a);
        p[2] += s * (0.109 * sin(a) - 0.082);
        return [p, tar];
      });
    }
    for (const x of [-5.7, -4.5, -3.3, 3.8, 4.9, 6.1]) {
      const p = hull(x, 1, s);
      spar(p, [p[0], p[1] + 0.64, p[2]], 0.056, oak);
    }
    for (const [x1, x2] of [
      [-5.7, -3.3],
      [3.8, 6.1],
    ]) {
      const a = hull(x1, 1, s),
        b = hull(x2, 1, s);
      a[1] += 0.64;
      b[1] += 0.64;
      spar(a, b, 0.075, oak);
    }
  }
  for (let i = 0; i < 14; i++) {
    const z = (i - 6.5) * 0.24;
    for (const s of [-1, 1]) {
      const end = s * (5.9 - 0.87 * z * z);
      const broken = s * (0.6 + 0.58 * sin(5 * i));
      shape.rings(10, 4, (u, a) => {
        const x = broken + (end - broken) * u;
        return [
          [
            x,
            2.77 + 0.025 * x * x - 0.14 * z + 0.072 * sin(a + PI / 4),
            z + 0.16 * cos(a + PI / 4),
          ],
          oak,
        ];
      });
    }
  }
  spar([6.26, 1, 0], [6.4, 4.65, 0], 0.16, oak);
  spar([5.35, 3.95, 0], [8.05, 5.25, 0], 0.11, tar, 0, 0.048);
  spar([-5.8, 3.9, -1], [-5.8, 3.7, 1], 0.13, oak);

  // The canted mast supports a torn strip of sail and loose shrouds.
  const head: Point = [-1.17, 10.48, 0];
  spar([1.45, 0, 0], head, 0.2, oak, 0, 0.097);
  spar([-3.64, 8.52, -0.17], [2.43, 9.42, 0.15], 0.11, tar);
  for (const x of [-5.6, 5.9]) {
    spar(head, hull(x, 1, -1), 0.027, rope, 0.65);
    spar(
      [x < 0 ? -3.64 : 2.43, x < 0 ? 8.52 : 9.42, 0],
      hull(x, 1, 1),
      0.02,
      rope,
      0.69,
    );
  }
  for (let i = 0; i < 27; i++) {
    if (i === 9 || i === 16 || i === 17) continue;
    shape.rings(9, 4, (u, a) => {
      const w = (i + 0.5 + 0.703 * cos(a + PI / 4)) / 27;
      const x = -3.52 + 5.8 * w;
      const fall =
        (1.42 + 0.96 * cos(w * 7) + 0.63 * sin(i * 4) + 0.23 * cos(i * 12.7)) *
        u;
      return [
        [
          x + 0.14 * fall + u * u * 0.047 * sin(a + PI / 4),
          9.04 + 0.148 * x - fall + 0.2 * u * cos(a + PI / 4),
          0.055 * x + 0.014 * sin(a + PI / 4) + 0.46 * sin(fall * 1.52),
        ],
        new Color('#e7c89b').multiplyScalar(0.45 + 0.09 * cos(i * 2.1)),
      ];
    });
  }

  // The wheel on the quarterdeck is the last piece of polished brass.
  const hub: Point = [-3.98, 4.55, 0.72];
  spar([-3.98, 3.04, 0.54], [-3.98, 4.55, 0.54], 0.128, tar);
  spar([-3.98, 4.55, 0.49], [-3.98, 4.55, 0.94], 0.16, brass);
  for (let i = 0; i < 8; i++) {
    const a = (PI * i) / 4;
    spar(
      hub,
      [hub[0] + 0.96 * cos(a), hub[1] + 0.96 * sin(a), hub[2]],
      0.048,
      brass,
    );
  }
  shape.rings(42, 8, (u, a) => {
    const r = 0.73 + 0.073 * sin(a);
    return [
      [
        hub[0] + r * cos(2 * PI * u),
        hub[1] + r * sin(2 * PI * u),
        hub[2] + 0.07 * cos(a),
      ],
      brass,
    ];
  });

  // Tube sponges colonise the gunwales and the jagged edges of the break.
  for (let i = 0; i < 46; i++) {
    const x = 5.64 * sin(42.4 * i);
    const p = hull(x, Math.abs(x) < 2.3 ? 0.24 : 1, 1);
    for (let j = 0; j < 5; j++) {
      const h = 0.29 + 0.18 * sin(14 * i + j * 11);
      shape.rings(5, 7, (u, a) => {
        const rim = u === 0.8;
        const radius = u === 1 ? 0.034 : 0.064 + 0.017 * cos(u * 6);
        const v = u === 1 ? 0.72 : u * 1.25;
        return [
          [
            p[0] + radius * cos(a) + (0.1 + 0.1 * v) * cos(j * 2.4),
            p[1] + h * v,
            p[2] + radius * sin(a) + (0.1 + 0.1 * v) * sin(j * 2.4),
          ],
          new Color(
            u === 1
              ? '#402245'
              : rim
                ? '#ffcd63'
                : i % 2
                  ? '#ff4366'
                  : '#b753de',
          ),
        ];
      });
    }
  }
  return shape.geometry();
}

export function Marigold({
  uniforms,
}: {
  uniforms: { t: { value: number }; night: { value: number } };
}) {
  const geometry = useMemo(ship, []);
  return (
    <mesh
      position={[wreck.x, wreck.y, wreck.z]}
      rotation-y={wreck.yaw}
      geometry={geometry}
    >
      <shaderMaterial
        vertexColors
        side={DoubleSide}
        args={[{ uniforms }]}
        vertexShader={`
        uniform float t;
        varying vec3 world,local,n,tint;
        void main(){
          vec3 pos=position;
          float cloth=step(.19,color.g)*step(.11,color.b)*step(5.5,pos.y);
          float loose=cloth*smoothstep(0.,2.7,9.04+.148*pos.x-pos.y);
          pos.z+=loose*.25*sin(t*1.53+pos.x*2.7+pos.y*3.);
          pos.x+=loose*.14*cos(t*1.28+pos.y*2.);
          world=(modelMatrix*vec4(pos,1.)).xyz;
          local=position;
          tint=color;
          n=mat3(modelMatrix)*normal;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`}
        fragmentShader={`
        varying vec3 world,local,n,tint;
        ${waterLight}
        void main(){
          vec3 ray=world-cameraPosition;
          float d=length(ray);
          if(d>30.) discard;
          vec3 N=normalize(n)* (gl_FrontFacing?1.:-1.);
          float light=.48+.72*max(0.,dot(N,normalize(vec3(-.2,1.,.51))));
          float grain=sin(62.*local.y+5.*sin(local.x*3.+local.z*7.)+sin(local.x*15.));
          float moss=smoothstep(.86,1.9,sin(local.x*6.+local.y*2.)+sin(local.z*11.+local.y*9.)+.36*grain);
          vec3 base=mix(tint,vec3(.11,.29,.12),.66*moss);
          float caustics=caustic(world.xz+.57*world.y);
          vec3 c=base*(.9+.1*grain)*light*(1.+1.45*caustics)*vec3(.91,1.04,1.07);
          c*=smoothstep(-.4,3.,local.y)*(1.-.84*night);
          c+=smoothstep(.72,.99,tint.r)*vec3(.65,.27,.055)*(.34+.68*night);
          c=mix(c,oceanLight(ray/d),1.-exp(-.03*d)*(1.-smoothstep(10.,28.,d)));
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}
      />
    </mesh>
  );
}
