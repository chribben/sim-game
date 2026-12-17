import { channelX, channelDepth, mouthZ } from '../ocean/current';
import { usePreset } from '../quality';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
} from 'three';
import type { GameRuntime } from '../runtime';

// A spindle with a forked tail. The textured sardines in Wildlife take over
// the close passes. This mesh keeps a whole shoal in a single draw call.
function silverFish() {
  const geo = new BufferGeometry();
  const vertices: number[] = [],
    indices: number[] = [];
  for (const [x, r] of [
    [-0.35, 0.018],
    [-0.18, 0.065],
    [0.13, 0.089],
    [0.34, 0.068],
    [0.49, 0.005],
  ]) {
    const j = vertices.length / 3;
    vertices.push(
      x,
      r,
      0,
      x,
      0.2 * r,
      0.54 * r,
      x,
      -r,
      0,
      x,
      0.2 * r,
      -0.54 * r,
    );
    if (j)
      for (let k = 0; k < 4; k++) {
        const a = j + k,
          b = j + ((k + 1) % 4);
        indices.push(a - 4, b - 4, a, b - 4, b, a);
      }
  }
  vertices.push(-0.35, 0, 0, -0.52, 0.12, 0, -0.465, 0, 0, -0.52, -0.12, 0);
  indices.push(20, 21, 22, 20, 22, 23);
  geo.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  return geo;
}

const vertex = /* glsl */ `
  uniform float t,night;
  uniform vec3 swimmer;
  uniform vec4 whale[8];
  varying vec3 pigment;
  float random(float x){
    x=fract(x*.1031);x*=x+33.33;
    return fract(x*(x+x));
  }
  // Divert around a body and turn into the flow along its sides. Use the
  // same unperturbed orbit each frame so the two streams reunite smoothly.
  void steer(inout vec3 p,inout vec3 tangent,vec3 obstacle,vec3 radii,float weight){
    vec3 d=(p-obstacle)/radii;
    float r=length(d);
    float turn=weight*(1.-smoothstep(.48,1.56,r));
    vec3 n=d/max(.002,r);
    p+=turn*max(0.,1.24-r)*n*radii;
    tangent-=n*dot(n,tangent)*turn*.92;
    tangent.y+=turn*.49*n.y;
  }
  void main(){
    float i=float(gl_InstanceID);
    float seed=random(i+2.);
    float shell=pow(.04+.96*random(i+492.),.36);
    float latitude=2.*random(i+163.)-1.;
    float ring=sqrt(1.-latitude*latitude);
    float phase=i*2.399963+t*(.49+.12*seed)+latitude*.68;
    float a=phase+.21*sin(phase*2.-t*.62);
    float pulse=sin(a*2.+t*.73);
    vec3 centre=modelMatrix[3].xyz;
    vec3 p=centre+shell*vec3(6.6*ring*sin(a),3.24*latitude+1.12*ring*pulse,3.54*ring*cos(a));
    p.y+=.31*sin(a*3.+t*.83+shell)+.46*sin(p.x*.62+t*.28);
    vec3 heading=vec3(6.6*cos(a),1.78*cos(2.*a+t*.73),-3.54*sin(a));
    vec3 spine=whale[0].xyz-whale[6].xyz;
    vec3 rel=p-whale[6].xyz;
    float u=clamp(dot(rel.xy,spine.xy)/max(.01,dot(spine.xy,spine.xy)),0.,1.);
    vec3 body=whale[6].xyz+u*spine;
    float pass=1.-smoothstep(3.,10.,abs(body.z-p.z));
    // Open a lane in front of the rostrum. The upper and lower halves
    // peel away in opposite directions and catch the light as they bank.
    float split=pass*(1.-smoothstep(1.12,3.65,abs(body.y-p.y)))*
      (1.-smoothstep(0.,3.7,abs(body.x-p.x)));
    float bank=tanh((p.y-body.y+.12*(seed-.5))*3.4);
    p.y+=bank*split*1.98;
    heading.y+=bank*split*3.1;
    steer(p,heading,body,vec3(2.,2.,2.25),pass);
    steer(p,heading,swimmer,vec3(2.,1.43,2.1),1.);
    steer(p,heading,cameraPosition,vec3(1.8),1.);
    p.y=clamp(p.y,-10.1,-1.45);
    vec3 f=normalize(heading);
    vec3 side=normalize(cross(f,vec3(0,1,0)));
    vec3 up=cross(side,f);
    float roll=.2*sin(a*3.+t)+split*bank*.65+.16*sin(seed*19.+t*3.);
    vec3 face=side*cos(roll)+up*sin(roll);
    float tail=sin(t*(11.+seed*4.)+i+position.x*5.)*max(0.,-position.x)*.23;
    // Thin out distant specks before dropping the entire draw call.
    float size=(.21+.132*seed)*(1.-smoothstep(19.,26.,distance(cameraPosition,p)));
    vec3 world=p+size*(position.x*f+(position.z+tail)*face+position.y*up);
    vec3 view=cameraPosition-world;
    float d=length(view);
    view/=d;
    vec3 halfVector=normalize(view+vec3(-.29,.87,-.4));
    float glint=pow(abs(dot(halfVector,face)),22.);
    float broad=abs(dot(view,face));
    float flank=1.-smoothstep(.008,.088,abs(position.y));
    float silver=.19+.71*broad*broad+glint*3.6;
    pigment=mix(vec3(.018,.079,.13),vec3(.69,.94,1.)*silver,flank*(.62+.38*seed));
    pigment*=.3+.7*smoothstep(-10.,-3.,p.y);
    pigment=mix(pigment,vec3(.006,.111,.16),smoothstep(4.,24.,d));
    pigment*=1.-.86*night;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

export function BaitBall({ runtime }: { runtime: GameRuntime }) {
  const { fish } = usePreset();
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(silverFish, []);
  const uniforms = useMemo(
    () => ({
      t: { value: 0 },
      night: { value: 0 },
      swimmer: { value: runtime.playerPosition },
      whale: { value: runtime.whaleProfile },
    }),
    [runtime],
  );
  useFrame(({ camera }) => {
    const group = mesh.current!;
    group.visible = runtime.underwater;
    if (!group.visible) return;
    const t = runtime.time - runtime.encounterStart;
    uniforms.t.value = t;
    uniforms.night.value = runtime.light.night;
    // The shoal stays over the canyon as the player swims through it.
    group.position.set(
      1.6 * Math.sin(0.28 * t),
      -5.94 + 0.54 * Math.sin(0.41 * t),
      -11.62 + 1.15 * Math.sin(0.36 * t),
    );
    // Reuse the same shoal draw call between arches, far outside the
    // opening encounter. The fish part around both swimmer and lens.
    if (camera.position.z > 60) {
      const school = camera.position.z > mouthZ - 53 ? 26 : 81;
      group.position.set(
        channelX(school),
        -channelDepth(school),
        mouthZ - school,
      );
    }
    group.visible = group.position.distanceToSquared(camera.position) < 34 * 34;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, fish]}
      frustumCulled={false}
    >
      <shaderMaterial
        args={[{ uniforms }]}
        side={DoubleSide}
        vertexShader={vertex}
        fragmentShader={`
      varying vec3 pigment;
      void main(){
        gl_FragColor=vec4(pigment,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}
      />
    </instancedMesh>
  );
}
