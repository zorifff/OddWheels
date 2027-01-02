import { text } from '../i18n';
import { THEMES } from '../track/themes';
import { adaptTheme, DEFAULT_TIME, type TimeOfDay } from '../track/timeOfDay';
import type { TrackDefinition } from '../track/Track';
import { trackOf } from '../track/trackOf';
import { css, formatDistance } from './format';
import { routeShape } from './routeShape';

const $ = (id: string) => document.getElementById(id)!;

/**
 * Lapisan yang menutupi dunia 3D selama map disiapkan. Letaknya di bawah menu,
 * jadi menu utama tetap bisa dipakai sambil menunggu.
 */
export class LoadingScreen {
  private root = $('loading');

  show(definition: TrackDefinition, time: TimeOfDay = DEFAULT_TIME): void {
    const track = trackOf(definition);
    const { zenith, sky, ground } = adaptTheme(THEMES[definition.theme], time);
    this.root.style.backgroundImage = `linear-gradient(${[zenith, sky, ground].map(css).join(', ')})`;
    const path = routeShape(track.samples.map(({ position }) => position));
    for (const line of this.root.querySelectorAll('path')) line.setAttribute('d', path);
    $('loading-map').textContent = text.maps[definition.id];
    $('loading-distance').textContent = formatDistance(track.length * definition.laps);
    this.root.classList.add('on');
  }

  hide(): void {
    this.root.classList.remove('on');
  }
}
