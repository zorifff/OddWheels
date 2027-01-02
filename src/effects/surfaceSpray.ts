import { Color } from 'three';
import type { Theme } from '../track/themes';
import type { SurfaceName } from '../vehicle/config';
import type { Grain } from './Particles';

export interface Spray {
  /** Warna kepulan debu, dan banyaknya per detik saat kencang. */
  dust?: { color: number; rate: number; size: number };
  /** Butiran yang terlempar. Boleh lebih dari satu jenis. */
  bits: { grain: Grain; color: number; rate: number; size: number; lift: number }[];
}

const NONE: Spray = { bits: [] };

/** Butiran di udara terkena matahari langsung, jadi lebih terang dari tanah di bawahnya. */
function lighter(color: number, amount: number): number {
  return new Color(color).lerp(new Color(0xffffff), amount).getHex();
}

/** Apa yang terlempar dari roda, kaki, atau tapak di setiap permukaan. */
export function sprayFor(surface: SurfaceName, theme: Theme): Spray {
  switch (surface) {
    case 'asphalt':
      return NONE;
    case 'wood':
      return { dust: { color: 0xa98a63, rate: 8, size: 0.5 }, bits: [] };
    case 'dirt':
      return {
        dust: { color: 0x9c8060, rate: 34, size: 0.75 },
        bits: [{ grain: 'clod', color: 0x5f482f, rate: 24, size: 0.121, lift: 2.5 }],
      };
    // Debu tebal dan batu kecil yang melompat lebih tinggi dari gumpalan tanah.
    case 'gravel':
      return {
        dust: { color: 0xb8ab95, rate: 52, size: 0.95 },
        bits: [
          { grain: 'clod', color: 0x7a7064, rate: 95, size: 0.115, lift: 4.6 },
          { grain: 'clod', color: 0xb1a692, rate: 60, size: 0.085, lift: 5.6 },
        ],
      };
    case 'sidewalk':
      return {
        dust: { color: 0xb5adb0, rate: 27, size: 0.6 },
        bits: [{ grain: 'drop', color: 0x8b868c, rate: 20, size: 0.068, lift: 2.2 }],
      };
    case 'grass':
      return {
        dust: { color: 0x9aa06a, rate: 12, size: 0.6 },
        bits: [
          { grain: 'blade', color: 0x4f8a26, rate: 130, size: 0.351, lift: 4.2 },
          { grain: 'blade', color: 0xc3e07a, rate: 90, size: 0.27, lift: 4.8 },
          { grain: 'clod', color: 0x54402a, rate: 41, size: 0.149, lift: 3.5 },
        ],
      };
    // Pasir mengikuti warna map: krem di pantai, keemasan di gurun.
    case 'sandRoad':
      return {
        dust: { color: lighter(theme.shoulder, 0.1), rate: 58, size: 0.95 },
        bits: [
          { grain: 'drop', color: lighter(theme.ground, 0.18), rate: 95, size: 0.09, lift: 3.8 },
          { grain: 'drop', color: new Color(theme.ground).multiplyScalar(0.6).getHex(), rate: 75, size: 0.085, lift: 3.2 },
        ],
      };
    case 'sand':
      return {
        dust: { color: lighter(theme.shoulder, 0.08), rate: 80, size: 1.1 },
        bits: [
          { grain: 'drop', color: lighter(theme.ground, 0.16), rate: 130, size: 0.1, lift: 4.6 },
          { grain: 'drop', color: new Color(theme.ground).multiplyScalar(0.55).getHex(), rate: 110, size: 0.1, lift: 3.8 },
        ],
      };
    case 'drift':
      return {
        dust: { color: lighter(theme.shoulder, 0.05), rate: 110, size: 1.35 },
        bits: [
          { grain: 'drop', color: lighter(theme.ground, 0.12), rate: 150, size: 0.11, lift: 5.6 },
          { grain: 'clod', color: new Color(theme.ground).multiplyScalar(0.6).getHex(), rate: 90, size: 0.12, lift: 4.6 },
        ],
      };
    case 'pebbles':
      return {
        dust: { color: lighter(theme.shoulder, 0.06), rate: 74, size: 1.05 },
        bits: [
          { grain: 'clod', color: 0x7d654d, rate: 125, size: 0.16, lift: 5.5 },
          { grain: 'clod', color: 0xb59b7c, rate: 85, size: 0.12, lift: 6.4 },
        ],
      };
    case 'wetSand':
      return {
        bits: [
          { grain: 'clod', color: 0x8a683c, rate: 119, size: 0.162, lift: 4.0 },
          { grain: 'drop', color: 0xc9dbe0, rate: 58, size: 0.081, lift: 5.0 },
        ],
      };
    case 'mud':
      return {
        bits: [
          { grain: 'clod', color: 0x3b2a1b, rate: 170, size: 0.216, lift: 5.8 },
          { grain: 'drop', color: 0x4e3824, rate: 136, size: 0.108, lift: 7.0 },
        ],
      };
    case 'bog':
      return {
        bits: [
          { grain: 'clod', color: 0x41341f, rate: 102, size: 0.176, lift: 4.2 },
          { grain: 'blade', color: 0x76883c, rate: 51, size: 0.324, lift: 4.0 },
          { grain: 'drop', color: 0x6a6b4c, rate: 58, size: 0.095, lift: 5.2 },
        ],
      };
    case 'snow':
      return {
        dust: { color: 0xffffff, rate: 95, size: 1.15 },
        bits: [{ grain: 'clod', color: 0xc4d6e6, rate: 120, size: 0.162, lift: 4.2 }],
      };
    case 'ice':
      return { bits: [{ grain: 'drop', color: 0xe4f6ff, rate: 68, size: 0.074, lift: 3.0 }] };
  }
}
