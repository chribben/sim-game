import { caveShader, pulseShader } from '../environment/grotto';
import { breakShader } from './surfBreak';
import { coast } from '../environment/coast';
import { skyEventsShader } from '../environment/skyEvents';
import { skyPalette } from '../environment/light';
import { impactShader } from './impactWaves';
import { wakeSamples } from './swimmerWake';
import { WAVE_COUNT } from './waves';

export const oceanVertexShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uCoast;
  uniform float uHalfSize;
  varying float breaker;
  #define WAVE_COUNT ${WAVE_COUNT}

  uniform float uTime;
  uniform float uWaveScale;
  uniform vec2 uWaveDirections[WAVE_COUNT];
  uniform float uWaveAmplitudes[WAVE_COUNT];
  uniform float uWaveNumbers[WAVE_COUNT];
  uniform float uWaveSpeeds[WAVE_COUNT];
  uniform float uWavePhases[WAVE_COUNT];
  uniform float uWaveCrestSharpness[WAVE_COUNT];

  varying vec3 vWorldPosition;
  varying vec4 vWake;
  ${impactShader}
  ${breakShader}

  #include <fog_pars_vertex>

  void main() {
    // Concentrate the grid near swimmers and breaching animals.
    vec2 grid = position.xy / uHalfSize;
    vec2 displaced = position.xy * (.085 + .915 * grid * grid);
    vec4 worldPosition = modelMatrix * vec4(displaced, position.z, 1.0);
    vec2 worldXZ = worldPosition.xz;

    float height = 0.0;

    for (int index = 0; index < WAVE_COUNT; index++) {
      float theta =
        uWaveNumbers[index] * dot(uWaveDirections[index], worldXZ) -
        uWaveSpeeds[index] * uTime +
        uWavePhases[index];
      float sine = sin(theta);

      height += uWaveAmplitudes[index] * (
        sine - uWaveCrestSharpness[index] * cos(theta * 2.0)
      );
    }

    worldPosition.y += height * uWaveScale + impactHeight(worldXZ, vWake);

    vec4 surf = surfBreak(worldXZ, uTime, uWaveScale);
    worldPosition.y += surf.x;
    vWake.xy += surf.yz;
    vWake.z += 0.91 * surf.w;
    vWake.w += .19 * surf.w;

    // Fold the steepening crest toward the shelf, then let its lip
    // collapse into the shallows as a thin run of water across the sand.
    breaker=0.;
    if(worldXZ.y< -35. && worldXZ.y> -151. && abs(worldXZ.x)<111.){
      vec2 uv=((worldXZ-vec2(${coast.left}.,${coast.north}.))/${coast.step}+.5)/vec2(${coast.width}.,${coast.rows}.);
      float bed=texture2D(uCoast,uv).r*42.5-16.;
      if(bed> -3.2 && bed<1.6){
        vec2 texel=1./vec2(${coast.width}.,${coast.rows}.);
        vec2 slope=vec2(texture2D(uCoast,uv+vec2(texel.x,0.)).r-texture2D(uCoast,uv-vec2(texel.x,0.)).r,
                        texture2D(uCoast,uv+vec2(0.,texel.y)).r-texture2D(uCoast,uv-vec2(0.,texel.y)).r)*53.;
        vec2 incoming=slope/max(.001,length(slope));
        float beach=(1.-smoothstep(.42,1.3,length(slope)))*smoothstep(-3.,-1.,bed)*(1.-smoothstep(.48,1.21,bed));
        float front=bed*3.25-1.91*uTime+.22*sin(worldXZ.x*1.7+.23*worldXZ.y);
        float crest=pow(.5+.5*cos(front),7.);
        float lip=crest*beach*(1.-smoothstep(-.55,.09,bed));
        worldPosition.xz+=incoming*lip*.36;
        worldPosition.y+=beach*(.115+.21*cos(front-.45))+.19*lip;
        float tilt=-.21*sin(front-.45)*beach-1.33*sin(front)*lip/max(.05,1.+cos(front));
        vWake.xy+=tilt*3.25*slope;
        breaker=lip;
      }
    }
    vWorldPosition = worldPosition.xyz;

    vec4 mvPosition = viewMatrix * worldPosition;
    gl_Position = projectionMatrix * mvPosition;

    #include <fog_vertex>
  }
