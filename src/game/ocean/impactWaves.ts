import { MathUtils, Vector4 } from 'three';
import type { OceanSample } from './waves';

// One traveling wave train per takeoff or landing, independent of how many
// parts of the body throw spray. Distances are in metres, speeds in m/s.
const pulses = {
  sip: { height: 0.019, speed: 1.13, width: 0.18, span: 0.12, life: 1.47 },
  breach: { height: 1.52, speed: 4.65, width: 1.24, span: 4.4, life: 7.6 },
  launch: { height: 0.39, speed: 3.25, width: 0.89, span: 1.52, life: 4.6 },
  dive: { height: 0.07, speed: 2.1, width: 0.49, span: 0.52, life: 1.9 },
  leap: { height: 0.04, speed: 1.85, width: 0.44, span: 0.38, life: 1.5 },
};
type Pulse = keyof typeof pulses;

const capacity = 10;
const vectors = () => Array.from({ length: capacity }, () => new Vector4());
const { smoothstep } = MathUtils;

export class ImpactWaves {
  private events: {
    start: number;
    kind: Pulse;
    x: number;
    z: number;
    yaw: number;
  }[] = [];
  private origins = vectors();
  private shapes = vectors();
  private froth = vectors();
  private rates = vectors();
  readonly uniforms = {
    uImpactCount: { value: 0 },
    uImpactOrigins: { value: this.origins },
    uImpactShapes: { value: this.shapes },
    uImpactFoam: { value: this.froth },
  };

  emit(kind: Pulse, x: number, z: number, yaw: number, start: number) {
    if (this.events.length === capacity) this.events.shift();
    this.events.push({ kind, x, z, yaw, start });
  }

  clear() {
    this.events.length = 0;
    this.uniforms.uImpactCount.value = 0;
  }

  // Pack only live waves. The controller, water mesh and animal waterlines
  // all use these same coefficients during the frame.
  update(time: number) {
    let count = 0;
    for (let i = this.events.length - 1; i >= 0; i--) {
      const { kind, x, z, yaw, start } = this.events[i];
      const { height, width, span, speed, life } = pulses[kind];
      const age = time - start;
      if (age >= life) {
        this.events.splice(i, 1);
        continue;
      }
      if (age < 0) continue;
      const rise = 0.34 * width;
      const u = Math.min(1, age / rise);
      const v = Math.max(0, (age / life - 0.57) / 0.43);
      const attack = u * u * (3 - 2 * u);
      const release = 1 - v * v * (3 - 2 * v);
      const decay = height * Math.exp((-2.02 * age) / life);
      const amplitude = attack * release * decay;
      const rate =
        decay *
          (((6 * u * (1 - u)) / rise) * release -
            (attack * 6 * v * (1 - v)) / (0.43 * life)) -
        (amplitude * 2.02) / life;
      const radius = 0.6 * width + speed * age;
      this.origins[count].set(x, z, Math.cos(yaw), -Math.sin(yaw));
      this.shapes[count].set(radius, width + 0.21 * age, amplitude, span);
      this.rates[count].set(speed, 0.21, rate, 0);
      // A thin trace of bubbles marks even a shallow dolphin entry.
      // Larger impacts already saturate the water at the contact point.
      this.froth[count].set(
        width * (1.05 + 1.52 * Math.sqrt(age)),
        (1 - smoothstep(age, 0.15, life * 0.84)) *
          Math.min(1, Math.sqrt(height) * 1.65),
        attack *
          (1 - smoothstep(age, 0.38, life * 0.65)) *
          Math.min(1.02, height * 2.4),
        kind === 'breach' ? 1 : 0,
      );
      count++;
    }
    this.uniforms.uImpactCount.value = count;
  }

