import { MathUtils } from 'three';
import { fbm } from '../../core/noise';

/** Titik sebuah garis di peta: [x, z, tinggi]. Untuk sungai, tingginya tidak dipakai. */
type Line = [x: number, z: number, height: number][];

/** Permukaan air sungai dan danau. */
export const WATER_LEVEL = -7.2;
const FLOOR = -5.6;
const RIVER_BED = -10.5;

/** Punggung gunung di sebelah kiri tanjakan. Dari sinilah tebing batunya berasal. */
const MOUNTAIN: Line = [[70, 290, 14], [150, 400, 58], [105, 540, 72], [170, 700, 90], [140, 805, 96]];
/** Punggung batu di antara jurang dan turunan. */
const SPINE: Line = [[-400, 845, 66], [-318, 740, 68], [-330, 610, 56], [-440, 495, 50], [-312, 395, 32], [-322, 250, 14]];
/** Sungai di dasar jurang, mengalir di bawah jembatan menuju danau. */
export const RIVER: Line = [[-300, 1500, 0], [-240, 1150, 0], [-250, 930, 0], [-185, 790, 0], [-215, 610, 0], [-140, 450, 0], [-185, 280, 0], [-190, 150, 0]];
/** Anak sungai di lembah sebelah luar turunan. */
const STREAM: Line = [[-800, 1300, 0], [-690, 960, 0], [-640, 780, 0], [-660, 560, 0], [-610, 380, 0]];
const LAKE = { x: -190, z: 110, width: 92, depth: 98 };

/** Lebatnya hutan, 0..1. Tanah di bawahnya ikut lebih gelap, jadi lerengnya tetap terlihat rimbun dari jauh. */
export function forestAt(x: number, z: number): number {
  return 1 - MathUtils.smoothstep(fbm(x / 45 + 60, z / 45 + 60, 3), 0.42, 0.7);
}

/** Titik terdekat pada sebuah garis: jaraknya, dan tinggi garis di sana. */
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
  const rugged = 0.78 + fbm(x / 34 + 20, z / 34 + 20, 4) * 0.44;
  return height * rugged * (1 - MathUtils.smoothstep(distance, width * 0.2, width));
}

/** Bentuk alam Bukit Jurang: lembah datar di selatan, lalu gunung yang dibelah jurang di utara. */
export function cliffLand(x: number, z: number, clearance: number): number {
  const highland = MathUtils.smoothstep(z, 230, 370);
  const river = Math.min(nearestOn(RIVER, x, z).distance, nearestOn(STREAM, x, z).distance);
  const meadow = (fbm(x / 80 + 80, z / 80 + 80, 3) - 0.3) * 16 * MathUtils.smoothstep(clearance, 14, 110);
  let height = MathUtils.lerp(meadow, FLOOR + (fbm(x / 26 + 40, z / 26 + 40, 3) - 0.4) * 7, highland);

  const shore = Math.hypot((x - LAKE.x) / LAKE.width, (z - LAKE.z) / LAKE.depth) + (fbm(x / 40, z / 40, 3) - 0.5) * 0.35;
  height = MathUtils.lerp(RIVER_BED, height, MathUtils.smoothstep(shore, 0.8, 1.12));
  const bank = river + (fbm(x / 18 + 70, z / 18 + 70, 2) - 0.5) * 14;
  height = MathUtils.lerp(RIVER_BED, height, MathUtils.smoothstep(bank, 13, 30));

  height += Math.max(ridge(MOUNTAIN, 128, x, z), ridge(SPINE, 74, x, z));
  // Pegunungan di kejauhan, terbuka di tempat sungainya lewat.
  if (clearance <= 145) return height;
  const rim = MathUtils.smoothstep(clearance, 145, 300) * MathUtils.smoothstep(river, 45, 150);
  return height + rim * (18 + fbm(x / 110 + 10, z / 110 + 10, 4) * 95);
}
