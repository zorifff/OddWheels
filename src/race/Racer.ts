import type { Track, TrackProjection } from '../track/Track';
import { SURFACES, type Surface } from '../vehicle/config';
import { createVehicleState, type DriveInput, type VehicleState } from '../vehicle/VehiclePhysics';
import type { Race } from './Race';

/** Sesuatu yang mengemudi: pemain lewat keyboard, atau bot. */
export interface Driver {
  drive(racer: Racer, race: Race, dt: number): DriveInput;
}

/** Satu peserta balapan. Pemain dan bot memakai kelas dan fisika yang sama persis. */
export class Racer {
  state!: VehicleState;
  /** Keadaan satu langkah sebelumnya, untuk menghaluskan gambar. */
  previous!: VehicleState;
  at!: TrackProjection;
  surface: Surface = SURFACES.asphalt;
  /** Jarak tempuh dari garis start (meter). Mundur atau berbalik arah menguranginya. */
  progress = 0;
  finishTime: number | null = null;
  /** Tarikan angin yang terkumpul, 0..1. Lihat slipstream.ts. */
  slipstream = 0;
  /** Perintah terakhir dari pengemudinya. */
  input: DriveInput = { throttle: 0, brake: 0, steer: 0 };
  /** Benturan terkeras (m/s) sejak terakhir dibaca. Hanya untuk suara; pembacanya yang mengosongkan. */
  readonly impact = { rail: 0, vehicle: 0 };

  constructor(
    /** Id kendaraannya. Namanya di layar diambil dari kamus oleh ui/racerName.ts. */
    readonly id: string,
    public driver: Driver,
    readonly isPlayer = false,
  ) {}

  /** Menaruh kendaraan dalam keadaan diam, menghadap arah lintasan. */
  place(track: Track, index: number, lateral: number): void {
    const { position, tangent, right } = track.sample(index);
    const x = position.x + right.x * lateral;
    const z = position.z + right.z * lateral;
    this.state = createVehicleState(x, position.y, z, Math.atan2(tangent.x, tangent.z));
    this.previous = { ...this.state };
    this.slipstream = 0;
    this.at = track.project(x, z);
  }
}
