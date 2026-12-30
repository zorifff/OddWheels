import { Group, type Mesh, type Object3D } from 'three';
import type { VehicleMotion } from '../VehicleModel';

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/** Badan mobil: miring ke luar tikungan, menunduk saat mengerem, dan bergetar halus karena mesin. */
export class CarSway {
  private time = 0;
  private previousSpeed = 0;

  constructor(
    private body: Object3D,
    private shake = 0.012,
    /** Seberapa empuk suspensinya. Kecil = badan hampir tidak miring. */
    private softness = 1,
  ) {}

  update({ speed, steer }: VehicleMotion, dt: number): void {
    this.time += dt;
    const ease = 1 - Math.exp(-8 * dt);
    const lean = -steer * Math.min(1, Math.abs(speed) / 15) * 0.09 * this.softness;
    const pitch = clamp((-(speed - this.previousSpeed) / dt) * 0.004, 0.09) * this.softness;
    this.previousSpeed = speed;
    this.body.rotation.z += (lean - this.body.rotation.z) * ease;
    this.body.rotation.x += (pitch - this.body.rotation.x) * ease;
    this.body.position.y = Math.sin(this.time * 22) * this.shake * Math.min(1, 0.3 + Math.abs(speed) / 20);
  }
}

/** Benda tinggi di atas pegas: tertinggal saat digas, terlempar ke depan saat direm, lalu bergoyang sampai tenang. */
export class Wobble {
  private pitch = 0;
  private roll = 0;
  private pitchSpeed = 0;
  private rollSpeed = 0;
  private previousSpeed?: number;

  constructor(
    private object: Object3D,
    private stiffness = 130,
    private damping = 5,
  ) {}

  update({ speed, steer }: VehicleMotion, dt: number): void {
    const push = clamp((speed - (this.previousSpeed ?? speed)) / dt, 40) * -0.45;
    const swing = -steer * Math.min(1, Math.abs(speed) / 15) * 16;
    this.previousSpeed = speed;
    // Langkahnya kecil-kecil, supaya pegasnya tidak meledak saat frame-nya lambat.
    const steps = Math.ceil(dt / 0.01);
    for (let i = 0; i < steps; i++) {
      const h = dt / steps;
      this.pitchSpeed += (push - this.pitch * this.stiffness - this.pitchSpeed * this.damping) * h;
      this.rollSpeed += (swing - this.roll * this.stiffness - this.rollSpeed * this.damping) * h;
      this.pitch += this.pitchSpeed * h;
      this.roll += this.rollSpeed * h;
    }
    this.object.rotation.x = clamp(this.pitch, 0.3);
    this.object.rotation.z = clamp(this.roll, 0.3);
  }
}

/** Sepeda, motor, kuda, dan pelari justru merebah ke dalam tikungan supaya seimbang. */
export function leanIntoTurn(body: Object3D, { speed, steer }: VehicleMotion, max: number, dt: number): void {
  const lean = steer * Math.min(1, Math.abs(speed) / 20) * max;
  body.rotation.z += (lean - body.rotation.z) * (1 - Math.exp(-7 * dt));
}

/** Kumpulan roda yang berputar sesuai kecepatan. Roda depan ikut berbelok. */
export class Wheels {
  private wheels: { steering: Group; spinning: Mesh; radius: number; steers: boolean }[] = [];

  constructor(
    private parent: Object3D,
    private maxSteer = 0.45,
  ) {}

  /** `mesh` boleh dipakai ulang; setiap roda mendapat salinannya sendiri. */
  add(mesh: Mesh, radius: number, x: number, z: number, steers = false): void {
    const steering = new Group();
    steering.position.set(x, radius, z);
    const spinning = mesh.clone();
    steering.add(spinning);
    this.parent.add(steering);
    this.wheels.push({ steering, spinning, radius, steers });
  }

  update({ speed, steer }: VehicleMotion, dt: number): void {
    for (const wheel of this.wheels) {
      wheel.spinning.rotation.x += (speed / wheel.radius) * dt;
      if (wheel.steers) wheel.steering.rotation.y = -steer * this.maxSteer;
    }
  }
}

/** Badan di atas pegas yang panjang: naik turun mengikuti jalan, makin kencang makin ramai. */
export class Bounce {
  private time = 0;

  constructor(
    private body: Object3D,
    /** Pantulan tertinggi dari letak diamnya (meter). */
    private height: number,
    private rest = body.position.y,
  ) {}

  /** Seberapa jauh badannya sedang terangkat (meter). */
  get offset(): number {
    return this.body.position.y - this.rest;
  }

  update({ speed }: VehicleMotion, dt: number): void {
    this.time += dt;
    const lively = Math.min(1, Math.abs(speed) / 22);
    this.body.position.y = this.rest + (Math.sin(this.time * 10.5) * 0.6 + Math.sin(this.time * 6.1 + 1) * 0.4) * this.height * lively;
  }
}
