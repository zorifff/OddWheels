import type { Group } from 'three';
import { withDetail } from '../core/smooth';
import { beachScenery } from './scenery/beach';
import { cityScenery } from './scenery/city';
import { cliffScenery } from './scenery/cliff';
import { desertScenery } from './scenery/desert';
import { meadowScenery } from './scenery/meadow';
import { mountainScenery } from './scenery/mountain';
import { SceneryKit } from './scenery/SceneryKit';
import { swampScenery } from './scenery/swamp';
import { THEMES, type ThemeName } from './themes';
import type { Track } from './Track';

const SCENERY: Record<ThemeName, (kit: SceneryKit) => void> = {
  meadow: meadowScenery,
  city: cityScenery,
  beach: beachScenery,
  swamp: swampScenery,
  desert: desertScenery,
  mountain: mountainScenery,
  cliff: cliffScenery,
};

export function buildScenery(track: Track): Group {
  const { theme } = track.definition;
  const kit = new SceneryKit(track, THEMES[theme]);
  withDetail(0.55, () => SCENERY[theme](kit));
  return kit.group;
}
