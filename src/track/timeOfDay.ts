import { Color } from 'three';
import type { Theme } from './themes';

export type TimeOfDay = 'bawaan' | 'siang' | 'senja' | 'malam';

export const TIMES_OF_DAY: TimeOfDay[] = ['bawaan', 'siang', 'senja', 'malam'];
export const DEFAULT_TIME: TimeOfDay = 'bawaan';

export function isTimeOfDay(value: string | null): value is TimeOfDay {
  return (TIMES_OF_DAY as string[]).includes(value ?? '');
}

function mixHex(a: number, b: number, t: number): number {
  return new Color(a).lerp(new Color(b), t).getHex();
}

function scaleHex(hex: number, factor: number): number {
  return new Color(hex).multiplyScalar(factor).getHex();
}

/**
 * Mengubah cahaya, langit, kabut, dan bintang sebuah tema map mengikuti waktu pilihan pemain.
 * `bawaan` mempertahankan suasana asli setiap map apa adanya.
 */
export function adaptTheme(base: Theme, time: TimeOfDay): Theme {
  if (time === 'bawaan') return base;

  if (time === 'siang') {
    return {
      ...base,
      sky: mixHex(base.sky, 0xcbe8f8, 0.72),
      zenith: 0x2f7ec8,
      clouds: Math.min(base.clouds, 0.42),
      cloudColor: 0xffffff,
      fog: [Math.max(160, base.fog[0]), Math.max(860, base.fog[1])],
      sun: { color: 0xfff3d6, intensity: 3.1, direction: [0.56, 0.8, -0.42] },
      ambient: { sky: 0xd6edff, ground: mixHex(base.ambient.ground, base.ground, 0.35), intensity: 1.55 },
      stars: 0,
      headlights: false,
    };
  }

  if (time === 'senja') {
    return {
      ...base,
      sky: mixHex(base.sky, 0xe88964, 0.78),
      zenith: 0x2c2a63,
      clouds: Math.max(0.3, Math.min(0.58, base.clouds)),
      cloudColor: 0xf2967c,
      fog: [Math.min(base.fog[0], 135), Math.max(520, Math.min(base.fog[1], 880))],
      sun: { color: 0xff8d44, intensity: 2.35, direction: [0.82, 0.24, -0.48] },
      ambient: { sky: 0xc2a8e8, ground: mixHex(base.ambient.ground, 0x7c4e40, 0.48), intensity: 1.38 },
      stars: 0.28,
      headlights: true,
    };
  }

  // Malam berbintang dengan sinar bulan perak-kebiruan dan lampu kendaraan penuh.
  return {
    ...base,
    sky: mixHex(0x0d182e, base.ground, 0.08),
    zenith: 0x040814,
    clouds: Math.min(base.clouds, 0.22),
    cloudColor: 0x18253e,
    fog: [Math.min(base.fog[0], 95), Math.max(420, Math.min(base.fog[1], 720))],
    sun: { color: 0x9ec4ff, intensity: 0.82, direction: [0.52, 0.64, -0.56] },
    ambient: { sky: 0x273e68, ground: scaleHex(base.ground, 0.34), intensity: 0.78 },
    stars: 1,
    headlights: true,
  };
}
