import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  DepthTexture,
  HalfFloatType,
  UnsignedByteType,
  PerspectiveCamera,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { useGameStore } from '../../state/gameStore';

// Render a single HDR scene with its actual depth buffer. This preserves
// the displaced water surface and the skinned animals in the focus mask.
function PhotoPass() {
  const hdr = useThree(
    ({ gl }) =>
      gl.extensions.has('EXT_color_buffer_float') ||
      gl.extensions.has('EXT_color_buffer_half_float'),
  );
  const saved = useRef(useGameStore.getState().capture);
  const { target, pass, material } = useMemo(() => {
    const target = new WebGLRenderTarget(1, 1, {
      type: hdr ? HalfFloatType : UnsignedByteType,
      depthTexture: new DepthTexture(1, 1),
    });
    const material = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        colorMap: { value: target.texture },
        depthMap: { value: target.depthTexture },
        resolution: { value: new Vector2() },
        focus: { value: 5 },
        aperture: { value: 0 },
        range: { value: new Vector2() },
      },
      vertexShader: `
      varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
      fragmentShader: `
     varying vec2 st;
     uniform sampler2D colorMap,depthMap;
     uniform float focus,aperture;
     uniform vec2 resolution,range;
     float distanceAt(vec2 uv){
       float z=texture2D(depthMap,uv).r;
       return range.x*range.y/(range.y-z*(range.y-range.x));
     }
     void main(){
       float d=distanceAt(st);
       float blur=clamp(abs(d-focus)/d,0.,1.)*aperture*resolution.y*.021;
       vec3 c=texture2D(colorMap,st).rgb;
       float total=1.;
       if(blur>.5){
         for(int i=1;i<=28;i++){
           float a=float(i)*2.399963;
           vec2 p=st+vec2(cos(a),sin(a))*sqrt(float(i)/28.)*blur/resolution;
           float sampleDepth=distanceAt(p);
           // Keep sharp foreground edges out of the defocused background.
           float weight=smoothstep(.01,.19,abs(sampleDepth-focus)/sampleDepth);
           c+=texture2D(colorMap,p).rgb*weight;
           total+=weight;
         }
       }
       gl_FragColor=vec4(c/total,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
    });
    return { target, material, pass: new FullScreenQuad(material) };
  }, [hdr]);
  useEffect(
    () => () => {
      target.dispose();
      material.dispose();
      pass.dispose();
    },
    [target, material, pass],
  );
  useFrame(({ gl, camera, scene }) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const s = useGameStore.getState(),
      u = material.uniforms;
    const size = gl.getDrawingBufferSize(u.resolution.value);
    target.setSize(size.width, size.height);
    u.focus.value = s.focus;
    u.aperture.value = s.aperture;
    u.range.value.set(camera.near, camera.far);
    gl.setRenderTarget(target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    pass.render(gl);
    if (saved.current !== s.capture) {
      saved.current = s.capture;
      gl.domElement.toBlob((blob) => {
        if (!blob) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download =
          'Swell-' + new Date().toISOString().replaceAll(':', '-') + '.png';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }, 'image/png');
    }
  }, 1);
  return null;
}

export function Viewfinder() {
  const photo = useGameStore((s) => s.photo);
  useFrame(({ gl, camera }) => {
    const s = useGameStore.getState();
    gl.toneMappingExposure = s.photo ? s.exposure : 1.08;
    const fov = s.photo ? s.fov : s.camera === 'First person' ? 72 : 51;
    if (camera instanceof PerspectiveCamera && camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }, -90);
  return photo ? <PhotoPass /> : null;
}
