import { VEHICLE } from '../vehicle/config';

export interface EngineSpec {
  idle: number;
  redline: number;
  /** Kecepatan tertinggi setiap gigi, sebagai bagian dari kecepatan maksimal kendaraan. */
  gears: number[];
}

const SHIFT_TIME = 0.16;

/**
 * Mesin dan gigi pura-pura. Hanya untuk telinga: kendaraan melaju dengan fisika yang sama,
 * mesin ini tinggal menebak putaran yang cocok dengan kecepatannya.
 */
export class EngineSim {
  gear = 0;
  rpm: number;
  /** Seberapa keras mesin bekerja, 0..1. */
  load = 0;
  private shifting = 0;

  constructor(readonly spec: EngineSpec) {
    this.rpm = spec.idle;
  }

  /** 0 = langsam, 1 = putaran tertinggi. */
  get level(): number {
    return (this.rpm - this.spec.idle) / (this.spec.redline - this.spec.idle);
  }

  private rpmIn(gear: number, speed: number): number {
    return (this.spec.redline * speed) / (this.spec.gears[gear] * VEHICLE.maxSpeed);
  }

  /** `parked` berarti kopling ditekan: gas hanya menaikkan putaran, seperti menunggu lampu hijau. */
  update(speed: number, throttle: number, parked: boolean, dt: number): void {
    const { idle, redline, gears } = this.spec;
    this.shifting = Math.max(0, this.shifting - dt);
    let target = idle + throttle * (redline - idle) * 0.62;
    if (parked) {
      this.gear = 0;
    } else {
      if (this.shifting === 0) {
        const before = this.gear;
        if (this.gear < gears.length - 1 && this.rpmIn(this.gear, speed) > redline * 0.94) this.gear++;
        else if (this.gear > 0 && this.rpmIn(this.gear - 1, speed) < redline * 0.74) this.gear--;
        if (this.gear !== before) this.shifting = SHIFT_TIME;
      }
      // Saat mulai jalan kopling masih selip, jadi putaran tidak jatuh di bawah ini.
      const slip = idle + throttle * (redline - idle) * 0.24;
      target = Math.min(redline, Math.max(slip, this.rpmIn(this.gear, speed)));
    }
    this.rpm += (target - this.rpm) * (1 - Math.exp(-dt * (parked ? 7 : 14)));
    const wanted = this.shifting > 0 ? 0 : throttle;
    this.load += (wanted - this.load) * (1 - Math.exp(-dt * 16));
  }
}
