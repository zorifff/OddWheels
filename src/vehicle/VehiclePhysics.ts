import { VEHICLE, type Surface } from './config';

/** Perintah untuk kendaraan. Bisa berasal dari keyboard, atau dari bot di tahap 2. */
export interface DriveInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (kiri) .. 1 (kanan)
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  /** Arah hadap. 0 = sumbu +Z, bertambah = berputar ke kiri. */
  heading: number;
  /** Posisi setir yang sudah dihaluskan, -1..1. */
  steer: number;
  /** Sisa gigitan awal belokan, 1 = penuh. Lihat VEHICLE.turnInBonus. */
  bite: number;
}

export function createVehicleState(x: number, y: number, z: number, heading: number): VehicleState {
  return { x, y, z, vx: 0, vz: 0, heading, steer: 0, bite: 1 };
}

/** Kecepatan searah hadap kendaraan (m/s). Negatif berarti mundur. */
export function forwardSpeed(s: VehicleState): number {
  return s.vx * Math.sin(s.heading) + s.vz * Math.cos(s.heading);
}

/** Kecepatan menyamping (m/s). Positif berarti tergelincir ke kanan. */
export function sideSpeed(s: VehicleState): number {
  return -s.vx * Math.cos(s.heading) + s.vz * Math.sin(s.heading);
}

/** Menggeser nilai menuju target, paling jauh sebesar maxDelta. */
function approach(value: number, target: number, maxDelta: number): number {
  return value < target ? Math.min(target, value + maxDelta) : Math.max(target, value - maxDelta);
}

/**
 * Memajukan kendaraan selama dt detik.
 *
 * Inti rasa mengemudinya: kecepatan belok dibatasi cengkeraman ban.
 * Rumusnya kecepatanPutar = gayaBelok / kecepatan, sehingga makin kencang
 * makin lebar radius beloknya. Pemain harus mengerem sebelum tikungan tajam.
 *
 * `slipstream` 0..1 adalah tarikan angin dari kendaraan di depan.
 * `slope` adalah kemiringan jalan searah hadap kendaraan; positif berarti menanjak.
 */
export function stepVehicle(s: VehicleState, input: DriveInput, surface: Surface, dt: number, slipstream = 0, slope = 0): void {
  s.steer = approach(s.steer, input.steer, VEHICLE.steerSpeed * dt);

  // 1. Belok. Setir dibalik otomatis saat mundur, seperti mobil sungguhan.
  const before = forwardSpeed(s);
  const speed = Math.abs(before);
  const rush = Math.min(1, speed / VEHICLE.maxSpeed) ** 2;
  const power = (VEHICLE.corneringPower + VEHICLE.turnInBonus * s.bite * rush) * surface.grip;
  const yawLimit = Math.min(speed / VEHICLE.minTurnRadius, power / Math.max(speed, 1));
  const rest = 1 - Math.abs(s.steer);
  s.bite = approach(s.bite, rest, dt / (rest < s.bite ? VEHICLE.turnInFade : VEHICLE.turnInRecover));
  s.heading -= s.steer * yawLimit * Math.sign(before) * dt;

  // 2. Pecah kecepatan menjadi maju dan menyamping terhadap arah hadap yang baru.
  let forward = forwardSpeed(s);
  let side = sideSpeed(s);
  side *= Math.exp(-VEHICLE.gripRecovery * surface.grip * dt);

  // 3. Gas, rem, dan mundur.
  const limit = VEHICLE.maxSpeed * surface.speed * (1 + VEHICLE.slipstreamBoost * slipstream) * (1 - VEHICLE.slopeSpeed * slope);
  // Menanjak membantu rem dan membebani gas; turunan sebaliknya.
  const pull = VEHICLE.slopePull * slope;
  if (input.brake > 0) {
    forward =
      forward > 0
        ? approach(forward, 0, (VEHICLE.brakePower * surface.grip * input.brake + pull) * dt)
        : approach(forward, -VEHICLE.maxReverseSpeed, VEHICLE.acceleration * 0.6 * input.brake * dt);
  } else if (forward > limit) {
    forward = approach(forward, limit, VEHICLE.overspeedDrag * dt);
  } else if (input.throttle > 0) {
    // Tenaga berkurang saat mendekati kecepatan maksimal, tapi tidak pernah nol.
    const ratio = Math.max(0, forward) / limit;
    const power = Math.max(0.8, VEHICLE.acceleration * (1 - ratio * ratio) - pull) + VEHICLE.slipstreamPull * slipstream;
    forward = approach(forward, limit, power * input.throttle * dt);
  } else {
    // Tarikannya selalu kalah dari coastDrag, jadi kendaraan yang diam tidak menggelinding.
    forward = approach(forward, 0, (VEHICLE.coastDrag + pull * Math.sign(forward)) * dt);
  }

  // 4. Gabungkan lagi, lalu pindahkan posisi.
  const sin = Math.sin(s.heading);
  const cos = Math.cos(s.heading);
  s.vx = forward * sin - side * cos;
  s.vz = forward * cos + side * sin;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
}
