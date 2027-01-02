import { withHeights } from '../elevation';
import { roundedPath } from '../roundedPath';
import type { TrackDefinition } from '../Track';

/**
 * Sirkuit pasir penuh sepanjang ~6,85 km dengan banyak lintasan lurus dan kerikil besar yang menggoyang mobil.
 * Tepat di pertengahan map (meter 1.940 sampai 4.940) membentang satu lurusan tunggal 3 km yang mulus bebas kerikil.
 */
export const desertTrack: TrackDefinition = {
  id: 'gurun',
  theme: 'desert',
  roadHalfWidth: 7.2,
  shoulderWidth: 4.8,
  laps: 1,
  road: 'sandRoad',
  offRoad: 'sand',
  // Celah ngarai berkerikil sempit yang memotong tikungan siku selatan selepas lurusan 3 km.
  shortcuts: [{ from: 5035, to: 5265, via: [[-296, -1498], [-258, -1458]], halfWidth: 3.6, surface: 'gravel' }],
  patches: [
    // Sektor awal sebelum lurusan 3 km: hamparan kerikil besar di antara jalur lurus.
    { surface: 'pebbles', at: 185, length: 42, lateral: -3.4, width: 6.8 },
    { surface: 'pebbles', at: 370, length: 46, lateral: 3.4, width: 6.8 },
    { surface: 'pebbles', at: 615, length: 36, lateral: -3.2, width: 6.5 },
    { surface: 'pebbles', at: 860, length: 50, lateral: 3.5, width: 7.2 },
    { surface: 'pebbles', at: 1120, length: 48, lateral: -3.5, width: 7.2 },
    { surface: 'pebbles', at: 1360, length: 52, lateral: 0, width: 7.4 },
    { surface: 'pebbles', at: 1580, length: 44, lateral: 3.4, width: 6.8 },
    { surface: 'pebbles', at: 1790, length: 38, lateral: -3.4, width: 6.6 },
    // Meter 1.940 .. 4.940 adalah lurusan tengah 3 km: sengaja mulus tanpa satu pun kerikil.
    // Sektor akhir sesudah lurusan 3 km menuju garis finis.
    { surface: 'pebbles', at: 5065, length: 38, lateral: 3.3, width: 6.6 },
    { surface: 'pebbles', at: 5320, length: 48, lateral: -3.4, width: 7 },
    { surface: 'pebbles', at: 5580, length: 46, lateral: 3.5, width: 7 },
    { surface: 'pebbles', at: 5820, length: 36, lateral: -3.2, width: 6.4 },
    { surface: 'pebbles', at: 6060, length: 50, lateral: 0, width: 7.2 },
    { surface: 'pebbles', at: 6290, length: 44, lateral: -3.4, width: 6.8 },
    { surface: 'pebbles', at: 6630, length: 42, lateral: 3.3, width: 6.8 },
  ],
  points: withHeights(
    roundedPath([
      [0, 0, 0],
      [0, 540, 24],
      [-170, 540, 22],
      [-170, 1532, 24],
      [-420, 1532, 32],
      // Satu garis lurus utuh sepanjang 3.000 meter (z = +1500 sampai z = -1500 pada x = -420).
      [-420, -1532, 32],
      [-230, -1532, 22],
      [-230, -920, 22],
      [-80, -920, 20],
      [-80, -380, 20],
      [0, -380, 22],
    ]),
    [
      [0, 0],
      [220, 0],
      // Mendaki punggungan bukit pasir menuju dataran tinggi batu pasir di utara.
      [820, 24],
      [1560, 42],
      // Meluncur masuk ke kepala lurusan wadi 3 km, turun melintasi tepi oasis, lalu naik lagi di selatan.
      [1940, 22],
      [3050, -2],
      [3850, -2],
      [4940, 18],
      // Punggungan selatan, lalu turun kembali ke lembah garis start.
      [5450, 28],
      [6620, 0],
    ],
  ),
};
