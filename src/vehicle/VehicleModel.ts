import type { Object3D } from 'three';
import type { Gait } from '../audio/steps';

/** Data gerakan yang boleh dipakai model untuk animasi. */
export interface VehicleMotion {
  /** m/s, negatif saat mundur. */
  speed: number;
  /** -1 (kiri) .. 1 (kanan) */
  steer: number;
}

/**
 * Bentuk 3D sebuah kendaraan. Murni tampilan: tidak pernah memengaruhi fisika.
 * Kuda, sepeda, dan pelari di tahap 4 cukup memenuhi kontrak yang sama.
 * Model menghadap +Z dan titik asalnya di permukaan tanah.
 */
export interface VehicleModel {
  root: Object3D;
  /** Hanya untuk yang berkaki. Dibaca suara supaya bunyi langkah pas dengan gerakannya. */
  gait?: Gait;
  animate(motion: VehicleMotion, dt: number): void;
}