  // Called on the unnormalized ocean normal. Compress distance along the
  // flank so a broadside landing sends a long curved crest toward the player.
  apply(x: number, z: number, sample: OceanSample) {
    for (let i = 0; i < this.uniforms.uImpactCount.value; i++) {
      const { x: ox, y: oz, z: fx, w: fz } = this.origins[i];
      const { x: radius, y: width, z: height, w: span } = this.shapes[i];
      const dx = x - ox,
        dz = z - oz;
      const along = dx * fx + dz * fz,
        across = dz * fx - dx * fz;
      const squash = span / Math.sqrt(along * along + 2 * span * span);
      const a = along * (1 - squash);
      const distance = Math.sqrt(a * a + across * across + 0.025);
      let front = 1,
        frontX = 0,
        frontZ = 0;
      let shift = 0,
        shiftX = 0,
        shiftZ = 0;
      if (this.froth[i].w) {
        // The rolling flank displaces more water on its leading side.
        // Offset sections of the crest to reflect staggered contact.
        const inv = 1 / Math.sqrt(5 + 0.75 * along * along + across * across);
        front = 0.65 + 0.35 * across * inv;
        frontX = -0.35 * 0.75 * along * across * inv ** 3;
        frontZ = 0.35 * inv * (1 - across * across * inv * inv);
        const p = 1.34 * along + 0.23 * across,
          s = 0.51 * along - 0.15 * across;
        shift = 0.16 * Math.sin(p) + 0.31 * Math.sin(s);
        shiftX = 0.16 * 1.34 * Math.cos(p) + 0.31 * 0.51 * Math.cos(s);
        shiftZ = 0.16 * 0.23 * Math.cos(p) - 0.31 * 0.15 * Math.cos(s);
      }
      const q = (distance + shift - radius) / width;
      if (q > 4 || q < -8) continue;
      const crest = Math.exp(-q * q);
      const trough = -0.46 * Math.exp(-0.72 * (q + 1.94) ** 2);
      const trailing = 0.32 * Math.exp(-0.94 * (q + 3.86) ** 2);
      const weight = crest + trough + trailing;
      const slope =
        (-2 *
          height *
          (q * crest +
            0.72 * (q + 1.94) * trough +
            0.94 * (q + 3.86) * trailing)) /
        width;
      const da = a * (1 - 2 * squash ** 3);
      const alongSlope =
        slope * front * (da / distance + shiftX) + height * weight * frontX;
      const acrossSlope =
        slope * front * (across / distance + shiftZ) + height * weight * frontZ;
      sample.height += height * weight * front;
      sample.normal.x -= alongSlope * fx - acrossSlope * fz;
      sample.normal.z -= alongSlope * fz + acrossSlope * fx;
      const rates = this.rates[i];
      sample.verticalVelocity +=
        front * (rates.z * weight - slope * (rates.x + q * rates.y));
    }
  }
}

export const impactShader = /* glsl */ `
  uniform int uImpactCount;
  uniform vec4 uImpactOrigins[${capacity}],uImpactShapes[${capacity}],uImpactFoam[${capacity}];

  // Match ImpactWaves.apply. The two extra channels describe breaking
  // crests and the aerated water that stays behind after the crest passes.
  float impactHeight(vec2 p, out vec4 wake) {
    float h=0.;
    wake=vec4(0.);
    for(int i=0;i<uImpactCount;i++){
      vec4 origin=uImpactOrigins[i], shape=uImpactShapes[i];
      vec2 d=p-origin.xy;
      float reach=shape.x+4.*shape.y+shape.w+.5;
      if(dot(d,d)>reach*reach)continue;
      vec2 axis=origin.zw, side=vec2(-axis.y,axis.x);
      float along=dot(d,axis), across=dot(d,side);
      float squash=shape.w*inversesqrt(along*along+2.*shape.w*shape.w);
      float a=along*(1.-squash);
      float r=sqrt(a*a+across*across+.025);
      vec4 foam=uImpactFoam[i];
      float front=1., shift=0.;
      vec2 frontSlope=vec2(0.), shiftSlope=vec2(0.);
      if(foam.w>0.){
        float inv=inversesqrt(5.+.75*along*along+across*across);
        front=.65+.35*across*inv;
        frontSlope=.35*inv*(vec2(0.,1.)-vec2(.75*along,across)*across*inv*inv);
        vec2 k1=vec2(1.34,.23),k2=vec2(.51,-.15);
        float p=dot(k1,vec2(along,across)),s=dot(k2,vec2(along,across));
        shift=.16*sin(p)+.31*sin(s);
        shiftSlope=.16*k1*cos(p)+.31*k2*cos(s);
      }
      float q=(r+shift-shape.x)/shape.y;
      wake.w+=foam.y*(1.-smoothstep(.26,1.15,r/foam.x));
      if(q>4. || q< -8.)continue;
      vec3 phase=vec3(q,q+1.94,q+3.86);
      vec3 falloff=vec3(1.,.72,.94);
      vec3 waves=vec3(1.,-.46,.32)*exp(-falloff*phase*phase);
      float slope=-2.*shape.z*dot(phase*falloff,waves)/shape.y;
      float da=a*(1.-2.*squash*squash*squash);
      float weight=shape.z*dot(waves,vec3(1.));
      h+=weight*front;
      vec2 gradient=slope*front*(vec2(da,across)/r+shiftSlope)+weight*frontSlope;
      wake.xy+=gradient.x*axis+gradient.y*side;
      wake.z+=front*foam.z*(waves.x+.51*waves.z);
    }
    return h;
  }
`;
