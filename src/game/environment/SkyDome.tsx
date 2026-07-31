import { useEffect, useMemo } from 'react';
import { Vector3 } from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const SUN_DIRECTION = new Vector3(-90, 75, -70).normalize();
export const SUN_POSITION = SUN_DIRECTION.clone().multiplyScalar(450);

function configureSky(instance: Sky) {
  instance.scale.setScalar(900);
  const uniforms = instance.material.uniforms;
  uniforms.turbidity.value = 7.5;
  uniforms.rayleigh.value = 2.1;
  uniforms.mieCoefficient.value = 0.0045;
  uniforms.mieDirectionalG.value = 0.82;
  uniforms.sunPosition.value.copy(SUN_POSITION);
}

export function SkyDome() {
  const sky = useMemo(() => {
    const instance = new Sky();
    configureSky(instance);
    return instance;
  }, []);

  useEffect(
    () => () => {
      sky.geometry.dispose();
      sky.material.dispose();
    },
    [sky],
  );

  return <primitive object={sky} />;
}
