import { WAVE_COUNT } from './waves';

export const oceanVertexShader = /* glsl */ `
  precision highp float;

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

  #include <fog_pars_vertex>

  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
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

    worldPosition.y += height * uWaveScale;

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
  uniform vec3 uPlayerPosition;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform vec3 uDeepColor;
  uniform vec3 uSurfaceColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uZenithColor;

  varying vec3 vWorldPosition;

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
    vec2 derivative = broadDerivative + fineDerivative;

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

    vec2 microDerivative = sampleMicroDerivative(positionXZ, distanceToCamera);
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
    float skyGradient = smoothstep(-0.12, 0.82, reflectedDirection.y);
    vec3 reflectedSky = mix(uHorizonColor, uZenithColor, skyGradient);
    float reflectedHorizonBand = exp(-abs(reflectedDirection.y) * 13.0);
    reflectedSky += uHorizonColor * reflectedHorizonBand * 0.075;

    float depthTint = smoothstep(0.05, 0.92, facing);
    vec3 bodyColor = mix(uDeepColor, uSurfaceColor, depthTint * 0.52);
    vec3 color = mix(bodyColor, reflectedSky, 0.18 + fresnel * 0.72);

    // A restrained turquoise lift on thin, sun-facing crests suggests
    // subsurface scattering without requiring a depth pre-pass.
    float crestBacklight = smoothstep(0.12, 0.72, waveHeight) *
      pow(max(dot(-uSunDirection, viewDirection), 0.0), 2.0) *
      (1.0 - fresnel);
    color += uSurfaceColor * crestBacklight * 0.18;

    vec3 reflectedSun = reflect(-uSunDirection, normal);
    float sunAlignment = max(dot(reflectedSun, viewDirection), 0.0);
    float broadGlitter = pow(sunAlignment, 28.0) * 0.52;
    float sharpGlitter = pow(sunAlignment, 260.0) * 2.15;
    float glitterNoise = layeredNoise(
      positionXZ * 0.72 - vec2(0.939693, 0.342020) * uTime * 0.34
    );
    glitterNoise = smoothstep(0.48, 0.82, glitterNoise);
    sharpGlitter *= 1.0 - smoothstep(95.0, 360.0, distanceToCamera);
    color += uSunColor * (broadGlitter + sharpGlitter * glitterNoise);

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
    color = mix(
      color,
      vec3(0.89, 0.97, 0.95),
      clamp(foam * 1.18, 0.0, 0.88)
    );

    float horizonHaze = smoothstep(230.0, 615.0, distanceToCamera);
    color = mix(color, uHorizonColor, horizonHaze * 0.9);

    // A small, fully smooth transmission window makes the swimmer's
    // submerged body readable. It closes at grazing angles, around foam, and
    // long before the horizon, keeping the water silhouette solid.
    float playerDistance = distance(positionXZ, uPlayerPosition.xz);
    float transmissionWindow = 1.0 - smoothstep(2.1, 7.2, playerDistance);
    transmissionWindow *= smoothstep(0.12, 0.43, facing);
    transmissionWindow *= 1.0 - horizonHaze;
    float alpha = 1.0 - transmissionWindow * 0.23;
    alpha = mix(alpha, 1.0, foam * 0.86);

    // One sub-LSB dither suppresses visible gradients in the long horizon haze
    // without introducing the moving square artifacts of the old glitter mask.
    color += (screenDither(gl_FragCoord.xy) - 0.5) / 255.0;

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;
