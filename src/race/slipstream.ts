import type { Track } from '../track/Track';
import { forwardSpeed } from '../vehicle/VehiclePhysics';
import type { Racer } from './Racer';

/**
 * Tarikan angin: kendaraan di depan membelah udara, jadi yang menempel di belakangnya melaju lebih kencang.
 * Berlaku sama untuk pemain dan bot. Besar dorongannya ada di VEHICLE.slipstreamBoost.
 */
export const SLIPSTREAM = {
  /** Sejauh ini (meter) tarikannya masih penuh, lalu melemah sampai `reach`. */
  full: 14,
  reach: 26,
  /** Geseran ke samping (meter) yang masih penuh, dan yang sudah keluar dari tarikan. */
  core: 1.2,
  edge: 2.6,
  /** Keduanya harus melaju minimal sekencang ini (m/s). Di kerumunan yang pelan, angin tidak terasa. */
  minSpeed: 18,
  /** Lama terkumpul sampai penuh, dan lama habisnya setelah keluar untuk menyalip (detik). */
  build: 0.8,
  fade: 1.8,
};

/** 1 sampai `from`, lalu turun lurus menjadi 0 di `to`. */
const fall = (value: number, from: number, to: number) => Math.max(0, Math.min(1, (to - value) / (to - from)));

/** Seberapa dalam sebuah kendaraan berada di belakang kendaraan lain, 0..1. */
export function shelterOf(racer: Racer, racers: readonly Racer[], track: Track): number {
  if (forwardSpeed(racer.state) < SLIPSTREAM.minSpeed) return 0;
  let best = 0;
  for (const other of racers) {
    if (other === racer) continue;
    let gap = other.at.distance - racer.at.distance;
    // Lawan bisa sudah melewati garis start sementara kita belum.
    if (gap < -track.length / 2) gap += track.length;
    if (gap <= 0 || gap > SLIPSTREAM.reach) continue;
    const along = other.state.vx * racer.at.tangentX + other.state.vz * racer.at.tangentZ;
    if (along < SLIPSTREAM.minSpeed) continue;
    const beside = Math.abs(other.at.lateral - racer.at.lateral);
    best = Math.max(best, fall(gap, SLIPSTREAM.full, SLIPSTREAM.reach) * fall(beside, SLIPSTREAM.core, SLIPSTREAM.edge));
  }
  return best;
}

/** Tarikan terkumpul dan habis pelan-pelan, supaya masih ada sisa dorongan saat keluar untuk menyalip. */
export function nextSlipstream(current: number, shelter: number, dt: number): number {
  return shelter > current ? Math.min(shelter, current + dt / SLIPSTREAM.build) : Math.max(shelter, current - dt / SLIPSTREAM.fade);
}