`;

export const oceanFragmentShader = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uWaveScale;
  uniform vec2 uWaveDirections[${WAVE_COUNT}];
  uniform float uWaveAmplitudes[${WAVE_COUNT}];
  uniform float uWaveNumbers[${WAVE_COUNT}];
  uniform float uWaveSpeeds[${WAVE_COUNT}];
  uniform float uWavePhases[${WAVE_COUNT}];
  uniform float uWaveCrestSharpness[${WAVE_COUNT}];
  uniform vec3 uPlayerPosition, uRide;
  uniform bool uStirred;
  uniform vec4 uStrokes[${wakeSamples}];
  ${caveShader}
  ${pulseShader}
  // Project a vertical column of light onto the moving water.
  float reflection(vec2 ray,vec2 origin,vec2 lamp){
    vec2 d=lamp-origin;
    float along=max(0.,dot(ray,d));
    float off=length(d-along*ray);
    return exp(-off*off/(.68+.19*along))/(1.+.11*along);
  }

  uniform sampler2D uCoast;
  uniform float uRain,uCover,uFlash;
  varying float breaker;
  uniform sampler2D uScene;
  uniform float uRefract;
  uniform vec2 uSize;
  float shoreHeight(vec2 p){
    vec2 grid=(p-vec2(${coast.left}.,${coast.north}.))/${coast.step};
    return texture2D(uCoast,(grid+.5)/vec2(${coast.width}.,${coast.rows}.)).r*42.5-16.;
  }
  // Sample the height map along the reflected ray. Smaller steps close to
  // the swimmer preserve the moving lip of sand at the water's edge.
  float reflectedLand(vec3 point,vec3 ray){
    float land=0.;
    float travel=.8;
    for(int i=0;i<17;i++){
      vec3 q=point+ray*travel;
      float surface=shoreHeight(q.xz);
      float body=smoothstep(-.4,.74,surface)*smoothstep(-.45,1.3,surface-q.y);
      if(abs(q.x)<14. && abs(q.z+68.)<10.){
        float r=length(vec2(q.x,(q.y+2.)*.86));
        body=max(body,(1.-smoothstep(2.2,3.6,abs(r-10.4)))*smoothstep(0.,2.,q.y));
      }
      land=max(land,body*(1.-smoothstep(20.,134.,travel)));
      travel=travel*1.196+.99;
    }
    return land;
  }
  uniform vec4 uWhale[8];
  uniform vec4 uDolphin[9];
  ${skyPalette}
  ${skyEventsShader}
  uniform vec3 uDeepColor;
  uniform vec3 uSurfaceColor;


  varying vec3 vWorldPosition;
  varying vec4 vWake;

  #include <fog_pars_fragment>

  float hash21(vec2 value) {
    vec3 value3 = fract(vec3(value.xyx) * 0.1031);
    value3 += dot(value3, value3.yzx + 33.33);
    return fract((value3.x + value3.y) * value3.z);
  }

  // Bilinearly interpolated value noise is continuous across cells. Unlike
  // the previous floor/hash mask, it cannot reveal square patches or jump to
  // a new random pattern on each time step.
  float valueNoise(vec2 value) {
    vec2 cell = floor(value);
    vec2 offset = fract(value);
    vec2 blend = offset * offset * (3.0 - 2.0 * offset);

    float a = hash21(cell);
    float b = hash21(cell + vec2(1.0, 0.0));
    float c = hash21(cell + vec2(0.0, 1.0));
    float d = hash21(cell + vec2(1.0, 1.0));

    return mix(mix(a, b, blend.x), mix(c, d, blend.x), blend.y);
  }

  vec3 valueNoiseDerivative(vec2 value) {
    vec2 cell = floor(value);
    vec2 offset = fract(value);
    vec2 blend = offset * offset * (3.0 - 2.0 * offset);
    vec2 blendDerivative = 6.0 * offset * (1.0 - offset);

    float a = hash21(cell);
    float b = hash21(cell + vec2(1.0, 0.0));
    float c = hash21(cell + vec2(0.0, 1.0));
    float d = hash21(cell + vec2(1.0, 1.0));
    float lower = mix(a, b, blend.x);
    float upper = mix(c, d, blend.x);
    float noiseValue = mix(lower, upper, blend.y);
    float derivativeX = mix(b - a, d - c, blend.y) * blendDerivative.x;
    float derivativeY = (upper - lower) * blendDerivative.y;

    return vec3(noiseValue, derivativeX, derivativeY);
  }

  float layeredNoise(vec2 value) {
    mat2 rotation = mat2(0.8, -0.6, 0.6, 0.8);
    return
      valueNoise(value) * 0.62 +
      valueNoise(rotation * value * 2.17 + 19.7) * 0.27 +
      valueNoise(rotation * value * 4.91 - 8.3) * 0.11;
  }

  vec2 layeredNoiseDerivative(vec2 value) {
    mat2 rotation = mat2(0.8, -0.6, 0.6, 0.8);
    vec3 octaveA = valueNoiseDerivative(value);
    vec3 octaveB = valueNoiseDerivative(rotation * value * 2.17 + 19.7);
    vec3 octaveC = valueNoiseDerivative(rotation * value * 4.91 - 8.3);

    return
      octaveA.yz * 0.62 +
      (octaveB.yz * rotation) * (0.27 * 2.17) +
      (octaveC.yz * rotation) * (0.11 * 4.91);
  }

  float screenDither(vec2 pixel) {
    return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
  }

  void sampleSwell(
    vec2 worldXZ,
    out float height,
    out vec2 derivative,
    out float crestCurvature
  ) {
    height = 0.0;
    derivative = vec2(0.0);
    crestCurvature = 0.0;

    // Evaluating the complete broad-wave spectrum per pixel prevents nearby
    // highlights from revealing the triangles of the displaced mesh.
    for (int index = 0; index < ${WAVE_COUNT}; index++) {
      float theta =
        uWaveNumbers[index] * dot(uWaveDirections[index], worldXZ) -
        uWaveSpeeds[index] * uTime +
        uWavePhases[index];
      float sine = sin(theta);
      float cosine = cos(theta);
      float sharpness = uWaveCrestSharpness[index];
      float amplitude = uWaveAmplitudes[index] * uWaveScale;
      float shape = sine - sharpness * cos(theta * 2.0);
      float shapeDerivative = cosine + sharpness * 2.0 * sin(theta * 2.0);

      height += amplitude * shape;
      derivative +=
        amplitude * uWaveNumbers[index] *
        uWaveDirections[index] * shapeDerivative;

      // Negative Laplacian: positive around narrow, converging crests and
      // negative in troughs. All terms are scaled consistently with height.
      crestCurvature += amplitude * uWaveNumbers[index] *
        uWaveNumbers[index] * (sine - sharpness * 4.0 * cos(theta * 2.0));
    }
  }

  vec2 sampleMicroDerivative(vec2 worldXZ, float distanceToCamera) {
    const vec2 wind = vec2(0.939693, 0.342020);
    mat2 crossWindRotation = mat2(0.866025, -0.5, 0.5, 0.866025);
    vec2 broadDomain = worldXZ * 0.5 - wind * uTime * 0.2;
    vec2 fineDomain = crossWindRotation * worldXZ * 1.08 -
      vec2(-wind.y, wind.x) * uTime * 0.31 + 31.4;

    // Smooth derivatives of advected, rotated noise give capillary detail
    // without the parallel ridges produced by a small sine-wave set.
    vec2 broadDerivative = layeredNoiseDerivative(broadDomain) * (0.5 * 0.15);
    vec2 fineDerivative =
      (valueNoiseDerivative(fineDomain).yz * crossWindRotation) * (1.08 * 0.035);
    vec2 shimmer = valueNoiseDerivative(worldXZ*5.2 + broadDerivative*2. - uTime*vec2(.65,.41)).yz;
    vec2 derivative = broadDerivative*1.35 + fineDerivative + shimmer*.029*(1.-smoothstep(8.,65.,distanceToCamera));

    float distanceFade = 1.0 - smoothstep(48.0, 240.0, distanceToCamera);
    float seaState = mix(0.78, 1.08, smoothstep(0.2, 4.0, uWaveScale));
    return derivative * distanceFade * seaState;
  }

  void main() {
    vec2 positionXZ = vWorldPosition.xz;
    float distanceToCamera = distance(cameraPosition, vWorldPosition);
    float waveHeight;
    float crestCurvature;
    vec2 waveDerivative;
    sampleSwell(positionXZ, waveHeight, waveDerivative, crestCurvature);
    waveDerivative += vWake.xy;

    vec2 microDerivative = sampleMicroDerivative(positionXZ, distanceToCamera);
    float rings=0.;
    if(uRain>.003 && distanceToCamera<32.){
      // Independent impacts with an expanding rim and receding trough.
      for(int layer=0;layer<2;layer++){
        vec2 st=mat2(.79,.613,-.613,.79)*positionXZ*(2.5+float(layer)*1.17)+float(layer)*7.39;
        if(layer==1)st=mat2(.73,-.68,.68,.73)*st;
        float seed=hash21(floor(st));
        float age=fract(uTime*(1.82+seed)+seed*163.);
        vec2 v=fract(st)-.5+.24*vec2(sin(seed*74.),cos(seed*42.));
        float r=length(v);
        float wave=(r-(.13+.13*seed)*age)*63.;
        float strength=(1.-age)*smoothstep(0.,.05,age)*smoothstep(.19,.62,hash21(floor(st)+17.))*uRain*(1.-smoothstep(3.,16.,distanceToCamera));
        float edge=exp(-wave*wave*.24)*strength;
        microDerivative+=v/max(.01,r)*edge*.21*sin(wave*1.45);
        rings+=edge;
      }
    }
    microDerivative*=1.+uCover*.37;
    float horizonFlattening = smoothstep(280.0, 620.0, distanceToCamera);
    vec3 normal = normalize(vec3(
      -waveDerivative.x - microDerivative.x,
      1.0,
      -waveDerivative.y - microDerivative.y
    ));
    normal = normalize(mix(normal, vec3(0.0, 1.0, 0.0), horizonFlattening * 0.82));

    vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
    float facing = max(dot(normal, viewDirection), 0.0);
    float fresnel = 0.025 + 0.975 * pow(1.0 - facing, 5.0);

    vec3 reflectedDirection = reflect(-viewDirection, normal);
    vec3 reflectedSky = skyLight(reflectedDirection);
    if(gl_FrontFacing && uEvents.x+uEvents.z>.001) reflectedSky+=atmosphere(reflectedDirection,false)*.79;
    // Broad reflection of the volcanic skyline. The high-frequency part
    // is lost to wave roughness before the light reaches the camera.
    if(reflectedDirection.y<.31 && gl_FrontFacing){
      float a=atan(reflectedDirection.x,-reflectedDirection.z);
      float coast=smoothstep(.12,.43,abs(a+.32))*(.093+.084*cos(5.*a-.99));
      float ridge=coast*(.45+valueNoise(reflectedDirection.xz*4.3));
      float land=smoothstep(.022,.095,ridge)*(1.-smoothstep(ridge-.06,ridge+.05,reflectedDirection.y));
      reflectedSky=mix(reflectedSky,palette(vec3(.18,.079,.13),vec3(.07,.18,.23),vec3(.004,.012,.038)),land*.69);
    }
    float island=0.;
    if(gl_FrontFacing && distanceToCamera<125. && positionXZ.y<12. && positionXZ.y> -195.){
      island=reflectedLand(vWorldPosition,reflectedDirection)*(1.-smoothstep(88.,125.,distanceToCamera));
    }
    float shelf=shoreHeight(positionXZ);
    float gate=(1.-smoothstep(5.,11.,abs(positionXZ.x)))*(1.-smoothstep(6.,12.,abs(positionXZ.y+68.)));
    float shoal=smoothstep(-13.,-1.,shelf);
    float drifting=layeredNoise(positionXZ*.021+uTime*vec2(.039,.01));
    float cloudShadow=uCover*(.36+.64*smoothstep(.22,.64,drifting));
    vec3 sunColor = palette(vec3(1.,.51,.19),vec3(1.,.91,.73),vec3(.29,.64,1.));

    float depthTint = smoothstep(0.05, 0.92, facing);
    vec3 bodyColor = mix(uDeepColor, uSurfaceColor, depthTint * 0.75);
    bodyColor *= (1.1 + .85*uDay - .94*uNight);
    vec3 shallow=mix(vec3(.006,.45,.39),vec3(.074,.86,.63),shoal);
    float glint=layeredNoise(positionXZ*1.82+microDerivative+uTime*.13);
    bodyColor=mix(bodyColor,shallow*(.68+glint*.56)*(.62+.42*uDay-.56*uNight),shoal);
    reflectedSky=mix(reflectedSky,vec3(.035,.076,.073)*(1.-.86*uNight),island*.94);
    reflectedSky=mix(reflectedSky,vec3(.21,.32,.43)*(1.-uNight*.9),uCover*.83);
    vec3 color=mix(bodyColor,reflectedSky,(.083+fresnel*.66)*(1.-shoal*.41));

    // A restrained turquoise lift on thin, sun-facing crests suggests
    // subsurface scattering without requiring a depth pre-pass.
    float crestBacklight = smoothstep(0.12, 0.72, vWorldPosition.y) *
      pow(max(dot(-uSunDirection, viewDirection), 0.0), 2.0) *
      (1.0 - fresnel);
    float translucent=smoothstep(.035,.36,vWorldPosition.y+.32*vWake.z)*
      (.16+.84*pow(max(0.,dot(-uSunDirection,viewDirection)),4.));
    color+=vec3(.01,.43,.37)*(.54*crestBacklight+.44*translucent)*
      (1.-uNight)*(1.-smoothstep(20.,86.,distanceToCamera));

    vec3 reflectedSun = reflect(-uSunDirection, normal);
    float sunAlignment = max(dot(reflectedSun, viewDirection), 0.0);
    float broadGlitter = pow(sunAlignment, 90.) * .25;
    float sharpGlitter = pow(sunAlignment, 1120.) * 6.;
    float glitterNoise = layeredNoise(
      positionXZ * 0.72 - vec2(0.939693, 0.342020) * uTime * 0.34
    );
    glitterNoise = smoothstep(0.48, 0.82, glitterNoise);
    sharpGlitter *= 1.0 - smoothstep(95.0, 360.0, distanceToCamera);
    color += sunColor * (broadGlitter + sharpGlitter * (.17+glitterNoise)) * (1. - .54*uNight)*(1.-island*.95)*(1.-uCover*.98);

    if(gl_FrontFacing && distanceToCamera<24. && (uDolphin[1].w+uDolphin[4].w+uDolphin[7].w)>0.){
      float silhouette=0.;
      for(int i=0;i<9;i++){
        vec4 part=uDolphin[i];
        vec3 delta=part.xyz-vWorldPosition;
        float reach=max(0.,dot(delta,reflectedDirection));
        float miss=length(delta-reach*reflectedDirection);
        silhouette=max(silhouette,smoothstep(.01,.11,part.w)*
          (1.-smoothstep(part.w*.62,part.w+.23,miss)));
      }
      color=mix(color,bodyColor*.38+vec3(.033,.035,.045),.76*silhouette);
    }
    if(gl_FrontFacing && distanceToCamera<42. && (uWhale[0].w+uWhale[3].w+uWhale[6].w)>0.){
      float reflection=0.;
      for(int i=0;i<8;i++){
        vec3 delta=uWhale[i].xyz-vWorldPosition;
        float reach=dot(delta,reflectedDirection);
        float miss=length(delta-max(reach,0.)*reflectedDirection);
        float radius=uWhale[i].w;
        reflection=max(reflection,smoothstep(.01,.19,radius)*(1.-smoothstep(.76*radius,radius+.43,miss)));
      }
      color=mix(color,bodyColor*.42+vec3(.052,.042,.053),reflection*.71);
    }

    float seaState = smoothstep(1.15, 3.35, uWaveScale);
    float foamSignal = max(waveHeight, 0.0) * 0.72 +
      max(crestCurvature, 0.0) * 5.6;
    float foam = smoothstep(0.62, 1.18, foamSignal) * seaState;
    float foamNoise = layeredNoise(
      positionXZ * 0.16 - vec2(0.939693, 0.342020) * uTime * 0.075 +
      waveDerivative * 1.7
    );
    float foamFilaments = smoothstep(0.29, 0.76, foamNoise + foam * 0.31);
    foam *= mix(0.38, 1.0, foamFilaments);
    foam *= 1.0 - smoothstep(240.0, 520.0, distanceToCamera);
    // Break the traveling lip into streaks, with a slower, mottled boil
    // trapped over the impact site. Both are part of the displaced surface.
    if (vWake.z + vWake.w > .005) {
      vec2 drift = positionXZ - uTime*vec2(.17,.09);
      float curl = layeredNoise(drift*1.65 + waveDerivative*.38 + foamNoise*2.);
      float flecks = valueNoise(drift*10. + curl*4. - uTime*.31);
      float textureNoise = curl*.48 + flecks*.31 + foamNoise*.21;
      float channels = layeredNoise(drift*.57 + curl*.64 - uTime*.17);
      float lip = smoothstep(.38,1.05,vWake.z + 1.16*(textureNoise-.5)
        + .89*(channels-.48));
      float boil = smoothstep(.04,.92,vWake.w) * smoothstep(.31,.69,textureNoise);
      float aeration = clamp(vWake.z*.47+vWake.w*.58,0.,.86);
      color = mix(color, mix(vec3(.11,.46,.49),vec3(.008,.26,.38),uNight),
        aeration*(.42+.33*textureNoise));
      foam = max(foam, min(.89, lip*(.12+.92*textureNoise)+boil*.76));
    }
    // A swash line runs up wet sand and fractures into foam around rock.
    if(shelf> -3.2){
      float wet=vWorldPosition.y-shelf;
      float wash=sin(5.*wet+1.91*uTime+foamNoise*4.);
      float flakes=layeredNoise(positionXZ*5.7+waveDerivative*4.+uTime*.35);
      float swash=1.-smoothstep(.02,.23+foamNoise*.47,wet-.13*wash);
      foam=max(foam,breaker*(.4+flakes*.69));
      foam=max(foam,swash*smoothstep(.15,.83,flakes+.19*wash+.13));
    }
    float plunge=length((positionXZ-vec2(-7.7,-106.5))*vec2(.65,1.));
    if(plunge<4.){
      float boil=layeredNoise(positionXZ*3.6+uTime*vec2(.9,-1.7));
      foam=max(foam,(1.-smoothstep(.06,1.6,plunge))*(.44+boil*.8)+.22*boil*(1.-smoothstep(1.,3.,plunge)));
    }
    color*=1.-gate*.74;
    float sunPool=1.-smoothstep(.2,2.4,length((positionXZ-vec2(-1.,-67.6))*vec2(.62,1.9)));
    color+=sunPool*vec3(.11,.47,.29)*(.44+.78*glint)*(1.-uNight);
    color*=1.-cloudShadow*.6;
    color+=vec3(.25,.36,.39)*(rings*.12+uFlash*.17)*(1.-.77*uNight);
    color = mix(
      color,
      mix(vec3(0.89, 0.97, 0.95),vec3(.01,.32,.54),uNight),
      clamp(foam * 1.18, 0.0, 0.88)
    );

    float horizonHaze = smoothstep(230.0, 615.0, distanceToCamera);
    color = mix(color, skyLight(-viewDirection)*.68, horizonHaze * 0.67);

    color=mix(color,vec3(.16,.24,.31)*(1.-uNight*.89),uCover*smoothstep(18.,144.,distanceToCamera)*.87);

    // A small, fully smooth transmission window makes the swimmer's
    // submerged body readable. It closes at grazing angles, around foam, and
    // long before the horizon, keeping the water silhouette solid.
    float playerDistance = distance(positionXZ, uPlayerPosition.xz);
    // Each stroke spreads and fades in world space. Shade the bubbles
    // on the displaced water itself, including when a wave passes through.
    if(gl_FrontFacing && uStirred && playerDistance<8.){
      float churn=0.;
      vec2 p=positionXZ+waveDerivative*.24+microDerivative*.44;
      for(int i=0;i<${wakeSamples};i++){
        vec4 stroke=uStrokes[i];
        float age=stroke.z;
        float radius=.53+.56*age;
        vec2 delta=p-stroke.xy;
        float weight=1.-smoothstep(.04,1.,dot(delta,delta)/(radius*radius));
        float fade=smoothstep(0.,.09,age)*(1.-smoothstep(.12,1.,age));
        churn=max(churn,weight*fade*stroke.w);
      }
      if(churn>0.){
        vec2 flow=p-uTime*vec2(.13,.07);
        float swirl=valueNoise(flow*5.4+foamNoise*2.);
        float bubbles=valueNoise(flow*26.+swirl*2.7);
        float froth=churn*smoothstep(.43,.88,.36*swirl+.64*bubbles);
        foam=max(foam,froth*.58);
        vec3 foamTint=mix(vec3(.74,.87,.91),vec3(.043,.115,.15),uNight);
        color=mix(color,foamTint,froth*.44);
        // Only a few disturbed plankton catch the light in open water.
        color+=vec3(.002,.16,.24)*churn*uNight*smoothstep(.84,.99,bubbles);
      }
    }
    // Paint the planing wake on the displaced surface so the tail wraps
    // over the crest instead of floating above the back of the wave.
    if(uRide.z>.01 && playerDistance<8.){
      vec2 rel=positionXZ-uPlayerPosition.xz;
      float aft=max(-.4,-dot(rel,uRide.xy));
      float side=abs(dot(rel,vec2(-uRide.y,uRide.x)));
      float noise=layeredNoise(positionXZ*3.1+waveDerivative*2.-uTime*.47);
      float rim=abs(side-.27-.25*aft+.27*(noise-.5));
      float wash=1.-smoothstep(.04,.32+.08*aft,rim);
      wash+=.48*(1.-smoothstep(.08,.38+.13*aft,side))*noise;
      wash*=smoothstep(-.4,.28,aft)*(1.-smoothstep(.55,7.6,aft))*uRide.z;
      wash*=smoothstep(.18,.72,noise+.12*foamNoise);
      foam=max(foam,wash);
      color=mix(color,vec3(.8,.97,1.),.78*wash*(1.-uNight));
      color+=vec3(.002,1.58,3.1)*wash*uNight;
    }
    float transmissionWindow = 1.0 - smoothstep(2.1, 7.2, playerDistance);
    transmissionWindow *= smoothstep(0.12, 0.43, facing);
    transmissionWindow *= 1.0 - horizonHaze;
    color *= .69+.31*smoothstep(.15,.83,playerDistance);
    float alpha = 1.0 - transmissionWindow * .42;
    alpha-=shoal*.164*smoothstep(.08,.51,facing);
    alpha*=1.-.44*smoothstep(-1.,.04,shelf)*smoothstep(.1,.7,facing);
    alpha = mix(alpha, 1.0, foam * 0.86);

    // One sub-LSB dither suppresses visible gradients in the long horizon haze
    // without introducing the moving square artifacts of the old glitter mask.
    color += (screenDither(gl_FragCoord.xy) - 0.5) / 255.0;

    if (!gl_FrontFacing) {
      // Snell's window. Outside the critical angle the underside reflects
      // dark water. Through the window, wave facets refract the sun and sky.
      vec3 skyRay=refract(-viewDirection,-normal,1.333);
      float windowLight = smoothstep(.638,.72,-dot(normal,viewDirection));
      float ripple = layeredNoise(positionXZ*1.9 + waveDerivative*4. + uTime*.18);
      float glare=pow(max(0.,dot(skyRay,uSunDirection)),150.);
      vec3 through=skyLight(skyRay)*vec3(.43,.88,.94)+vec3(.065,.34,.36)+sunColor*glare*3.;
      color = mix(vec3(.004,.18,.24),through,windowLight);
      color *= (.48 + ripple*ripple*2.36)*(1.-.85*uNight);
      alpha = 1. - smoothstep(13.,38.,distanceToCamera);
    }
    float cave=caveLight(positionXZ)*smoothstep(59.,65.,-positionXZ.y);
    if(cave>.001){
      vec2 ray=normalize(reflectedDirection.xz+vec2(.0001));
      float blue=reflection(ray,positionXZ,vec2(29.,-78.))
                 +reflection(ray,positionXZ,vec2(43.5,-73.));
      float violet=reflection(ray,positionXZ,vec2(41.,-83.))
                 +reflection(ray,positionXZ,vec2(26.,-74.));
      float glow=bloomAt(vWorldPosition,uTime);
      float filaments=layeredNoise(positionXZ*2.7+waveDerivative*4.+uTime*.28);
      vec3 pool=mix(vec3(.002,.015,.072),vec3(.008,.11,.21),glint);
      pool+=(blue*vec3(.02,.88,1.35)+violet*vec3(.59,.08,1.))
             *(.19+pow(glint,3.)*3.4);
      float ring=min(length(positionXZ-vec2(29.,-78.)),length(positionXZ-vec2(43.5,-73.)));
      pool+=vec3(.21,1.24,1.63)*exp(-.81*ring)*(1.+sin(13.*ring-6.*uTime)*.44);
      pool+=vec3(.02,.73,1.18)*(foam*.65+(.24+glow*1.9+exp(-playerDistance*.55))*smoothstep(.49,.85,filaments));
      if(!gl_FrontFacing)pool*=.65;
      color=mix(color,pool,cave);
      alpha=mix(alpha,.7+.21*fresnel,cave);
    }
    // A small bloom at the surface hints at the flooded entrance.
    float clue=length((positionXZ-vec2(36.,-45.5))*vec2(.64,.42));
    if(clue<4.){
      float beacon=smoothstep(.61,.93,valueNoise(positionXZ*11.+waveDerivative*3.-uTime*.22));
      float ripple=.7+.3*sin(6.*clue+uTime*2.);
      color+=vec3(.003,.76,1.35)*exp(-clue*.97)*(.44+glint*glint+.9*ripple+beacon*3.);
    }
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    if(gl_FrontFacing && uRefract>.5 && alpha<.999){
      vec2 uv=gl_FragCoord.xy/uSize;
      vec2 bend=normal.xz*vec2(.048,.074)*smoothstep(.01,.78,vWorldPosition.y-shelf);
      vec3 through=texture2D(uScene,clamp(uv+bend,.001,.999)).rgb;
      gl_FragColor=vec4(mix(through*vec3(.89,.99,1.),gl_FragColor.rgb,alpha),1.);
    }
    if (!gl_FrontFacing) {
      #include <fog_fragment>
    }
  }
`;
