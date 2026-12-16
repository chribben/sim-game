import {
  DataTexture,
  LinearFilter,
  RGFormat,
  type BufferGeometry,
} from 'three';

// Project the actual vegetation over Pearl Lagoon onto the sea-level plane.
// Each channel holds the height of the highest leaf along one light ray.
// Baking the two sun angles once avoids rendering a shadow pass per frame.
const size = 768;
const originX = -19,
  originZ = -129,
  extent = 48;
const scale = size / extent;
const maxHeight = 24;
const slopes = [1.05, 2.2];
const tilt = 0.374;

export function canopyMap(trees: BufferGeometry) {
  const pos = trees.getAttribute('position');
  const indices = trees.getIndex()!.array;
  const blade = trees.getAttribute('blade');
  const pixels = new Uint8Array(size * size * 2);
  const x = new Float32Array(3),
    y = new Float32Array(3),
    z = new Float32Array(3);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i];
    if (pos.getZ(a) > -80 || Math.abs(pos.getX(a)) > 35) continue;
    for (let k = 0; k < 2; k++) {
      for (let j = 0; j < 3; j++) {
        const idx = indices[i + j];
        y[j] = pos.getY(idx);
        x[j] = (pos.getX(idx) + tilt * slopes[k] * y[j] - originX) * scale;
        z[j] = (pos.getZ(idx) + slopes[k] * y[j] - originZ) * scale;
      }
      const palm = blade.getZ(a) === 2;
      const dx = x[1] - x[0],
        dz = z[1] - z[0],
        ex = x[2] - x[0],
        ez = z[2] - z[0];
      const area = dx * ez - ex * dz;
      if (Math.abs(area) < 0.01) continue;
      const left = Math.max(0, Math.floor(Math.min(x[0], x[1], x[2])));
      const top = Math.max(0, Math.floor(Math.min(z[0], z[1], z[2])));
      const right = Math.min(size, Math.ceil(Math.max(x[0], x[1], x[2])));
      const bottom = Math.min(size, Math.ceil(Math.max(z[0], z[1], z[2])));
      for (let v = top; v < bottom; v++)
        for (let u = left; u < right; u++) {
          const px = u + 0.5 - x[0],
            pz = v + 0.5 - z[0];
          const s = (px * ez - pz * ex) / area,
            t = (pz * dx - px * dz) / area;
          if (s < 0 || t < 0 || s + t > 1) continue;
          if (palm) {
            const along =
              blade.getX(a) * (1 - s - t) +
              blade.getX(indices[i + 1]) * s +
              blade.getX(indices[i + 2]) * t;
            const across =
              blade.getY(a) * (1 - s - t) +
              blade.getY(indices[i + 1]) * s +
              blade.getY(indices[i + 2]) * t;
            if (
              Math.sin(
                (along - 0.022 * across * across) * 157 +
                  0.67 * Math.sin(along * 43),
              ) <
              -0.94 + 1.14 * across * across
            )
              continue;
          }
          const h = y[0] * (1 - s - t) + y[1] * s + y[2] * t;
          const idx = 2 * (v * size + u) + k;
          pixels[idx] = Math.min(
            255,
            Math.max(pixels[idx], (h * 255) / maxHeight),
          );
        }
    }
  }
  const map = new DataTexture(pixels, size, size, RGFormat);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const canopyShader = /* glsl */ `
  uniform sampler2D canopy;
  float canopyShade(vec3 p){
    vec2 shift=vec2(${tilt},1.)*p.y;
    vec2 uv=p.xz-vec2(${originX}.,${originZ}.);
    float edge=1.-smoothstep(12.,17.,max(abs(p.x),abs(p.z+110.)));
    if(edge<=0.||p.y<0.)return 0.;
    uv+=vec2(.072,.045)*sin(t*1.6+p.x*.72+p.z*.41);
    float day=texture2D(canopy,(uv+shift*${slopes[0]})/${extent}.).r;
    float dusk=texture2D(canopy,(uv+shift*${slopes[1]})/${extent}.).g;
    vec2 shade=smoothstep(.15,.83,vec2(day,dusk)*${maxHeight}.-p.y);
    return edge*mix(shade.y,shade.x,uDay);
  }`;
