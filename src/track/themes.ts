import type { GroundKind } from '../core/textures';

/** Warna, cahaya, dan bahan setiap suasana. Bentuk pemandangannya ada di folder scenery. */
export interface Theme {
  /** Warna langit di kaki langit. Kabut memakai warna yang sama supaya keduanya menyatu. */
  sky: number;
  zenith: number;
  /** Banyaknya awan, 0 = cerah, 1 = mendung penuh. */
  clouds: number;
  cloudColor: number;
  fog: [near: number, far: number];
  sun: { color: number; intensity: number; direction: [x: number, y: number, z: number] };
  ambient: { sky: number; ground: number; intensity: number };
  /** Dua warna tanah yang berbaur tidak beraturan. */
  ground: number;
  groundAlt: number;
  groundKind: GroundKind;
  shoulder: number;
  /** Bukit di luar lintasan: mulai naik sekian meter dari pagar, sampai setinggi `height`. */
  hills: { start: number; end: number; height: number; scale: number; dunes?: boolean };
  road: number;
  roadKind: GroundKind;
  line: number;
  curb: [number, number];
  rail: [number, number];
  railKind: 'metal' | 'wood';
  /** Terangnya bintang di langit malam (0..1). */
  stars?: number;
  /** Apakah lampu depan kendaraan menyala pada suasana ini. */
  headlights?: boolean;
}

export const THEMES = {
  meadow: {
    sky: 0xc4e2f2,
    zenith: 0x3f86cf,
    clouds: 0.45,
    cloudColor: 0xffffff,
    fog: [160, 720],
    sun: { color: 0xfff0d2, intensity: 3, direction: [0.55, 0.8, -0.4] },
    ambient: { sky: 0xd4ebff, ground: 0x6f8a4a, intensity: 1.5 },
    ground: 0x6d9a3c,
    groundAlt: 0x8aa64a,
    groundKind: 'grass',
    shoulder: 0x7aa345,
    hills: { start: 14, end: 130, height: 16, scale: 90 },
    road: 0x555860,
    roadKind: 'asphalt',
    line: 0xf4f1e6,
    curb: [0xd8423a, 0xf6f2ea],
    rail: [0xe9ecef, 0xd8423a],
    railKind: 'metal',
  },
  city: {
    sky: 0xd99a86,
    zenith: 0x3d3f7d,
    clouds: 0.5,
    cloudColor: 0xf0a08c,
    fog: [90, 560],
    sun: { color: 0xffa866, intensity: 2.7, direction: [0.75, 0.62, -0.45] },
    ambient: { sky: 0xc3b8ee, ground: 0x7d6f8c, intensity: 1.9 },
    ground: 0x6d6a78,
    groundAlt: 0x625f70,
    groundKind: 'pavement',
    shoulder: 0x8c8896,
    hills: { start: 0, end: 1, height: 0, scale: 100 },
    road: 0x50515c,
    roadKind: 'asphalt',
    line: 0xf7e6b0,
    curb: [0xf2c230, 0x2c2e38],
    rail: [0xc9ccd6, 0x4e7bd9],
    railKind: 'metal',
  },
  beach: {
    sky: 0xbfe6f4,
    zenith: 0x2a7fcb,
    clouds: 0.36,
    cloudColor: 0xffffff,
    fog: [220, 950],
    sun: { color: 0xfff1d0, intensity: 3.1, direction: [-0.5, 0.8, -0.42] },
    ambient: { sky: 0xd3efff, ground: 0xcbb07a, intensity: 1.45 },
    ground: 0xe3c88c,
    groundAlt: 0xc9b777,
    groundKind: 'sand',
    shoulder: 0xe8cf97,
    hills: { start: 16, end: 150, height: 13, scale: 70 },
    road: 0x64666e,
    roadKind: 'asphalt',
    line: 0xffffff,
    curb: [0x2bb3c0, 0xffffff],
    rail: [0xffffff, 0x2bb3c0],
    railKind: 'metal',
  },
  swamp: {
    sky: 0xaab79c,
    zenith: 0x74877a,
    clouds: 0.85,
    cloudColor: 0xb6c1ab,
    fog: [16, 215],
    sun: { color: 0xf3eebc, intensity: 1.7, direction: [0.5, 0.75, -0.45] },
    ambient: { sky: 0xd0dfc0, ground: 0x5f6a42, intensity: 1.9 },
    ground: 0x4e5b33,
    groundAlt: 0x5f5a38,
    groundKind: 'soil',
    shoulder: 0x5c6238,
    hills: { start: 70, end: 180, height: 14, scale: 60 },
    road: 0x7d6549,
    roadKind: 'soil',
    line: 0x9c8661,
    curb: [0x94683d, 0xb9a478],
    rail: [0x7c6040, 0x6b5238],
    railKind: 'wood',
  },
  desert: {
    sky: 0xf2cfa0,
    zenith: 0x3b80c4,
    clouds: 0.16,
    cloudColor: 0xfff2de,
    fog: [220, 1180],
    sun: { color: 0xffe0b0, intensity: 3.25, direction: [0.62, 0.66, -0.48] },
    ambient: { sky: 0xf6e4d0, ground: 0xc48244, intensity: 1.38 },
    ground: 0xd99e59,
    groundAlt: 0xc2783c,
    groundKind: 'sand',
    shoulder: 0xdfb06e,
    hills: { start: 16, end: 160, height: 22, scale: 85, dunes: true },
    road: 0xd49a56,
    roadKind: 'sand',
    line: 0xffe7a8,
    curb: [0xb8582e, 0xf6dfb8],
    rail: [0x8c6743, 0x775637],
    railKind: 'wood',
  },
  mountain: {
    sky: 0xd3e5f0,
    zenith: 0x3b78b8,
    clouds: 0.5,
    cloudColor: 0xffffff,
    fog: [150, 950],
    sun: { color: 0xfff2dc, intensity: 2.6, direction: [0.6, 0.62, -0.5] },
    ambient: { sky: 0xcfe4fb, ground: 0x93a8bd, intensity: 1.35 },
    ground: 0xe6edf3,
    groundAlt: 0xd2deea,
    groundKind: 'snow',
    shoulder: 0xdbe5ed,
    hills: { start: 14, end: 150, height: 34, scale: 80 },
    road: 0x50555d,
    roadKind: 'asphalt',
    line: 0xffd84d,
    curb: [0xd8423a, 0xffffff],
    rail: [0xc8382f, 0x4a5461],
    railKind: 'metal',
  },
  cliff: {
    sky: 0xd9e2e2,
    zenith: 0x4a83b5,
    clouds: 0.5,
    cloudColor: 0xfffaf0,
    fog: [170, 950],
    sun: { color: 0xffe6bd, intensity: 3, direction: [0.6, 0.66, -0.45] },
    ambient: { sky: 0xd8e6f2, ground: 0x6f7a4e, intensity: 1.45 },
    ground: 0x4f6d2e,
    groundAlt: 0x7f9646,
    groundKind: 'grass',
    shoulder: 0x8d8c58,
    hills: { start: 22, end: 150, height: 16, scale: 80 },
    road: 0x585a5f,
    roadKind: 'asphalt',
    line: 0xf6efdc,
    curb: [0xdd7a2a, 0xf6f2ea],
    rail: [0xf0ede4, 0xdd7a2a],
    railKind: 'metal',
  },
} as const satisfies Record<string, Theme>;

export type ThemeName = keyof typeof THEMES;
