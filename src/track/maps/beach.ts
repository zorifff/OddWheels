import { roundedPath } from '../roundedPath';
import type { TrackDefinition } from '../Track';

/** Menyusuri laut, lalu masuk ke belakang bukit pasir. Pasir basah menutup sebagian jalan. */
export const beachTrack: TrackDefinition = {
  id: 'pantai',
  theme: 'beach',
  roadHalfWidth: 7,
  shoulderWidth: 5.5,
  laps: 1,
  road: 'asphalt',
  offRoad: 'sand',
  // Jembatan papan pantai sempit memotong lekukan bukit pasir di daratan.
  shortcuts: [{ from: 835, to: 1095, via: [[316, 195], [314, 130]], halfWidth: 3.5, surface: 'wood' }],
  patches: [
    { surface: 'wetSand', at: 130, length: 44, lateral: -4, width: 7 },
    { surface: 'wetSand', at: 250, length: 50, lateral: 4, width: 7 },
    { surface: 'wetSand', at: 600, length: 40, lateral: -3.5, width: 8 },
    { surface: 'wetSand', at: 765, length: 36, lateral: 4, width: 7 },
    { surface: 'wetSand', at: 1045, length: 50, lateral: -4, width: 7 },
    { surface: 'wetSand', at: 1200, length: 40, lateral: 3.5, width: 8 },
    { surface: 'wetSand', at: 1375, length: 44, lateral: -4, width: 7 },
    { surface: 'wetSand', at: 1500, length: 36, lateral: 3.5, width: 8 },
    { surface: 'wetSand', at: 1800, length: 60, lateral: -3.5, width: 8 },
    { surface: 'wetSand', at: 1910, length: 46, lateral: 4, width: 7 },
  ],
  points: roundedPath(
    [
      [0, 0, 0],
      [0, 330, 34],
      [110, 420, 24],
      [260, 380, 21],
      [300, 250, 22],
      [215, 160, 18],
      [290, 30, 19],
      [270, -130, 19],
      [150, -180, 18],
      [120, -300, 18],
      [0, -330, 20],
    ],
    1.1,
  ),
};
