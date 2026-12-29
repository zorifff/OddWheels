import { roundedPath } from '../roundedPath';
import type { TrackDefinition } from '../Track';

/** Lintasan tercepat: lurusan panjang dan tikungan lebar yang menggoda untuk tidak mengerem. */
export const desertTrack: TrackDefinition = {
  id: 'gurun',
  theme: 'desert',
  roadHalfWidth: 8,
  shoulderWidth: 8,
  laps: 1,
  road: 'asphalt',
  offRoad: 'sand',
  patches: [
    { surface: 'drift', at: 180, length: 60, lateral: -4, width: 8 },
    { surface: 'drift', at: 380, length: 70, lateral: 4, width: 8 },
    { surface: 'drift', at: 760, length: 70, lateral: -4, width: 8 },
    { surface: 'drift', at: 945, length: 50, lateral: 4, width: 8 },
    { surface: 'drift', at: 1150, length: 60, lateral: -4, width: 8 },
    { surface: 'drift', at: 1420, length: 70, lateral: 4, width: 8 },
    { surface: 'drift', at: 1700, length: 60, lateral: -4, width: 8 },
    { surface: 'drift', at: 1950, length: 60, lateral: 4, width: 8 },
    { surface: 'drift', at: 2160, length: 60, lateral: -4, width: 8 },
    { surface: 'drift', at: 2400, length: 50, lateral: 4, width: 8 },
    { surface: 'drift', at: 2800, length: 70, lateral: -4, width: 8 },
  ],
  points: roundedPath(
    [
      [0, 0, 0],
      [0, 430, 90],
      [220, 600, 60],
      [420, 500, 24],
      [430, 300, 22],
      [640, 200, 34],
      [700, -60, 60],
      [520, -200, 24],
      [330, -110, 22],
      [200, -260, 24],
      [0, -300, 34],
    ],
    1.13,
  ),
};
