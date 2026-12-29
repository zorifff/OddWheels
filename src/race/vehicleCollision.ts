import type { VehicleState } from '../vehicle/VehiclePhysics';

/** Setiap kendaraan dianggap dua lingkaran, depan dan belakang. Sama untuk semua skin. */
const RADIUS = 1.2;
const HALF_SPAN = 0.8;
/** 0 = menempel, 1 = memantul penuh. */
const BOUNCE = 0.35;

/** Memisahkan dua kendaraan yang bertabrakan dan menukar dorongannya. Bobot keduanya sama. */
export function collideVehicles(a: VehicleState, b: VehicleState): boolean {
  const reach = (RADIUS + HALF_SPAN) * 2;
  if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > reach * reach) return false;

  let overlap = 0;
  let nx = 0;
  let nz = 0;
  for (const sa of [-HALF_SPAN, HALF_SPAN]) {
    for (const sb of [-HALF_SPAN, HALF_SPAN]) {
      const dx = b.x + Math.sin(b.heading) * sb - a.x - Math.sin(a.heading) * sa;
      const dz = b.z + Math.cos(b.heading) * sb - a.z - Math.cos(a.heading) * sa;
      const distance = Math.hypot(dx, dz);
      if (RADIUS * 2 - distance > overlap) {
        overlap = RADIUS * 2 - distance;
        nx = distance > 1e-6 ? dx / distance : 1;
        nz = distance > 1e-6 ? dz / distance : 0;
      }
    }
  }
  if (overlap === 0) return false;

  a.x -= (nx * overlap) / 2;
  a.z -= (nz * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.z += (nz * overlap) / 2;

  const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (closing > 0) {
    const push = (closing * (1 + BOUNCE)) / 2;
    a.vx -= nx * push;
    a.vz -= nz * push;
    b.vx += nx * push;
    b.vz += nz * push;
  }
  return true;
}
