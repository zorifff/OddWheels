import type { TrackDefinition } from '../Track';

/** Sirkuit latihan: lurusan panjang, tikungan lebar, chicane, dan satu tikungan tajam. */
export const practiceTrack: TrackDefinition = {
  id: 'latihan',
  theme: 'meadow',
  roadHalfWidth: 7,
  shoulderWidth: 6,
  laps: 2,
  road: 'asphalt',
  offRoad: 'grass',
  points: [
    [0, 0, 0],
    [0, 0, 70],
    [0, 0, 140],
    [-18, 0, 200],
    [-70, 0, 232],
    [-128, 0, 215],
    [-150, 0, 165],
    [-128, 0, 115],
    [-122, 0, 65],
    [-155, 0, 25],
    [-200, 0, -10],
    [-212, 0, -62],
    [-175, 0, -98],
    [-120, 0, -92],
    [-75, 0, -122],
    [-28, 0, -122],
    [-3, 0, -75],
  ],
};
