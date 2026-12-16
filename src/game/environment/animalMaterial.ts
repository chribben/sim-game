import { breakShader } from '../ocean/surfBreak';
import { MeshStandardMaterial } from 'three';
import { impactShader } from '../ocean/impactWaves';
import { WAVE_COMPONENTS } from '../ocean/waves';
import type { GameRuntime } from '../runtime';

// Only the swimmer uses the surface transmission window. Compute signed
// distance on the animated vertices so deep animals cannot leak through it.
const waterLine = WAVE_COMPONENTS.map((w) => {
  const angle = w.direction.map((d) => (d * 2 * Math.PI) / w.wavelength);
  return `{
    float phi=dot(animalWorld.xz,vec2(${angle}))-swimTime*${w.angularSpeed.toFixed(7)}+${w.phase.toFixed(6)};
    sea+=${w.amplitude}*(sin(phi)-${w.crestSharpness}*cos(2.*phi));
  }`;
}).join('\n');

export function animalMaterial(
  source: MeshStandardMaterial,
  runtime: GameRuntime,
) {
  const material = source.clone();
  material.metalness = 0;
  material.roughness = 0.69;
  const wave = { value: 0 };
  const clock = { value: 0 },
    submerged = { value: 0 },
    night = { value: 0 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, runtime.swells.uniforms);
    shader.uniforms.waveScale = wave;
    shader.uniforms.swimTime = clock;
    shader.uniforms.below = submerged;
    shader.uniforms.moon = night;
    shader.vertexShader =
      breakShader +
      impactShader +
      'varying vec3 animalWorld; varying float clearance; uniform float swimTime,waveScale;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        vec4 localVertex=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          localVertex=instanceMatrix*localVertex;
        #endif
        animalWorld=(modelMatrix*localVertex).xyz;
        float sea=0.;
        float rise=0.;
        #ifndef USE_INSTANCING
          ${waterLine}
          vec4 wake;
          rise=impactHeight(animalWorld.xz,wake)+surfBreak(animalWorld.xz,swimTime,waveScale).x;
        #endif
        clearance=animalWorld.y-sea*waveScale-rise;
      `,
      );
    shader.fragmentShader =
      'varying vec3 animalWorld; varying float clearance; uniform float swimTime,below,moon;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if(below<.5 && clearance<-.06)discard;
        vec3 n=normalize(normal);
        float rim=pow(1.-clamp(dot(n,normalize(vViewPosition)),0.,1.),3.);
        vec3 worldN=inverseTransformDirection(n,viewMatrix);
        if(below>.5){
          vec2 uv=animalWorld.xz*2.8+animalWorld.y*vec2(.62,.86);
          for(int i=1;i<=3;i++)
            uv+=sin(uv.yx*1.29+vec2(.73,-.51)*swimTime+float(i));
          float caustic=pow(1.-abs(sin(uv.x+uv.y)),6.);
          float light=smoothstep(-.32,.9,worldN.y);
          outgoingLight*=vec3(.82,.99,1.)*(1.+.95*light*caustic);
          outgoingLight+=vec3(.032,.16,.19)*rim*(.35+light)*(1.-moon*.77);
        }else{
          // Wet skin picks up sky light on the dorsal surface and along the
          // grazing edge. Retain the dark back and white ventral markings.
          vec3 sky=mix(vec3(.63,.53,.44),vec3(.068,.13,.24),moon);
          outgoingLight+=sky*(.32*rim+.133*smoothstep(.22,.96,worldN.y));
          outgoingLight+=sky*.35*(1.-smoothstep(.0,.21,clearance));
        }
        #include <opaque_fragment>
      `,
      );
  };
  material.customProgramCacheKey = () => 'wet-skin';
  function update() {
    wave.value = runtime.waveScale;
    clock.value = runtime.time;
    submerged.value = Number(runtime.underwater);
    night.value = runtime.light.night;
  }
  return { material, update };
}
