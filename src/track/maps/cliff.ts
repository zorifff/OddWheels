import { withHeights } from '../elevation';
import { roundedPath } from '../roundedPath';
import type { TrackDefinition } from '../Track';

/** Mendaki bukit setinggi 45 meter, menyusuri punggungnya, lalu turun berkelok kembali ke lembah. */
export const cliffTrack: TrackDefinition = {
  id: 'jurang',
  theme: 'cliff',
  roadHalfWidth: 6.3,
  shoulderWidth: 3,
  laps: 1,
  road: 'asphalt',
  offRoad: 'grass',
  // Aspalnya habis di kaki tanjakan, dan baru kembali setelah jembatan.
  stretches: [{ from: 330, to: 1092, surface: 'gravel' }],
  bridges: [{ from: 1092, to: 1342, halfWidth: 4.8, suspended: true }],
  // Jalan tanah hutan sempit yang memotong kelokan lembah bawah menjelang akhir turunan.
  shortcuts: [{ from: 2680, to: 2885, via: [[-405, -108], [-348, -112]], halfWidth: 3.5, surface: 'dirt' }],
  points: withHeights(
    // Kanan pemain di garis start adalah x negatif, jadi rute ini berputar ke kanan.
    roundedPath([
      [0, 0, 0],
      [0, 250, 80],
      [70, 400, 45],
      [0, 550, 34],
      [80, 710, 34],
      [30, 870, 45],
      [-80, 930, 60],
      [-440, 930, 40],
      [-510, 790, 34],
      [-390, 710, 24],
      [-410, 610, 26],
      [-540, 560, 24],
      [-520, 420, 26],
      [-380, 370, 24],
      [-400, 200, 32],
      [-520, 80, 40],
      [-460, -130, 32],
      [-290, -110, 30],
      [-190, -260, 30],
      [0, -260, 34],
    ]),
    [
      [0, 0],
      [330, 0],
      // Tanjakan, dengan satu bagian yang sedikit lebih landai untuk mengambil napas.
      [640, 21],
      [760, 25],
      [1060, 45],
      // Punggung bukit, lalu jembatan gantung yang melengkung turun di tengahnya.
      [1100, 45],
      [1217, 41],
      [1334, 45],
      [1540, 45],
      // Turunan.
      [1900, 22],
      [2020, 18],
      [2320, 0],
    ],
  ),
};
