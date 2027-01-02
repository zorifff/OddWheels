import type { Race } from '../race/Race';
import type { Racer } from '../race/Racer';
import type { Track } from '../track/Track';
import { findSkin } from '../vehicle/skins';
import { fitRoute, routePath, type RouteFit } from './routeShape';

const WIDTH = 260;
const HEIGHT = 190;
/** Cukup untuk penanda pemain yang keluar dari garis tengah jalan. */
const MARGIN = 17;
/** Lebih rapat daripada gambar di menu, supaya penanda selalu tepat di atas jalannya. */
const POINTS = 300;

function shape(tag: string, attributes: Record<string, string>): SVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

/**
 * Peta kecil di kanan layar: bentuk lintasan dilihat dari atas dan letak semua pembalap.
 * Petanya diam, penandanya yang bergerak, jadi seluruh rute selalu terlihat.
 */
export class MiniMap {
  private svg = document.getElementById('minimap')!;
  private track: Track | null = null;
  private race: Race | null = null;
  private fit!: RouteFit;
  private markers: { element: SVGElement; shown: string }[] = [];
  private road = shape('g', {});
  private pins = shape('g', {});

  constructor() {
    this.svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
    this.svg.append(this.road, this.pins);
  }

  update(race: Race): void {
    if (race.track !== this.track) this.drawRoad(race.track);
    if (race !== this.race) this.createMarkers(race);
    race.racers.forEach((racer, i) => this.move(this.markers[i], racer));
  }

  private drawRoad(track: Track): void {
    this.track = track;
    const line = track.samples.map(({ position }) => position);
    this.fit = fitRoute(line, WIDTH, HEIGHT, MARGIN);
    const d = routePath(line, this.fit, POINTS);

    const shortcutPaths = track.shortcuts.flatMap((sc) => {
      const pts = sc.samples.map(({ position }) => this.fit.place(position));
      const scD = `M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`;
      return [shape('path', { d: scD, class: 'shortcut-edge' }), shape('path', { d: scD, class: 'shortcut' })];
    });
    // Garis start melintang di jalan.
    const [x, y] = this.fit.place(line[0]);
    const [acrossX, acrossY] = this.fit.turn(track.samples[0].right);
    const ends = { x1: x - acrossX * 8, y1: y - acrossY * 8, x2: x + acrossX * 8, y2: y + acrossY * 8 };
    const start = Object.fromEntries(Object.entries(ends).map(([name, value]) => [name, value.toFixed(1)]));
    this.road.replaceChildren(
      ...shortcutPaths,
      shape('path', { d, class: 'edge' }),
      shape('path', { d, class: 'road' }),
      shape('line', { ...start, class: 'start-edge' }),
      shape('line', { ...start, class: 'start' }),
    );
  }

  private createMarkers(race: Race): void {
    this.race = race;
    this.markers = race.racers.map(({ id, isPlayer }) => {
      const element = isPlayer
        ? shape('path', { d: 'M0 -9.5L6.8 6.8L0 3.4L-6.8 6.8Z', class: 'me' })
        : shape('circle', { r: '5', fill: findSkin(id).color });
      return { element, shown: '' };
    });
    // Pemain digambar paling akhir, supaya tidak pernah tertutup saat berdesakan.
    const order = race.racers.map((_, i) => i).sort((a, b) => Number(race.racers[a].isPlayer) - Number(race.racers[b].isPlayer));
    this.pins.replaceChildren(...order.map((i) => this.markers[i].element));
  }

  private move(marker: { element: SVGElement; shown: string }, { state, isPlayer }: Racer): void {
    const [x, y] = this.fit.place(state);
    let transform = `translate(${x.toFixed(1)} ${y.toFixed(1)})`;
    if (isPlayer) {
      const [dx, dy] = this.fit.turn({ x: Math.sin(state.heading), z: Math.cos(state.heading) });
      // Gambar panahnya menghadap ke atas, yaitu -y di layar.
      transform += ` rotate(${((Math.atan2(dx, -dy) * 180) / Math.PI).toFixed(0)})`;
    }
    if (transform === marker.shown) return;
    marker.shown = transform;
    marker.element.setAttribute('transform', transform);
  }
}
