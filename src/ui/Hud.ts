import type { GameMode } from '../core/Game';
import { text } from '../i18n';
import type { SplitUpdate } from '../race/ghost';
import type { Race } from '../race/Race';
import type { Racer } from '../race/Racer';
import { surfaceName } from '../vehicle/config';
import { findSkin } from '../vehicle/skins';
import { forwardSpeed } from '../vehicle/VehiclePhysics';
import { formatDistance, formatTime } from './format';
import { MiniMap } from './MiniMap';
import { racerName } from './racerName';

const $ = (id: string) => document.getElementById(id)!;

/** Menulis ke halaman hanya bila isinya berubah, karena menyentuh DOM setiap frame itu mahal. */
function setText(element: HTMLElement, content: string): void {
  if (element.textContent !== content) element.textContent = content;
}

/** Informasi di layar saat balapan. */
export class Hud {
  private speed = $('speed');
  private surface = $('surface');
  private slipstream = $('slipstream');
  private slipstreamBar = this.slipstream.querySelector<HTMLElement>('i')!;
  private placeBox = $('place-box');
  private modeBadge = $('mode-badge');
  private position = $('position');
  private total = $('total');
  private map = $('map');
  private lap = $('lap');
  private left = $('left');
  private time = $('time');
  private splitInfo = $('split-info');
  private splitToast = $('split-toast');
  private standings = $('standings');
  private message = $('message');
  private title = $('title');
  private warning = $('warning');
  private miniMap = new MiniMap();
  private shownOrder = '';
  private mode: GameMode = 'race';
  private cupRound = 1;
  private cupTotal = 6;
  private splitTimer = 0;

  setContext(mode: GameMode, cupRound = 1, cupTotal = 6): void {
    this.mode = mode;
    this.cupRound = cupRound;
    this.cupTotal = cupTotal;
  }

  /** Menampilkan selisih waktu sektor terhadap bayangan rekor (hijau bila unggul, merah bila tertinggal). */
  showSplit(split: SplitUpdate): void {
    const label = split.sector >= 4 ? text.hud.finish : text.hud.sector(split.sector);
    let summary: string;
    let state: 'ahead' | 'behind' | 'neutral' = 'neutral';
    if (split.delta === null) {
      summary = `${label} • ${formatTime(split.time)}`;
    } else {
      const sign = split.delta <= 0 ? '-' : '+';
      const seconds = Math.abs(split.delta).toFixed(2);
      summary = `${label} • ${text.hud.splitDiff(sign, seconds)}`;
      state = split.delta <= 0 ? 'ahead' : 'behind';
    }
    for (const el of [this.splitInfo, this.splitToast]) {
      el.textContent = summary;
      el.classList.toggle('ahead', state === 'ahead');
      el.classList.toggle('behind', state === 'behind');
      el.hidden = false;
    }
    window.clearTimeout(this.splitTimer);
    this.splitTimer = window.setTimeout(() => {
      this.splitToast.hidden = true;
    }, 4000);
  }

  clearSplit(): void {
    window.clearTimeout(this.splitTimer);
    this.splitInfo.hidden = true;
    this.splitToast.hidden = true;
  }

  update(race: Race, player: Racer): void {
    this.miniMap.update(race);
    setText(this.speed, String(Math.round(Math.abs(forwardSpeed(player.state)) * 3.6)));
    setText(this.surface, text.surfaces[surfaceName(player.surface)]);
    this.surface.classList.toggle('slow', player.surface.speed < 1 || player.surface.grip < 0.85);

    const pull = player.finishTime === null ? player.slipstream : 0;
    this.slipstream.classList.toggle('on', pull > 0.08);
    this.slipstreamBar.style.transform = `scaleX(${pull.toFixed(2)})`;

    const solo = this.mode === 'timeTrial';
    this.placeBox.hidden = solo;
    this.standings.hidden = solo;
    if (solo) {
      this.modeBadge.hidden = false;
      setText(this.modeBadge, text.hud.timeTrial);
    } else if (this.mode === 'cup') {
      this.modeBadge.hidden = false;
      setText(this.modeBadge, text.hud.cupRound(this.cupRound, this.cupTotal));
    } else {
      this.modeBadge.hidden = true;
    }

    const order = race.standings();
    if (!solo) {
      setText(this.position, String(order.indexOf(player) + 1));
      setText(this.total, `/${order.length}`);
    }

    const { id, laps } = race.track.definition;
    const mapName = text.maps[id];
    setText(this.map, mapName);
    setText(this.lap, text.hud.lap(race.lapOf(player), laps));
    this.lap.hidden = laps === 1;
    const left = Math.max(0, Math.min(race.distance, race.distance - player.progress));
    setText(this.left, text.hud.left(formatDistance(left)));
    setText(this.time, formatTime(player.finishTime ?? race.time));

    if (!solo) {
      const names = order.map(racerName).join('|');
      if (names !== this.shownOrder) {
        this.shownOrder = names;
        this.standings.replaceChildren(
          ...order.map((racer) => {
            const item = document.createElement('li');
            const dot = document.createElement('i');
            if (racer !== player) dot.style.background = findSkin(racer.id).color;
            item.append(dot, racerName(racer));
            item.classList.toggle('me', racer === player);
            return item;
          }),
        );
      }
    }

    setText(this.message, this.messageFor(race, player));
    setText(this.title, race.countdown > 0 ? `${mapName}, ${formatDistance(race.distance)}` : '');
    this.warning.hidden = player.finishTime !== null || !race.isWrongWay(player);
  }

  private messageFor(race: Race, player: Racer): string {
    if (race.countdown > 0) return String(Math.ceil(race.countdown));
    if (race.time < 1) return text.hud.go;
    return player.finishTime !== null ? text.hud.finish : '';
  }
}
