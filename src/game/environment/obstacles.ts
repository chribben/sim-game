type Obstacle = {
  x: number;
  z: number;
  base: number;
  top: number;
  radius: number;
};

const cellSize = 3;
const playerRadius = 0.28;

// Register each footprint in every cell it touches so a step only needs
// to check one small list, even in dense foliage.
export class LandObstacles {
  private cells = new Map<string, Obstacle[]>();

  add(x: number, base: number, z: number, radius: number, height: number) {
    const r = radius + playerRadius;
    const obstacle = { x, z, base, top: base + height, radius: r };
    for (let i = Math.floor((x - r) / cellSize); i <= (x + r) / cellSize; i++)
      for (let j = Math.floor((z - r) / cellSize); j <= (z + r) / cellSize; j++) {
        const key = i + ',' + j;
        const cell = this.cells.get(key);
        if (cell) cell.push(obstacle);
        else this.cells.set(key, [obstacle]);
      }
  }

  blocks(x: number, z: number, nx: number, nz: number, floor: number) {
    const key = Math.floor(nx / cellSize) + ',' + Math.floor(nz / cellSize);
    const cell = this.cells.get(key);
    if (!cell) return false;
    for (const o of cell) {
      if (floor >= o.top || floor + 1.7 <= o.base) continue;
      const distance2 = (nx - o.x) ** 2 + (nz - o.z) ** 2;
      // Allow a player already overlapping a footprint to move out.
      if (
        distance2 < o.radius ** 2 &&
        distance2 < (x - o.x) ** 2 + (z - o.z) ** 2
      ) return true;
    }
    return false;
  }
}
