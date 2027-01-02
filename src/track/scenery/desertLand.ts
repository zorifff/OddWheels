import { MathUtils } from 'three';
import { fbm } from '../../core/noise';
import type { RockStyle } from '../cliffMaterial';

/** Titik sebuah punggungan atau alur lembah di peta: [x, z, tinggi]. */
type Line = [x: number, z: number, height: number][];

/** Permukaan air danau oasis di lembah tengah lurusan 3 km. */
export const OASIS_WATER_LEVEL = -6.8;
const OASIS_BED = -10.4;
const GORGE_FLOOR = -9.5;

/** Warna tebing batu pasir merah-keemasan khas ngarai gurun. */
export const DESERT_ROCK: RockStyle = {
  light: 0xde9155,
  dark: 0x8c3f22,
  moss: 0.16,
  key: 'desert-cliff',
};

/** Oasis memanjang di sisi barat pertengahan lurusan 3 km (aman di luar pagar x = -420). */
export const OASIS = { x: -520, z: 30, width: 58, depth: 215 };

/** Punggung gunung batu pasir di antara jalur tanjakan timur dan lurusan wadi 3 km di barat. */
const CENTRAL_SPINE: Line = [
  [-295, -1380, 48],
  [-305, -820, 74],
  [-290, -240, 88],
  [-300, 340, 92],
  [-288, 920, 84],
  [-298, 1380, 64],
];

/** Dinding tebing barat yang membingkai seberang oasis dan lurusan 3 km. */
const WEST_WALL: Line = [
  [-585, -1420, 62],
  [-615, -760, 78],
  [-655, 40, 70],
  [-610, 820, 84],
  [-575, 1440, 66],
];

/** Tebing batu di sisi timur tanjakan utara. */
const EAST_RIDGE: Line = [
  [125, 380, 36],
  [95, 860, 68],
  [115, 1380, 82],
];

/** Jurang ngarai kering di sebelah luar jalur timur dan selatan. */
const DRY_CANYON: Line = [
  [-65, 650, 0],
  [-55, 1050, 0],
  [-60, 1420, 0],
];

const SOUTH_WADI: Line = [
  [-330, -1680, 0],
  [-150, -1690, 0],
  [40, -1200, 0],
  [75, -650, 0],
];

/** Bayangan warna punggung bukit pasir yang tertiup angin, 0..1. */
export function duneShade(x: number, z: number): number {
  const wind = fbm((x * 0.85 + z * 0.35) / 52 + 40, (z * 0.85 - x * 0.35) / 95 + 40, 3);
  return 1 - MathUtils.smoothstep(wind, 0.38, 0.68);
}

function nearestOn(line: Line, x: number, z: number): { distance: number; height: number } {
  let squared = Infinity;
  let height = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const away = (a[0] + dx * t - x) ** 2 + (a[1] + dz * t - z) ** 2;
    if (away >= squared) continue;
    squared = away;
    height = a[2] + (b[2] - a[2]) * t;
  }
  return { distance: Math.sqrt(squared), height };
}

function ridge(line: Line, width: number, x: number, z: number): number {
  const { distance, height } = nearestOn(line, x, z);
  if (distance >= width) return 0;
  const strata = 0.8 + fbm(x / 36 + 24, z / 36 + 24, 4) * 0.42;
  return height * strata * (1 - MathUtils.smoothstep(distance, width * 0.22, width));
}

/**
 * Bentuk alam Gurun Pasir:
 * lautan bukit pasir tajam yang dibelah ngarai batu pasir tinggi, dengan cekungan oasis di sisi lurusan 3 km.
 */
export function desertLand(x: number, z: number, clearance: number): number {
  // Punggung bukit pasir (barchan dunes) dengan puncak tajam searah hembusan angin gurun.
  const sweep = fbm((x * 0.9 + z * 0.28) / 88 + 75, (z * 0.9 - x * 0.28) / 130 + 35, 4);
  const crest = Math.max(0, 1 - Math.abs(sweep * 2 - 1) * 1.55);
  const swells = (fbm(x / 150 + 15, z / 150 + 15, 3) - 0.36) * 22;
  let height = (crest * 26 + swells) * MathUtils.smoothstep(clearance, 10, 88);

  // Jurang kering di sisi jalan tanjakan supaya tebing dan jurang terasa kontras seperti Bukit Jurang.
  const canyon = Math.min(nearestOn(DRY_CANYON, x, z).distance, nearestOn(SOUTH_WADI, x, z).distance);
  const canyonWall = canyon + (fbm(x / 20 + 50, z / 20 + 50, 2) - 0.5) * 14;
  height = MathUtils.lerp(GORGE_FLOOR, height, MathUtils.smoothstep(canyonWall, 16, 44));

  // Punggungan batu pasir berlapis yang menjulang di antara jalur timur dan lurusan 3 km.
  height += Math.max(
    ridge(CENTRAL_SPINE, 106, x, z),
    ridge(WEST_WALL, 128, x, z),
    ridge(EAST_RIDGE, 104, x, z),
  );

  // Cekungan danau oasis di sisi barat pertengahan lurusan 3 km.
  const shore =
    Math.hypot((x - OASIS.x) / OASIS.width, (z - OASIS.z) / OASIS.depth) +
    (fbm(x / 32 + 12, z / 48 + 12, 3) - 0.5) * 0.32;
  height = MathUtils.lerp(OASIS_BED, height, MathUtils.smoothstep(shore, 0.76, 1.18));

  // Pegunungan batu pasir di kaki langit.
  if (clearance <= 155) return height;
  const rim = MathUtils.smoothstep(clearance, 155, 320);
  return height + rim * (20 + fbm(x / 115 + 18, z / 115 + 18, 4) * 88);
}
