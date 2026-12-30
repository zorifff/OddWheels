import { Track, type TrackDefinition } from './Track';

const tracks = new Map<TrackDefinition, Track>();

/** Lintasan sebuah map. Dihitung sekali saja, karena bentuknya tidak pernah berubah. */
export function trackOf(definition: TrackDefinition): Track {
  let track = tracks.get(definition);
  if (!track) tracks.set(definition, (track = new Track(definition)));
  return track;
}
