import { Group } from 'three';
import { breathe } from '../core/breathe';
import { buildRacingLine, type RacingLine } from '../race/racingLine';
import { createSway, type BridgeSway } from './BridgeSway';
import { buildScenery } from './buildScenery';
import { buildTrackMesh } from './buildTrackMesh';
import type { Track, TrackDefinition } from './Track';
import { trackOf } from './trackOf';

/** Semua yang dibutuhkan untuk balapan di sebuah map. */
export interface BuiltMap {
  track: Track;
  line: RacingLine;
  /** Jalan dan pemandangannya. */
  scenery: Group;
  /** Hanya ada di map dengan jembatan gantung. */
  sway?: BridgeSway;
}

const built = new Map<TrackDefinition, BuiltMap>();

/**
 * Membangun map sedikit demi sedikit, dengan jeda supaya layar memuat tetap bergerak.
 * Hasilnya disimpan, jadi map yang pernah dibuka tidak dibangun dua kali.
 */
export async function buildMap(definition: TrackDefinition): Promise<BuiltMap> {
  const ready = built.get(definition);
  if (ready) return ready;
  const track = trackOf(definition);
  const line = buildRacingLine(track);
  await breathe();
  const sway = createSway(track);
  const road = buildTrackMesh(track, sway);
  await breathe();
  const map = { track, line, sway, scenery: new Group().add(road, buildScenery(track)) };
  built.set(definition, map);
  await breathe();
  return map;
}

/** Map yang sudah pernah dibangun, termasuk yang sedang tidak tampil. */
export const builtMaps = (): Iterable<BuiltMap> => built.values();
