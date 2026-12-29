/** Sudut rute: [x, z, radius tikungan]. Radius 0 = titik di jalan lurus, misalnya garis start. */
export type Corner = [x: number, z: number, radius: number];

const ARC_STEP = 5;
const STRAIGHT_STEP = 12;

/**
 * Mengubah daftar sudut menjadi jalan: garis lurus yang disambung busur lingkaran.
 * Merancang map jadi mudah karena radius setiap tikungan ditulis langsung.
 * `scale` memperbesar seluruh rute, termasuk radiusnya, untuk mengatur panjang lintasan.
 */
export function roundedPath(corners: Corner[], scale = 1): [number, number, number][] {
  const n = corners.length;
  const arcs = corners.map(([x, z, radius], i) => {
    const [px, pz] = corners[(i + n - 1) % n];
    const [nx, nz] = corners[(i + 1) % n];
    const inLength = Math.hypot(x - px, z - pz);
    const outLength = Math.hypot(nx - x, nz - z);
    const [ux, uz] = [(x - px) / inLength, (z - pz) / inLength];
    const [vx, vz] = [(nx - x) / outLength, (nz - z) / outLength];
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
    const cut = radius * Math.tan(Math.abs(turn) / 2);
    const points: [number, number][] = [];
    if (radius === 0) points.push([x, z]);
    else {
      const side = Math.sign(turn);
      // Titik pusat lingkaran, tegak lurus dari awal busur ke arah dalam tikungan.
      const cx = x - ux * cut - uz * side * radius;
      const cz = z - uz * cut + ux * side * radius;
      const steps = Math.max(2, Math.ceil((radius * Math.abs(turn)) / ARC_STEP));
      for (let s = 0; s <= steps; s++) {
        const angle = (turn * s) / steps;
        const [rx, rz] = [uz * side * radius, -ux * side * radius];
        points.push([
          cx + rx * Math.cos(angle) - rz * Math.sin(angle),
          cz + rx * Math.sin(angle) + rz * Math.cos(angle),
        ]);
      }
    }
    return { points, cut, outLength };
  });

  const path: [number, number, number][] = [];
  arcs.forEach((arc, i) => {
    const next = arcs[(i + 1) % n];
    if (arc.cut + next.cut > arc.outLength) {
      throw new Error(`Tikungan ${i} dan ${(i + 1) % n} terlalu besar untuk jarak ${arc.outLength.toFixed(0)} m`);
    }
    for (const [x, z] of arc.points) path.push([x * scale, 0, z * scale]);
    const [ax, az] = arc.points[arc.points.length - 1];
    const [bx, bz] = next.points[0];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / STRAIGHT_STEP);
    for (let s = 1; s < steps; s++) {
      path.push([(ax + ((bx - ax) * s) / steps) * scale, 0, (az + ((bz - az) * s) / steps) * scale]);
    }
  });
  return path;
}
