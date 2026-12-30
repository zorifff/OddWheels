import type { Random } from '../../core/random';
import type { TrackDefinition } from '../Track';
import { beachTrack } from './beach';
import { cityTrack } from './city';
import { cliffTrack } from './cliff';
import { desertTrack } from './desert';
import { mountainTrack } from './mountain';
import { practiceTrack } from './practice';
import { swampTrack } from './swamp';

/** Map yang ikut diundi. Bukit Jurang baru ikut setelah semua tahapnya selesai. */
export const RACE_MAPS: TrackDefinition[] = [cityTrack, beachTrack, swampTrack, desertTrack, mountainTrack];

/** Semua map yang bisa dipilih sendiri dari menu. */
export const ALL_MAPS: TrackDefinition[] = [...RACE_MAPS, cliffTrack, practiceTrack];

export const RANDOM_MAP = 'acak';

/** Map untuk balapan berikutnya. Undian tidak pernah memberi map yang sama dua kali berturut-turut. */
export function nextMap(choice: string, previous?: TrackDefinition, random: Random = Math.random): TrackDefinition {
  const chosen = ALL_MAPS.find((map) => map.id === choice);
  if (chosen) return chosen;
  const candidates = RACE_MAPS.filter((map) => map !== previous);
  return candidates[Math.floor(random() * candidates.length)];
}
