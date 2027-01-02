import { slopeAt, type Track } from '../track/Track';
import { resolveBarrier } from '../track/collision';
import { stepVehicle, type DriveInput } from '../vehicle/VehiclePhysics';
import type { Driver, Racer } from './Racer';
import type { RacingLine } from './racingLine';
import { nextSlipstream, shelterOf } from './slipstream';
import { collideVehicles } from './vehicleCollision';

const COUNTDOWN = 3;
const GRID_FIRST_ROW = 5;
const GRID_ROW_GAP = 7;
const GRID_LANE = 2.8;

/**
 * Aturan satu balapan. Tidak tahu apa pun soal gambar,
 * jadi bisa disimulasikan cepat di dalam tes otomatis.
 */
export class Race {
  /** Detik sejak lampu hijau. */
  time = 0;
  /** Sisa hitung mundur. Selama di atas 0 semua kendaraan diam. */
  countdown = COUNTDOWN;
  readonly distance: number;

  /** Urutan `racers` adalah urutan posisi start. */
  constructor(
    readonly track: Track,
    readonly line: RacingLine,
    readonly racers: Racer[],
    /** Mengemudikan kendaraan yang sudah finis, supaya tidak berhenti di tengah jalan. */
    private afterFinish: () => Driver,
  ) {
    this.distance = track.length * track.definition.laps;
    racers.forEach((racer, i) => {
      const behind = GRID_FIRST_ROW + Math.floor(i / 2) * GRID_ROW_GAP + (i % 2) * (GRID_ROW_GAP / 2);
      racer.place(track, -Math.round(behind / track.spacing), i % 2 ? GRID_LANE : -GRID_LANE);
      racer.progress = racer.at.distance - track.length;
      racer.surface = track.surfaceAt(racer.at.distance, racer.at.lateral);
    });
  }

  step(dt: number): void {
    for (const racer of this.racers) racer.previous = { ...racer.state };
    if (this.countdown > 0) {
      this.countdown = Math.max(0, this.countdown - dt);
      return;
    }
    this.time += dt;

    // Semua keputusan diambil dulu, baru semua bergerak, supaya urutan daftar tidak menguntungkan siapa pun.
    const inputs: DriveInput[] = this.racers.map((racer) => racer.driver.drive(racer, this, dt));
    const shelters = this.racers.map((racer) => shelterOf(racer, this.racers, this.track));
    this.racers.forEach((racer, i) => {
      racer.input = inputs[i];
      racer.slipstream = nextSlipstream(racer.slipstream, shelters[i], dt);
      stepVehicle(racer.state, inputs[i], racer.surface, dt, racer.slipstream, slopeAt(racer.at, racer.state.heading).ahead);
    });

    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        this.collide(this.racers[i], this.racers[j]);
      }
    }
    for (const racer of this.racers) this.updateOnTrack(racer, dt);
  }

  private collide(a: Racer, b: Racer): void {
    const { vx, vz } = a.state;
    if (!collideVehicles(a.state, b.state)) return;
    const force = Math.hypot(a.state.vx - vx, a.state.vz - vz);
    for (const { impact } of [a, b]) impact.vehicle = Math.max(impact.vehicle, force);
  }

  private updateOnTrack(racer: Racer, dt: number): void {
    const { track } = this;
    const before = racer.at.distance;
    racer.at = track.project(racer.state.x, racer.state.z, racer.at.index);
    racer.impact.rail = Math.max(racer.impact.rail, resolveBarrier(racer.state, racer.at, dt));
    racer.state.y = racer.at.height;
    racer.surface = track.surfaceAt(racer.at.distance, racer.at.lateral, racer.at.shortcut);

    // Garis start adalah meter 0 sekaligus meter terakhir, jadi lompatannya diluruskan.
    let moved = racer.at.distance - before;
    if (moved > track.length / 2) moved -= track.length;
    else if (moved < -track.length / 2) moved += track.length;
    racer.progress += moved;

    if (racer.finishTime === null && racer.progress >= this.distance) {
      // Hitung saat garis dilewati, lebih teliti dari 1/60 detik.
      const late = moved > 0 ? (racer.progress - this.distance) / moved : 0;
      racer.finishTime = this.time - late * dt;
      racer.driver = this.afterFinish();
    }
  }

  /** Mengembalikan kendaraan ke tengah jalan di tempatnya sekarang. */
  resetToRoad(racer: Racer): void {
    const before = racer.at.distance;
    racer.place(this.track, racer.at.index, 0);
    // Pembulatan ke sampel terdekat tidak boleh menambah jarak tempuh.
    racer.progress += Math.min(0, racer.at.distance - before);
  }

  /** Peserta dari posisi pertama sampai terakhir. */
  standings(): Racer[] {
    return [...this.racers].sort((a, b) => {
      if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
      if (a.finishTime !== null) return -1;
      if (b.finishTime !== null) return 1;
      return b.progress - a.progress;
    });
  }

  /** Putaran yang sedang dijalani, mulai dari 1. */
  lapOf(racer: Racer): number {
    const lap = Math.floor(racer.progress / this.track.length) + 1;
    return Math.max(1, Math.min(this.track.definition.laps, lap));
  }

  isWrongWay(racer: Racer): boolean {
    const { vx, vz, heading } = racer.state;
    const facing = Math.sin(heading) * racer.at.tangentX + Math.cos(heading) * racer.at.tangentZ;
    const moving = vx * racer.at.tangentX + vz * racer.at.tangentZ;
    return facing < -0.3 && moving < -3;
  }
}
