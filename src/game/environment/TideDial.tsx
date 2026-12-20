import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, DoubleSide, Group, Vector3 } from 'three';
import type { GameRuntime } from '../runtime';
import { dial } from './secrets';
import { Loft } from './geometry';
import { waterLight } from './underwaterLight';

// A terraced plinth stays below the dive limit. Only projected light
// reaches into the swimming lane, so the swimmer can pass through it.
function plinth() {
  const stone = new Loft();
  const stages = [
    [-42, 2.1],
    [-32, 2.1],
    [-31.9, 1.8],
    [-31.45, 1.8],
    [-31.4, 2],
    [-31, 2],
    [-30.9, 1.65],
    [-30.6, 1.65],
    [-30.5, 0],
  ];
  stone.rings(stages.length - 1, 48, (u, a) => {
    const [y, r] = stages[Math.round(u * (stages.length - 1))];
    const radius = r * (1 + 0.045 * Math.cos(12 * a));
    return [
      [Math.cos(a) * radius, y, Math.sin(a) * radius],
      new Color(y === -31.4 || y === -30.6 ? '#dca95e' : '#46787a'),
    ];
  });
  return stone.geometry();
}
export function TideDial({ runtime: r }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const stone = useMemo(plinth, []);
  const origin = useMemo(() => new Vector3(dial.x, dial.y, dial.z), []);
  const uniforms = useMemo(
    () => ({
      t: { value: 0 },
      night: { value: 0 },
      sunlight: { value: r.light.direction },
      pulse: { value: 0 },
    }),
    [r],
  );
  useFrame(({ camera }) => {
    const visible =
      r.underwater && camera.position.distanceToSquared(origin) < 32 ** 2;
    group.current!.visible = visible;
    if (!visible) return;
    uniforms.t.value = r.time;
    uniforms.night.value = r.light.night;
    uniforms.pulse.value = Math.max(
      0,
      1 - r.playerPosition.distanceTo(origin) / 6,
    );
  });
  return (
    <group ref={group} position={[dial.x, 0, dial.z]}>
      <mesh geometry={stone}>
        <shaderMaterial
          vertexColors
          side={DoubleSide}
          args={[{ uniforms }]}
          vertexShader={`
 varying vec3 world,n,tint;
 void main(){world=(modelMatrix*vec4(position,1.)).xyz;n=normal;tint=color;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`}
          fragmentShader={`${waterLight}
 varying vec3 world,n,tint;
 void main(){
 vec3 ray=world-cameraPosition;
 vec3 c=tint*(.32+.25*abs(n.y)+caustic(world.xz)*.24);
 gl_FragColor=vec4(mix(c,oceanLight(normalize(ray)),smoothstep(3.,25.,length(ray))),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`}
        />
      </mesh>
      <mesh position={[0, dial.y, 0]}>
        <planeGeometry args={[7, 7]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          side={DoubleSide}
          args={[{ uniforms }]}
          vertexShader={`varying vec2 p; varying float d;
 void main(){p=position.xy;vec4 v=modelViewMatrix*vec4(position,1.);d=length(v.xyz);gl_Position=projectionMatrix*v;}`}
          fragmentShader={`varying vec2 p; varying float d; uniform float t,pulse;
 float line(float x,float w){return 1.-smoothstep(w,w+max(.012,fwidth(x)),abs(x));}
 void main(){
 float r=length(p),a=atan(p.y,p.x);
 float glow=.5+.5*cos(3.*a-t);
 float ring=line(r-2.65,.025)+line(r-2.38,.012)+line(r-2.83,.009);
 float ticks=line(sin(a*24.+t*.36),.10)*step(2.42,r)*step(r,2.59);
 float star=line(r-(.31+1.86*pow(abs(cos(a*2.-t*.21)),14.)),.021);
 float halo=exp(-6.*abs(r-2.65))*.38+exp(-r*r*5.)*.9;
 float wave=line(r-fract(t*.42)*3.,.018)*pulse;
 vec3 c=mix(vec3(.19,.89,1.),vec3(1.,.79,.34),clamp(star+ticks+pulse*.5,0.,1.));
 float alpha=(ring*(.48+.38*glow)+ticks+star+halo+wave)*(1.-smoothstep(13.,29.,d));
 gl_FragColor=vec4(c,clamp(alpha,0.,1.));
 }`}
        />
      </mesh>
    </group>
  );
}
