import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Points } from 'three';
import { createOceanSample, sampleOcean } from '../ocean/waves';
import type { GameRuntime } from '../runtime';

const drops = 870;

export function Spray({ runtime }: { runtime: GameRuntime }) {
  const pool = runtime.impacts;
  const points = useRef<Points>(null);
  const { uniforms, positions } = useMemo(
    () => ({
      uniforms: {
        impacts: { value: pool },
        motion: { value: runtime.impactMotion },
        clockTime: { value: 0 },
        night: { value: 0 },
        below: { value: 0 },
        pixels: { value: 0 },
      },
      positions: new Float32Array(pool.length * drops * 3),
    }),
    [pool, runtime],
  );

  const sample = useMemo(createOceanSample, []);
  // A planing swimmer throws spray from both shoulders. Ordinary strokes
  // leave a short trail of foam in the ocean shader instead.
  useFrame(() => {
    const surf = runtime.surf;
    if (!surf.active || surf.air || runtime.time < surf.sprayAt) return;
    const surface = sampleOcean(
      runtime.playerPosition.x,
      runtime.playerPosition.z,
      runtime.time,
      runtime.waveScale,
      sample,
      runtime.swells,
    );

    surf.sprayAt = runtime.time + 0.095;
    const forwardX = -Math.sin(runtime.playerYaw);
    const forwardZ = -Math.cos(runtime.playerYaw);
    for (const side of [-1, 1]) {
      const i = runtime.impactIndex;
      const power =
        (surf.outer ? 0.52 : 0.39) + 0.24 * Math.max(0, -side * surf.turn);
      runtime.impacts[i].set(
        runtime.playerPosition.x - forwardZ * side * 0.34,
        runtime.playerPosition.z + forwardX * side * 0.34,
        runtime.time,
        power,
      );
      runtime.impactMotion[i].set(
        runtime.playerVelocity.x,
        runtime.playerVelocity.z,
        surface.height + 0.08,
        side * 0.56,
      );
      runtime.impactIndex = (i + 1) % runtime.impacts.length;
    }
  }, -44);

  useFrame(({ size, viewport }) => {
    uniforms.clockTime.value = runtime.time;
    uniforms.night.value = runtime.light.night;
    uniforms.below.value = Number(runtime.underwater);
    uniforms.pixels.value = size.height * viewport.dpr;
    points.current!.visible = pool.some(
      (p) => p.w > 0 && runtime.time - p.z < 2.8,
    );
  }, -25);

  return (
    <points ref={points} frustumCulled={false} renderOrder={12}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <shaderMaterial
        args={[{ uniforms }]}
        transparent
        depthWrite={false}
        vertexShader={`
          uniform vec4 impacts[${pool.length}],motion[${pool.length}];
          uniform float clockTime,below,pixels;
          varying float opacity,mist,light,stretch;
          varying vec2 direction;
          float hash(vec2 p){
            vec3 n=fract(p.xyx*vec3(.1031,.11369,.13787));
            return fract(dot(n,n.yzx+19.19)*17.71);
          }

          void main(){
            int index=gl_VertexID/${drops};
            vec4 source=impacts[index], m=motion[index];
            float age=clockTime-source.z;
            float power=source.w;
            gl_Position=vec4(2.,2.,2.,1.);
            gl_PointSize=1.;
            if(age>2.8 || power==0.)return;
            // The signed fan width controls spread and droplet count.
            // A zero direction is the calf's small, radial puff.
            float width=m.w==0. ? 1. : abs(m.w);
            if(float(gl_VertexID % ${drops})>=${drops}.*width*width)return;

            // Neighbouring droplets share launch directions. Each flank
            // throws fans of water outward with some forward momentum.
            float seed=float(gl_VertexID);
            vec3 rnd=vec3(hash(vec2(seed,1)),hash(vec2(seed,2)),hash(vec2(seed,3)));
            float fan=floor(seed/37.);
            float angle=hash(vec2(fan,4));
            float energy=hash(vec2(fan,7));
            // Riders supply a velocity, other splashes a unit heading.
            // Carry the droplets forward so the rising face doesn't bury them.
            float pace=length(m.xy);
            vec2 forward=m.xy/max(1.,pace);
            vec2 side=vec2(-m.y,m.x)*(m.w==0. ? sign(rnd.y-.5) : m.w);
            mist=step(1.-.21*width*width,rnd.z);
            float jet=step(1.-.59*width,rnd.z)*(1.-mist);
            age-=power*(.076*angle+.055*rnd.x+.14*mist*rnd.y);
            if(age<0.)return;

            float lateral=1.1+2.35*angle+.77*rnd.y;
            float along=.48+3.65*(angle-.5)+1.2*(rnd.x-.5);
            vec2 velocity=power*(side*lateral+forward*along);
            float speed=power*(1.55+2.45*energy+2.35*rnd.y);
            if(pace>1.5){
              velocity+=m.xy*(.62+.23*rnd.z);
              speed+=1.35;
            }
            vec2 origin=source.xy + power*(forward*(rnd.x-.5)*.81+side*.21*rnd.z);
            vec2 xz=origin+velocity*age/(1.+.28*age);
            float height=(speed-4.905*age)*age;
            float size=power*(.009+.026*rnd.z+.01*rnd.y);
            opacity=(.45+.48*rnd.x)*(1.-smoothstep(.76,2.04,age));
            light=.5+.46*rnd.y;

            if(jet>.5){
              // A thick, short-lived sheet at the root of each fan.
              height*=.74;
              size=power*(.048+.073*rnd.x+.041*age);
              opacity=.4*(1.-smoothstep(.19,1.02,age));
            }
            if(mist>.5){
              // Finer spray loses momentum and drifts downwind.
              float drift=1.-exp(-2.2*age);
              xz=origin+velocity*(.39*drift)+vec2(.65,.17)*age;
              height=power*(.18+1.9*rnd.x*energy)*drift-.32*age*age;
              size=power*(.24+.32*rnd.y+.42*age);
              opacity=.056*width*width*(1.-smoothstep(.34,1.72,age/width));
            }
            if(below>.5){
              height=-power*(.19+1.6*rnd.y)*sin(min(3.14,age*1.17));
              xz=origin+velocity*(.17+.28*age);
              opacity=mix(.56,.066,mist)*(1.-smoothstep(.18,2.66,age));
              size*=.8;
            }else if(height<-.06)return;
            if(opacity<.003)return;

            vec4 mv=viewMatrix*vec4(xz.x,m.z+height,xz.y,1.);
            vec3 travel=mat3(viewMatrix)*vec3(velocity.x,speed-9.81*age,velocity.y);
            direction=normalize(vec2(travel.x,-travel.y)+vec2(.0001));
            stretch=(1.-mist)*(1.-jet)*(1.-below)*min(2.2,length(travel.xy)*.27);
            light*=.66+.34*smoothstep(0.,1.4,height);
            gl_Position=projectionMatrix*mv;
            gl_PointSize=clamp(pixels*size*(1.+stretch)/max(.1,-mv.z),1.25,64.);
          }
        `}
        fragmentShader={`
          varying float opacity,mist,light,stretch;
          varying vec2 direction;
          uniform float night;
          void main(){
            vec2 p=gl_PointCoord-.5;
            vec2 uv=vec2(dot(p,direction),dot(p,vec2(direction.y,-direction.x))*(1.+stretch));
            float d=length(uv);
            if(d>.5)discard;
            float alpha=opacity*(1.-smoothstep(.16*(1.-mist),.5,d));
            vec3 tint=mix(vec3(.54,.72,.79),vec3(1.,.985,.94),light);
            gl_FragColor=vec4(mix(tint,vec3(.28,.83,1.)*light,night),alpha);
          }
        `}
      />
    </points>
  );
}
