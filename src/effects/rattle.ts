/** Getaran sesaat: naik turun (meter), lalu miring ke depan dan ke samping (radian). */
export interface Rattle {
  lift: number;
  pitch: number;
  roll: number;
}

/** Kerikil bergetar halus dan cepat, papan jembatan berguncang sedang, kerikil besar menggoyang bodi dengan kuat. */
export type RoughRoad = 'gravel' | 'bridge' | 'pebbles';

const FEEL: Record<RoughRoad, { lift: number; pitch: number; roll: number; pace: number; fullSpeed: number }> = {
  gravel: { lift: 0.024, pitch: 0.0085, roll: 0.0085, pace: 1, fullSpeed: 43 },
  bridge: { lift: 0.042, pitch: 0.014, roll: 0.014, pace: 0.72, fullSpeed: 43 },
  pebbles: { lift: 0.095, pitch: 0.042, roll: 0.076, pace: 0.36, fullSpeed: 28 },
};
const STILL: Rattle = { lift: 0, pitch: 0, roll: 0 };

/**
 * Getaran dan goyangan badan kendaraan di permukaan kasar. Makin kencang makin terasa.
 * Hanya tampilan, jadi tidak memengaruhi laju. `seed` membuat setiap kendaraan bergetar sendiri-sendiri.
 */
export function rattleAt(road: RoughRoad | null, speed: number, time: number, seed: number): Rattle {
  if (!road) return STILL;
  const { lift, pitch, roll, pace, fullSpeed } = FEEL[road];
  const at = time * pace;
  const strength = Math.min(1, Math.abs(speed) / fullSpeed) ** 1.3;
  // Tiga irama yang tidak pernah pas satu sama lain, jadi tidak terasa berulang.
  const shake = (a: number, b: number, c: number) => (Math.sin(at * a + seed) + Math.sin(at * b + seed * 2.3) * 0.7 + Math.sin(at * c + seed * 4.1) * 0.5) / 2.2;
  return { lift: shake(47, 71, 29) * lift * strength, pitch: shake(39, 61, 23) * pitch * strength, roll: shake(43, 67, 19) * roll * strength };
}
