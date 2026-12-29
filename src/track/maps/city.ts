import { roundedPath } from '../roundedPath';
import type { TrackDefinition } from '../Track';

/** Rute pendek di antara gedung. Jalan sempit, tikungan siku-siku, hampir tidak ada ruang salah. */
export const cityTrack: TrackDefinition = {
  id: 'kota',
  theme: 'city',
  roadHalfWidth: 6,
  shoulderWidth: 2.5,
  laps: 2,
  road: 'asphalt',
  offRoad: 'sidewalk',
  points: roundedPath([
    [0, 0, 0],
    [0, 165, 18],
    [120, 165, 15],
    [120, 75, 15],
    [215, 75, 18],
    [215, -65, 22],
    [75, -65, 15],
    [75, -150, 15],
    [0, -150, 18],
  ]),
};
