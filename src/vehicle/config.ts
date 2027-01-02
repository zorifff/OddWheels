/**
 * Angka-angka yang menentukan rasa mengemudi.
 * SEMUA kendaraan memakai angka yang sama, jadi skin tidak memengaruhi performa.
 * Satuan: meter, detik, radian.
 */
export const VEHICLE = {
  /** 156 km/jam */
  maxSpeed: 156 / 3.6,
  maxReverseSpeed: 8,
  acceleration: 18,
  /** Tambahan kecepatan maksimal di belakang lawan saat tarikan angin penuh, sekitar 172 km/jam. Lihat race/slipstream.ts. */
  slipstreamBoost: 0.1,
  /** Tambahan tenaga (m/s²) dari tarikan angin, supaya dorongannya langsung terasa. */
  slipstreamPull: 3,
  /** Perubahan kecepatan maksimal di jalan miring. Tanjakan 7% menguranginya 8%, turunan 7% menambahnya 8%. */
  slopeSpeed: 1.1,
  /** Tarikan ke bawah (m/s²) per satuan kemiringan. Lebih kuat dari aslinya, sebanding dengan rem dan gas game ini. */
  slopePull: 26,
  brakePower: 38,
  /** Perlambatan saat gas dilepas. */
  coastDrag: 4,
  /** Perlambatan saat melaju di atas batas kecepatan permukaan (misalnya masuk rumput). */
  overspeedDrag: 16,
  /** Radius putar terkecil saat pelan. */
  minTurnRadius: 6,
  /** Batas gaya belok. Makin besar, makin tajam bisa menikung di kecepatan tinggi. */
  corneringPower: 22,
  /**
   * Gigitan tambahan di awal belokan. Membuat geseran cepat terasa sigap saat ngebut,
   * tapi habis kalau setir ditahan, jadi tikungan panjang tetap butuh rem.
   * Hanya terasa di kecepatan tinggi, supaya mobil tidak liar saat pelan.
   */
  turnInBonus: 20,
  /** Lama gigitan itu habis saat setir ditahan penuh, dan lama pulihnya saat lurus (detik). */
  turnInFade: 0.6,
  turnInRecover: 0.35,
  /** Seberapa cepat gerakan menyamping (slip) hilang. */
  gripRecovery: 10,
  /** Kecepatan setir berputar dari lurus ke penuh, per detik. */
  steerSpeed: 12,
  /** Radius tabrakan, sama untuk semua skin. */
  collisionRadius: 1.3,
} as const;

export interface Surface {
  /** Pengali kecepatan maksimal. */
  speed: number;
  /** Pengali cengkeraman untuk belok dan rem. */
  grip: number;
}

export const SURFACES = {
  asphalt: { speed: 1, grip: 1 },
  wood: { speed: 1, grip: 0.9 },
  dirt: { speed: 1, grip: 0.9 },
  gravel: { speed: 1, grip: 0.92 },
  sandRoad: { speed: 1, grip: 0.9 },
  // Di luar jalan
  grass: { speed: 0.4, grip: 0.65 },
  sidewalk: { speed: 0.5, grip: 0.8 },
  sand: { speed: 0.38, grip: 0.6 },
  bog: { speed: 0.32, grip: 0.55 },
  snow: { speed: 0.4, grip: 0.5 },
  // Rintangan di tengah jalan
  wetSand: { speed: 0.65, grip: 0.75 },
  drift: { speed: 0.6, grip: 0.65 },
  pebbles: { speed: 0.72, grip: 0.72 },
  mud: { speed: 0.55, grip: 0.5 },
  ice: { speed: 1, grip: 0.35 },
} as const satisfies Record<string, Surface>;

export type SurfaceName = keyof typeof SURFACES;

const names = new Map<Surface, SurfaceName>(Object.entries(SURFACES).map(([name, surface]) => [surface, name as SurfaceName]));

export function surfaceName(surface: Surface): SurfaceName {
  return names.get(surface)!;
}
