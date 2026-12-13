import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

export type Point = [number, number, number];

// Connect successive closed cross sections. Shared vertices along each ring
// give smooth normals without a seam, even on bent fins and branches.
export class Loft {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  rings(
    steps: number,
    sides: number,
    sample: (u: number, angle: number) => [Point, Color],
  ) {
    const start = this.positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j < sides; j++) {
        const [p, color] = sample(i / steps, (j * Math.PI * 2) / sides);
        this.positions.push(...p);
        this.colors.push(color.r, color.g, color.b);
        if (i === steps) continue;
        const a = start + i * sides + j;
        const b = start + i * sides + ((j + 1) % sides);
        this.indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  }

  geometry() {
    const geo = new BufferGeometry();
    geo.setIndex(this.indices);
    geo.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geo.computeVertexNormals();
    return geo;
  }
}
