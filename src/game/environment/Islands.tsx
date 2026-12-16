import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
} from 'three';
import type { GameRuntime } from '../runtime';
import { caveEdge, caveShader, ceiling, pulseShader, clusters } from './grotto';
import { arches, coast, exterior, heights, shore, span } from './coast';
import { LandObstacles } from './obstacles';
import { Loft } from './geometry';
import { waterLight } from './underwaterLight';
import { skyPalette } from './light';

const { cos, sin, PI } = Math;
const tau = 2 * PI;

function ground() {
  const { width, rows, step, left, north } = coast;
  const points = new Float32Array(width * rows * 3);
  const indices: number[] = [];
  const deep: number[] = [];
  for (let i = 0; i < heights.length; i++) {
    const u = i % width,
      v = Math.floor(i / width);
    points[3 * i] = left + step * u;
    points[3 * i + 1] = heights[i];
    points[3 * i + 2] = north + step * v;
    if (v === rows - 1 || u === width - 1) continue;
    const j = i + width;
    const high = Math.max(
      heights[i],
      heights[j],
      heights[i + 1],
      heights[j + 1],
    );
    if (high < -29) continue;
    const list = high < -3.2 ? deep : indices;
    list.push(i, j, i + 1, i + 1, j, j + 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  // Share the normals at the tide line, then skip the seafloor entirely
  // when the camera is above the water.
  geo.setIndex(indices.concat(deep));
  geo.computeVertexNormals();
  return { geometry: geo, exposed: indices.length };
}

// Two continuous skins enclose the rock above the hollow. At the
// seaward lip they meet where the top plunges below the tunnel roof.
function vault() {
  const vertices: number[] = [],
    indices: number[] = [];
  const width = 91;
  for (let j = 0; j <= 128; j++)
    for (let i = 0; i < width; i++) {
      const x = 18 + i * coast.step,
        z = -96 + j * coast.step;
      const top = shore(x, z, exterior),
        lower = ceiling(x, z);
      const k = vertices.length / 3,
        prev = k - width * 2;
      vertices.push(x, Math.max(top, lower), z, x, lower, z);
      if (!i || !j || caveEdge(x - 0.2, z - 0.2) > 2.25 || z > -45) continue;
      const corners = [k, k - 2, prev, prev - 2];
      if (corners.every((n) => vertices[n * 3 + 1] === vertices[n * 3 + 4]))
        continue;
      for (const layer of [0, 1]) {
        const a = prev - 2 + layer,
          b = k - 2 + layer;
        indices.push(a, b, a + 2, a + 2, b, b + 2);
      }
    }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function plantsAndRocks() {
  const obstacles = new LandObstacles();
  for (const [x, z, h] of clusters) {
    const floor = shore(x, z);
    if (floor + h > 0) obstacles.add(x, floor - 0.2, z, h * 0.32, h);
  }
  let seed = 38127;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const stone = new Loft(),
    trees = new Loft();
  const grey = new Color('#737371');
  for (const a of arches) {
    stone.rings(140, 72, (u, v) => {
      const { x, y, z, angle, width } = span(a, u);
      const n =
        0.1 * sin(angle * 12 + sin(5 * v)) +
        0.08 * cos(v * 5 + u * 46) +
        0.05 * sin(113 * u + 11 * v) +
        0.033 * cos(287 * u - 21 * v);
      const r = width * (1 + n) * cos(v);
      return [
        [
          x + r * cos(angle),
          y + r * sin(angle),
          z + a.length * sin(v) * (1 + n),
        ],
        grey,
      ];
    });
  }
  // Stagger the blades of each rosette from upright new growth to leaves
  // bending back towards the ground. Keep the outlines open against sand.
  function bush(x: number, y: number, z: number, r: number) {
    const green = new Color().setHSL(
      0.19 + rand() * 0.094,
      0.59 + rand() * 0.32,
      0.105 + rand() * 0.145,
    );
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4 + x;
      const tint = green.clone().multiplyScalar(0.69 + rand() * 0.8);
      const width = (0.22 + 0.147 * rand()) * r;
      const len = (0.8 + rand() * 0.51) * r;
      const close = Math.abs(x) < 14 && z < -96;
      trees.rings(close ? 8 : 3, close ? 6 : 3, (u, k) => {
        const w = sin(k) * sin(PI * u) ** 0.65 * width;
        const f = len * u * (0.27 + 0.144 * i);
        const h = len * (u * 1.72 - u * u * (0.38 + 0.17 * i)) - 0.16;
        return [
          [
            x + f * cos(a) - w * sin(a),
            y +
              h -
              0.45 * Math.abs(w) +
              (close ? 0.024 * cos(k) * sin(PI * u) : 0),
            z + f * sin(a) + w * cos(a),
          ],
          tint
            .clone()
            .multiplyScalar(
              (0.19 + u * 1.29) * (close ? 0.74 + 0.22 * cos(k) : 1),
            ),
        ];
      });
    }
  }
  function palm(x: number, y: number, z: number, h: number) {
    const lean = rand() * tau,
      curve = 0.16 + rand() * 0.22;
    // Sample the leaning trunk from ankle to head height.
    for (const height of [0.1, 0.8, 1.5]) {
      const bend = trunkBend((height + 0.5) / (h + 0.5));
      obstacles.add(x + cos(lean) * bend, y, z + sin(lean) * bend, 0.22, h);
    }
    function trunkBend(u: number) {
      return curve * h * (u + 0.19 * sin(PI * u));
    }
    const trunk = new Color('#785136');
    const tipX = x + cos(lean) * curve * h,
      tipZ = z + sin(lean) * curve * h;
    trees.rings(23, 7, (u, a) => {
      const r = (0.145 + 0.11 * (1 - u) ** 3) * (0.98 + 0.07 * cos(69 * u));
      const bend = trunkBend(u);
      return [
        [
          x + cos(lean) * bend + r * cos(a),
          y - 0.5 + u * (h + 0.5),
          z + sin(lean) * bend + r * sin(a),
        ],
        trunk.clone().multiplyScalar(0.65 + 0.4 * sin(71 * u)),
      ];
    });
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4 + lean + rand() * 0.29;
      const len = (2.18 + rand() * 1.25) * Math.min(1, h / 5);
      const pitch = (i / 12) * 1.24 - 0.63;
      const tint = new Color().setHSL(
        0.19 + rand() * 0.06,
        0.56 + rand() * 0.29,
        0.16 + (0.15 * i) / 12,
      );
      // A tapering, recurved midrib with feathered leaflets on each side.
      for (const sign of [-1, 1]) {
        trees.rings(24, 3, (u, k) => {
          const edge = cos(k) < 0;
          const long = Math.round(u * 24) % 2 === 0;
          const w = edge ? sin(PI * u) ** 0.58 * (long ? 0.49 : 0.19) : 0;
          const f = len * u * (1 - 0.37 * pitch ** 2) + w * 0.38;
          const drop = (1.03 + pitch) * u - 1.42 * u * u;
          return [
            [
              tipX + cos(a) * f - sign * sin(a) * w,
              y + h + len * drop - w * 0.72 + 0.035 * cos(k),
              tipZ + sin(a) * f + sign * cos(a) * w,
            ],
            tint.clone().multiplyScalar(0.72 + rand() * 0.55),
          ];
        });
      }
    }
  }
  for (let i = 0; i < 8700; i++) {
    const x = -95 + rand() * 165,
      z = -129 + rand() * 84;
    const y = shore(x, z, exterior);
    if (y < -1.6) continue;
    // Keep an open walking trail and a clear lip above the falls.
    if (z < -97 && Math.abs(x) < 2.32 + 0.46 * sin(z * 0.56)) continue;
    if (Math.abs(x + 7.7) < 1.9 && Math.abs(z + 109) < 1.9) continue;
    const slope = Math.hypot(
      shore(x + 0.6, z, exterior) - y,
      shore(x, z + 0.6, exterior) - y,
    );
    if (y > 1.3 && slope < 1.38 && rand() > 0.12) {
      const size = 0.47 + rand() * 1.2;
      if (y < 5.8 && slope < 0.49 && rand() < 0.114)
        palm(x, y, z, 3.8 + rand() * 5);
      else {
        // Leaves can brush the player, but the dense centre is solid.
        obstacles.add(x, y, z, size * 0.76, size * 1.3);
        bush(x, y, z, size);
      }
    } else if (slope > 0.48 && rand() < 0.34) {
      const r = 0.34 + rand() * 0.91;
      if (y >= 0) obstacles.add(x, y - r * 0.83, z, r * 0.9, r * 1.87);
      stone.rings(5, 8, (u, a) => {
        const radius = r * sin(u * PI) * (0.78 + 0.36 * rand());
        return [
          [x + radius * cos(a), y + r * (u * 1.87 - 0.83), z + radius * sin(a)],
          grey,
        ];
      });
    }
  }
  for (const a of arches.slice(0, 2)) {
    for (let i = 0; i < 45; i++) {
      const { x, y, z, width } = span(a, 0.16 + 0.68 * rand());
      bush(
        x,
        y + width * 0.73,
        z + (rand() - 0.5) * a.length * 1.26,
        0.39 + rand() * 0.75,
      );
    }
  }
  return { obstacles, stone: stone.geometry(), trees: trees.geometry() };
}

const vertex = /* glsl */ `
  varying vec3 world,N,tint;
  uniform float t,wind;
  uniform float foliage;
  void main(){
    world=position;
    #ifdef USE_COLOR
      tint=color;
    #else
      tint=vec3(1.);
    #endif
    if(foliage>.5){
      float flutter=sin(t*2.2+position.x*.57+position.z*.41)+.37*sin(5.*t+position.y*1.2);
      world.x+=flutter*(.036+.113*wind)*smoothstep(.2,6.,position.y);
    }
    N=normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const fragment = /* glsl */ `
  varying vec3 world,N,tint;
  uniform float foliage,rock,submerged,cover,vault;
  uniform vec3 person;
  uniform float bearing,stance;
  float limb(vec2 p,vec2 a,vec2 b,float width){
    vec2 d=b-a;
    float f=clamp(dot(p-a,d)/max(.001,dot(d,d)),0.,1.);
    return 1.-smoothstep(width*.66,width+.072,length(p-a-f*d));
  }
  ${caveShader}
  ${pulseShader}
  ${waterLight}
  ${skyPalette}
  float hash(vec2 p){
    vec3 n=fract(p.xyx*vec3(.103,.109,.137));
    n+=dot(n,n.yzx+17.1);
    return fract((n.x+n.y)*n.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  void main(){
    vec3 ray=world-cameraPosition;
    float d=length(ray);
    ray/=d;
    if(submerged>.5 && d>30. && caveLight(world.xz)<.1)discard;
    if(submerged<.5 && world.y< -3.2)discard;
    vec3 n=normalize(N);
    if(dot(n,ray)>0.)n=-n;
    vec2 p=world.xz+world.y*vec2(.48,.84);
    float h=world.y;
    float speck=noise(p*12.)*.48+noise(p*33.)*.31+noise(p*84.)*.21;
    float scatter=noise(p*1.5)*.57+noise(p*4.2)*.28+speck*.15;
    vec3 lightDir=normalize(vec3(sunlight.x,.39+uDay*.45,sunlight.z));
    float brightness=max(0.,dot(n,lightDir));
    float sun=(1.-cover*.82)*(1.-night*.8);
    vec3 light=mix(vec3(1.,.51,.22),vec3(1.,.93,.74),uDay);
    vec3 sky=mix(vec3(.39,.30,.34),vec3(.44,.62,.75),uDay);
    vec3 c=tint;
    if(foliage<.5){
      float stratum=h*3.1+scatter*2.+noise(world.xz*.58)*2.;
      float seam=pow(.5+.5*sin(stratum),6.);
      float stripe=pow(abs(sin(p.x*3.+scatter*5.+world.z*2.)),6.);
      vec3 basalt=mix(vec3(.032,.025,.032),vec3(.36,.29,.238),smoothstep(.19,.89,scatter));
      basalt*=.43+.94*speck-.23*seam-.25*stripe;
      float green=smoothstep(.39,.68,scatter*.6+n.y*.48+noise(world.xz*1.8)*.21);
      vec3 moss=mix(vec3(.024,.068,.015),vec3(.19,.38,.034),speck);
      c=mix(basalt,moss,green*smoothstep(.5,2.2,h));
      float trail=(1.-smoothstep(.72,2.,abs(world.x+.49*sin(.56*world.z))+scatter*.55))*smoothstep(100.,106.,-world.z)*(1.-smoothstep(117.,122.,-world.z));
      c=mix(c,vec3(.39,.227,.098)*(.64+.6*speck),trail*.86);
      float beach=(1.-rock)*smoothstep(.72,.975,n.y)*(1.-smoothstep(1.35,2.53,h+scatter*.62));
      vec3 sand=vec3(1.,.843,.55)*(.67+.48*speck)*(.57+.43*smoothstep(-.36,1.04,h));
      c=mix(c,sand,beach);
      c*=.64+.36*smoothstep(-.38,.68,h);
      if(h<0. && submerged>.5){
        c=mix(c,vec3(.043,.21,.17),green*.36);
        c+=vec3(.25,.33,.23)*smoothstep(.5,.96,n.y)*speck;
      }
    }else{
      c*=.24+1.24*scatter;
      brightness=max(brightness,.43*abs(dot(n,lightDir)));
    }
    float shade=.29+.55*smoothstep(-.78,.94,n.y);
    float tunnel=(1.-smoothstep(4.,11.,abs(world.x)))*(1.-smoothstep(6.,13.,abs(world.z+68.)));
    float overhead=tunnel*(1.-smoothstep(5.,11.,h));
    c*=sky*shade*(1.-night*.8)+light*sun*(brightness*1.53+.15);
    c*=1.-overhead*.68;
    if(foliage<.5 && h>7.5 && abs(world.x)<3.){
      c=mix(c,vec3(.17,.135,.102)*(.52+speck)*(.45+brightness*sun),smoothstep(118.,123.,-world.z));
    }
    if(foliage<.5 && rock<.5 && n.y>.78 && h>-.23 && h<.76){
      // A film of water catches the sky as the last wave draws back.
      float wash=.24+.11*sin(3.25*h-1.91*t+.22*sin(world.x*1.7+.23*world.z));
      float sheen=1.-smoothstep(wash-.06,wash+.22,h+.13*(speck-.5));
      float angle=1.-max(0.,dot(-ray,n));
      vec3 glint=light*sun*pow(max(0.,dot(reflect(ray,n),lightDir)),48.);
      c=mix(c,c*.74+sky*.46*angle*angle+glint*.63,sheen);
    }
    if(foliage<.5 && stance>.03 && distance(world,person)<5.){
      vec2 p=world.xz-person.xz;
      vec2 axis=vec2(cos(bearing),-sin(bearing));
      vec2 s=-sunlight.xz*(1.68-.76*uDay);
      float body=limb(p,.76*s,1.39*s,.213);
      body=max(body,limb(p,1.44*s,1.58*s,.122));
      for(int i=0;i<2;i++){
        float side=float(i)*2.-1.;
        body=max(body,limb(p,axis*side*.117,.83*s+axis*side*.094,.081));
        body=max(body,limb(p,.81*s+axis*side*.3,1.32*s+axis*side*.225,.074));
      }
      float contact=exp(-dot(p,p)*7.);
      c*=1.-stance*clamp(body*(.58-.31*cover)+contact*.47,0.,.82);
    }
    if(foliage<.5 && h>-.2 && n.y>.66){
      float crowns=noise(world.xz*.78+vec2(h*.32,t*.015))*.69+noise(p*6.)*.31;
      c*=1.-sun*.56*smoothstep(.35,.68,crowns)*smoothstep(.38,1.3,h);
    }
    if(submerged>.5){
      float caustics=caustic(world.xz+h*vec2(.38,.47));
      c*=vec3(.35,.91,1.)*(1.+caustics*.91*max(0.,n.y));
      c=mix(c,oceanLight(ray),1.-exp(-d*.043)*(1.-smoothstep(9.,29.,d)));
    }else{
      vec3 mist=palette(vec3(.5,.21,.21),vec3(.24,.49,.64),vec3(.019,.032,.066));
      mist=mix(mist,vec3(.22,.31,.39)*(1.-night*.87),cover);
      float depth=exp(-d*(.0021+cover*.009))*(1.-smoothstep(210.,410.,d));
      c=mix(mist,c,depth);
      // Match the background of the surface transmission window at the
      // depth where the island mesh is culled.
      c=mix(c,deepBackground(),smoothstep(.08,3.1,-h));
    }
    float cave=caveLight(world.xz);
    if(cave>0. && foliage<.5 && (vault<.5 || N.y<0. || dot(N,ray)>0.)){
      vec2 uv=world.xz+h*vec2(.62,.27);
      float vein=noise(uv*1.35+scatter*2.);
      vec2 grainUV=mix(world.xy,world.zy,step(abs(n.z),abs(n.x)));
      if(abs(n.y)>.68)grainUV=world.xz;
      float fleck=noise(grainUV*11.4)*.58+noise(grainUV*32.1)*.42;
      float beads=smoothstep(.76,1.04,fleck+.17*vein)*smoothstep(.42,.77,vein);
      vec3 algae=mix(vec3(.006,.43,.95),vec3(.12,.98,.69),vein);
      float pulse=.68+.32*cos(t*1.28+world.x*.76+world.z*.41);
      float light=exp(-abs(h)*.38);
      vec3 basalt=mix(vec3(.004,.003,.021),vec3(.025,.028,.12),scatter);
      basalt*=.29+speck+light*.61;
      basalt+=algae*bloomAt(world,t)*(.08+beads*4.);
      basalt+=algae*(beads*(.27+1.6*pulse)+light*.065*vein);
      basalt+=vec3(.018,.11,.21)*light*caustic(uv*.52)*(.4+scatter);
      float sand=(1.-rock)*smoothstep(.68,.94,n.y)*smoothstep(-2.,.25,h);
      basalt=mix(basalt,vec3(.14,.22,.33)*(.52+speck)+algae*beads,sand);
      float purple=distance(world.xz,vec2(41.,-83.));
      float blue=distance(world.xz,vec2(30.,-83.));
      float base=min(purple,blue);
      basalt*=.43+.57*smoothstep(.41,2.,base);
      basalt+=(vec3(.28,.016,.64)*exp(-purple*.8)+vec3(.003,.39,.61)*exp(-blue*.76))*smoothstep(.8,1.74,base);
      basalt+=vec3(.04,.44,.72)*exp(-abs(h-.08)*5.)*vein;
      basalt+=vec3(.02,.22,.36)*exp(-distance(world,person)*.75);
      basalt=mix(basalt,vec3(.005,.03,.095),smoothstep(5.,34.,d)*.84);
      c=mix(c,basalt,cave);
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function Islands({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const meshes = useMemo(() => {
    const { obstacles, stone, trees } = plantsAndRocks();
    const shared = {
      uPulse: { value: runtime.pulse },
      person: { value: runtime.playerPosition },
      bearing: { value: 0 },
      stance: { value: 0 },
      t: { value: 0 },
      night: { value: 0 },
      sunlight: { value: runtime.light.direction },
      uSunDirection: { value: runtime.light.direction },
      uDay: { value: 0 },
      uNight: { value: 0 },
      cover: { value: 0 },
      wind: { value: 0 },
      submerged: { value: 0 },
    };
    const terrain = ground();
    const parts = [terrain.geometry, stone, trees, vault()].map(
      (geometry, i) => ({
        geometry,
        uniforms: {
          ...shared,
          foliage: { value: Number(i === 2) },
          rock: { value: Number(i === 1 || i === 3) },
          vault: { value: Number(i === 3) },
        },
      }),
    );
    return { obstacles, parts, shared, terrain, trees };
  }, [runtime]);
  useLayoutEffect(() => {
    runtime.obstacles = meshes.obstacles;
    return () => {
      delete runtime.obstacles;
    };
  }, [runtime, meshes]);
  useFrame(({ camera }) => {
    const u = meshes.shared;
    u.bearing.value = runtime.playerYaw;
    u.stance.value = runtime.landing.flight ? 0 : runtime.landing.upright;
    u.night.value = u.uNight.value = runtime.light.night;
    u.uDay.value = runtime.light.day;
    u.t.value = runtime.time;
    u.wind.value = runtime.weather.gust;
    u.cover.value = runtime.weather.cover;
    u.submerged.value = Number(runtime.underwater);
    meshes.terrain.geometry.setDrawRange(
      0,
      runtime.underwater ? Infinity : meshes.terrain.exposed,
    );
    meshes.trees.setDrawRange(0, runtime.underwater ? 0 : Infinity);
    group.current!.visible =
      !runtime.underwater ||
      (camera.position.z < -7 &&
        camera.position.z > -173 &&
        Math.abs(camera.position.x) < 129);
  });
  return (
    <group ref={group}>
      {meshes.parts.map(({ geometry, uniforms }, i) => (
        <mesh key={i} geometry={geometry}>
          <shaderMaterial
            args={[{ uniforms }]}
            vertexColors={i === 2}
            side={DoubleSide}
            vertexShader={vertex}
            fragmentShader={fragment}
          />
        </mesh>
      ))}
    </group>
  );
}
