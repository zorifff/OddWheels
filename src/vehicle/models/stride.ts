import type { Gait } from '../../audio/steps';
import type { VehicleMotion } from '../VehicleModel';
import { HIP_HEIGHT, type Person } from './Person';

/** Gerakan orang berlari: dari diam sampai langkah tercepat yang masih enak dilihat. */
export class Stride {
  /** Kaki menapak saat ayunannya paling depan. */
  readonly gait: Gait = { phase: 0, landings: [Math.PI / 2, -Math.PI / 2] };
  /** 0 = diam, 1 = langkah tercepat. */
  pace = 0;
  /** Lebar ayunan kaki (radian). */
  swing = 0;

  constructor(private person: Person) {}

  update(motion: VehicleMotion, dt: number): void {
    const { person, gait } = this;
    const speed = Math.abs(motion.speed);
    this.pace = Math.min(1, speed / 30);
    gait.phase += Math.sign(motion.speed) * (speed < 0.3 ? 0 : 6 + this.pace * 15) * dt;
    const swing = (this.swing = Math.min(1, speed / 4) * (0.55 + this.pace * 0.5));

    person.legs.forEach((leg, i) => {
      const angle = gait.phase + (i ? Math.PI : 0);
      leg.upper.rotation.x = -Math.sin(angle) * swing - swing * 0.2;
      // Betis terlipat ke belakang saat paha diayun maju.
      leg.lower.rotation.x = 0.12 * swing + Math.max(0, Math.cos(angle)) * swing * 1.7;
    });
    person.pelvis.position.y = HIP_HEIGHT - swing * 0.05 + Math.abs(Math.cos(gait.phase)) * swing * 0.09;
    person.pelvis.rotation.y = Math.sin(gait.phase) * swing * 0.16;
    person.torso.rotation.set(0.06 + this.pace * 0.26, -Math.sin(gait.phase) * swing * 0.3, 0);
    person.head.rotation.x = -this.pace * 0.2;
  }
}
