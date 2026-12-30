import type { Random } from '../core/random';
import { VEHICLE } from '../vehicle/config';
import type { DriveInput } from '../vehicle/VehiclePhysics';
import type { Race } from './Race';
import type { Driver, Racer } from './Racer';

/** Sifat bot. Mesinnya sama semua; yang berbeda hanya cara mengemudi. */
export interface BotSkill {
  /** Keberanian menikung: bagian dari batas cengkeraman yang dipakai (1 = tepat di batas). */
  pace: number;
  /** Peluang salah perhitungan di setiap ruas jalan, 0..1. */
  mistakes: number;
  /** Kebiasaan sedikit ke kiri (-) atau kanan (+) dari jalur ideal, dalam meter. */
  lane: number;
}

const FULL_STOP: DriveInput = { throttle: 0, brake: 0, steer: 0 };
/** Panjang ruas untuk mengundi suasana hati bot. */
const MOOD_LENGTH = 110;
const STUCK_TIME = 2;
/** Sedekat ini di depan atau belakang (meter) berarti bersebelahan. */
const ALONGSIDE = 5;
/** Jarak ke samping yang dijaga saat bersebelahan. Dua kendaraan bersentuhan di 2,4 meter. */
const ELBOW_ROOM = 2.9;

export class BotDriver implements Driver {
  private dodge = 0;
  /** Ruang ke samping yang tersisa di antara kendaraan yang sedang bersebelahan. */
  private room = { low: -Infinity, high: Infinity };
  private stuck = 0;
  private moodSection = NaN;
  /** 1 = perhitungan tepat, di atas 1 = terlalu percaya diri. */
  private mood = 1;

  constructor(
    public skill: BotSkill,
    private random: Random = Math.random,
  ) {}

  drive(racer: Racer, race: Race, dt: number): DriveInput {
    const { state, at } = racer;
    const { track, line } = race;
    const n = track.samples.length;
    const speed = Math.hypot(state.vx, state.vz);

    this.stuck = speed < 2 ? this.stuck + dt : 0;
    if (this.stuck > STUCK_TIME) {
      this.stuck = 0;
      race.resetToRoad(racer);
      return FULL_STOP;
    }

    const section = Math.floor(racer.progress / MOOD_LENGTH);
    if (section !== this.moodSection) {
      this.moodSection = section;
      const slip = this.random() < this.skill.mistakes;
      this.mood = slip ? 1.35 + this.random() * 0.35 : 0.96 + this.random() * 0.08;
    }

    const ahead = this.watchTraffic(racer, race, speed, dt);

    // Setir: bidik sebuah titik di depan pada jalur ideal. Makin kencang, makin jauh pandangannya.
    const aim = at.index + Math.round((7 + speed * 0.38) / track.spacing);
    const { low, high } = this.room;
    const free = line.offsets[((aim % n) + n) % n] + this.skill.lane + this.dodge;
    const wanted = low > high ? (low + high) / 2 : Math.max(low, Math.min(high, free));
    const target = track.sample(aim);
    const limit = target.halfWidth - 1.3;
    const offset = Math.max(-limit, Math.min(limit, wanted));
    const dx = target.position.x + target.right.x * offset - state.x;
    const dz = target.position.z + target.right.z * offset - state.z;
    const angle = Math.atan2(dx, dz) - state.heading;
    const steer = -Math.atan2(Math.sin(angle), Math.cos(angle)) * 4;

    // Rem: kecepatan tertinggi sekarang yang masih sempat diturunkan sebelum tikungan di depan.
    const cornering = VEHICLE.corneringPower * this.skill.pace * this.mood;
    const braking = VEHICLE.brakePower * racer.surface.grip * 0.6;
    const here = track.sample(at.index).position.y;
    let safe = Infinity;
    for (let k = 0; k * track.spacing < 70; k++) {
      const index = (at.index + k + n) % n;
      const grip = Math.min(line.grips[index], k < 3 ? racer.surface.grip : 1);
      const corner = (cornering * grip) / Math.max(line.curvatures[index], 1e-4);
      // Tikungan yang lebih rendah harus direm lebih awal, karena turunan melawan rem.
      const climb = track.sample(index).position.y - here;
      safe = Math.min(safe, corner + 2 * braking * k * track.spacing + 2 * VEHICLE.slopePull * climb);
    }
    safe = Math.sqrt(safe);

    const brake = ahead === 'brake' || speed > safe * 1.04;
    return {
      throttle: !brake && ahead !== 'lift' && speed < safe ? 1 : 0,
      brake: brake ? 1 : 0,
      steer: Math.max(-1, Math.min(1, steer)),
    };
  }

  /**
   * Memberi ruang untuk yang bersebelahan, dan menghindar ke samping yang di depan.
   * Mengembalikan apa yang harus dilakukan dengan gas kalau jalannya masih tertutup.
   */
  private watchTraffic(racer: Racer, race: Race, speed: number, dt: number): 'clear' | 'lift' | 'brake' {
    let wanted = 0;
    let nearest = Infinity;
    let action: 'clear' | 'lift' | 'brake' = 'clear';
    this.room = { low: -Infinity, high: Infinity };
    const { offsets } = race.line;

    for (const other of race.racers) {
      if (other === racer) continue;
      let gap = other.at.distance - racer.at.distance;
      if (gap < -race.track.length / 2) gap += race.track.length;
      else if (gap > race.track.length / 2) gap -= race.track.length;
      const beside = other.at.lateral - racer.at.lateral;
      if (Math.abs(gap) < ALONGSIDE && Math.abs(beside) > 1.6) {
        if (beside > 0) this.room.high = Math.min(this.room.high, other.at.lateral - ELBOW_ROOM);
        else this.room.low = Math.max(this.room.low, other.at.lateral + ELBOW_ROOM);
        continue;
      }
      const closing = speed - Math.hypot(other.state.vx, other.state.vz);
      const range = 9 + Math.max(0, closing) * 1.2;
      if (gap <= 0 || gap > range || gap > nearest || closing < -1) continue;
      if (Math.abs(beside) > 2.8) continue;

      nearest = gap;
      // Lewat sisi yang ruangnya lebih lapang.
      const side = other.at.lateral > 0 ? -1 : 1;
      wanted = other.at.lateral + side * 3.4 - offsets[racer.at.index] - this.skill.lane;
      const blocked = Math.abs(beside) < 2.2;
      action = blocked && gap < 5 && closing > 5 ? 'brake' : blocked && gap < 7 && closing > 1 ? 'lift' : 'clear';
    }

    const step = 5 * dt;
    this.dodge += Math.max(-step, Math.min(step, wanted - this.dodge));
    return action;
  }
}
