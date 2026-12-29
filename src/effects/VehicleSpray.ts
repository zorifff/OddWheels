import { Vector3 } from 'three';
import type { Racer } from '../race/Racer';
import type { Theme } from '../track/themes';
import { SURFACES, surfaceName, type SurfaceName } from '../vehicle/config';
import { forwardSpeed, sideSpeed } from '../vehicle/VehiclePhysics';
import type { Particles } from './Particles';
import { sprayFor, type Spray } from './surfaceSpray';

/** Kendaraan yang lebih jauh dari ini tidak perlu partikel; butirannya terlalu kecil untuk terlihat. */
const VISIBLE_DISTANCE = 95;
const MIN_SPEED = 2.5;
/** Perlambatan sekeras ini (m/s²) membuat ban berasap di aspal. */
const HARD_BRAKING = 22;

/** Menyemburkan butiran dari kendaraan sesuai permukaan yang diinjaknya. Hanya membaca keadaan balapan. */
export class VehicleSpray {
  private sprays = new Map<SurfaceName, Spray>();
  private lastSurface = new WeakMap<Racer, SurfaceName>();
  private lastSpeed = new WeakMap<Racer, number>();
  private at = new Vector3();
  private velocity = new Vector3();

  constructor(private particles: Particles) {}

  setTheme(theme: Theme): void {
    for (const name of Object.keys(SURFACES) as SurfaceName[]) this.sprays.set(name, sprayFor(name, theme));
  }

  /** `stance` = setengah jarak roda kiri dan kanan. */
  update(racer: Racer, stance: number, camera: Vector3, dt: number): void {
    const { state } = racer;
    const speed = Math.abs(forwardSpeed(state));
    const surface = surfaceName(racer.surface);
    const changed = this.lastSurface.get(racer) !== surface;
    const braking = ((this.lastSpeed.get(racer) ?? speed) - speed) / dt;
    this.lastSurface.set(racer, surface);
    this.lastSpeed.set(racer, speed);
    if (speed < MIN_SPEED || Math.hypot(state.x - camera.x, state.z - camera.z) > VISIBLE_DISTANCE) return;

    const spray = this.sprays.get(surface)!;
    const pace = Math.min(1, speed / 17);
    const slide = Math.min(1, Math.abs(sideSpeed(state)) / 5 + Math.abs(state.steer) * pace * 0.4);
    const effort = pace * (0.65 + slide * 0.7);
    if (spray.dust) this.puff(racer, stance, spray.dust, spray.dust.rate * effort * dt);
    else if (surface === 'asphalt' && braking > HARD_BRAKING) this.puff(racer, stance, { color: 0xc9ccd2, size: 0.6 }, 26 * dt);
    // Saat baru menginjak permukaan lain ada semburan sekali, seperti menghantam genangan.
    for (const bit of spray.bits) this.throwBits(racer, stance, bit, bit.rate * (effort * dt + (changed ? pace * 0.16 : 0)));
  }

  /** Mengubah laju per detik menjadi jumlah utuh. Sisanya diundi, jadi rata-ratanya tetap tepat. */
  private times(amount: number): number {
    return Math.floor(amount) + (Math.random() < amount % 1 ? 1 : 0);
  }

  /** Titik di belakang kendaraan, di salah satu sisi rodanya. */
  private place(racer: Racer, stance: number): number {
    const { x, y, z, heading } = racer.state;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const side = (Math.random() < 0.5 ? -1 : 1) * (stance + (Math.random() - 0.5) * 0.3);
    const back = -1.15 - Math.random() * 0.5;
    this.at.set(x + sin * back - cos * side, y + 0.1, z + cos * back + sin * side);
    return side;
  }

  private puff(racer: Racer, stance: number, dust: { color: number; size: number }, amount: number): void {
    for (let i = this.times(amount); i > 0; i--) {
      this.place(racer, stance);
      const { vx, vz } = racer.state;
      const keep = 0.3 + Math.random() * 0.3;
      this.velocity.set(vx * keep + (Math.random() - 0.5) * 2.6, 1.1 + Math.random() * 1.6, vz * keep + (Math.random() - 0.5) * 2.6);
      this.particles.emit('dust', this.at, this.velocity, dust.color, dust.size * (0.7 + Math.random() * 0.6), 0.8 + Math.random() * 0.9);
    }
  }

  private throwBits(racer: Racer, stance: number, bit: Spray['bits'][number], amount: number): void {
    const { vx, vz, heading } = racer.state;
    for (let i = this.times(amount); i > 0; i--) {
      const side = this.place(racer, stance);
      // Terlempar ke atas dan ke luar, tapi masih terbawa laju kendaraan, jadi lama terlihat.
      const out = Math.sign(side) * (0.4 + Math.random() * 2);
      const keep = 0.5 + Math.random() * 0.4;
      this.velocity.set(
        vx * keep - Math.cos(heading) * out + (Math.random() - 0.5) * 1.6,
        bit.lift * (0.6 + Math.random() * 0.8),
        vz * keep + Math.sin(heading) * out + (Math.random() - 0.5) * 1.6,
      );
      this.particles.emit(bit.grain, this.at, this.velocity, bit.color, bit.size * (0.6 + Math.random() * 0.9), 0.55 + Math.random() * 0.5);
    }
  }
}
