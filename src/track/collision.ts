import { VEHICLE } from '../vehicle/config';
import type { VehicleState } from '../vehicle/VehiclePhysics';
import type { TrackProjection } from './Track';

/** Kecepatan memutar kendaraan sejajar pagar saat menempel (radian per detik). */
const WALL_ALIGN_SPEED = 2.2;

/**
 * Menahan kendaraan supaya tidak menembus pagar.
 * Makin tegak lurus tabrakannya, makin banyak kecepatan yang hilang.
 * Kendaraan yang moncongnya menempel dibelokkan menyusuri pagar supaya tidak macet.
 * Mengembalikan kekuatan benturan dalam m/s (0 = tidak menabrak).
 */
export function resolveBarrier(state: VehicleState, at: TrackProjection, dt: number): number {
  const limit = at.barrier - VEHICLE.collisionRadius;
  if (Math.abs(at.lateral) <= limit) return 0;

  const side = Math.sign(at.lateral);
  // Arah keluar lintasan.
  const outX = -at.tangentZ * side;
  const outZ = at.tangentX * side;
  const overlap = Math.abs(at.lateral) - limit;
  state.x -= outX * overlap;
  state.z -= outZ * overlap;

  const facingX = Math.sin(state.heading);
  const facingZ = Math.cos(state.heading);
  if (facingX * outX + facingZ * outZ > 0) {
    // Sejajarkan ke arah lintasan, atau ke arah sebaliknya bila memang sedang berbalik arah.
    const direction = facingX * at.tangentX + facingZ * at.tangentZ < -0.2 ? -1 : 1;
    const target = Math.atan2(at.tangentX * direction, at.tangentZ * direction) - state.heading;
    const turn = Math.atan2(Math.sin(target), Math.cos(target));
    state.heading += Math.sign(turn) * Math.min(Math.abs(turn), WALL_ALIGN_SPEED * dt);
  }

  const impact = state.vx * outX + state.vz * outZ;
  if (impact <= 0) return 0;

  const along = state.vx * at.tangentX + state.vz * at.tangentZ;
  const keep = 1 - Math.min(0.6, impact / 30);
  state.vx = at.tangentX * along * keep - outX * impact * 0.25;
  state.vz = at.tangentZ * along * keep - outZ * impact * 0.25;
  return impact;
}
