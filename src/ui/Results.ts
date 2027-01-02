import type { GameMode } from '../core/Game';
import { text } from '../i18n';
import { CUP_POINTS, type CupSession } from '../race/cup';
import type { Race } from '../race/Race';
import type { Racer } from '../race/Racer';
import type { Skin } from '../vehicle/skins';
import { formatDistance, formatTime } from './format';
import { racerName } from './racerName';
import { thumbnail } from './thumbnails';

const $ = (id: string) => document.getElementById(id)!;

export interface RaceResult {
  mode: GameMode;
  race: Race;
  player: Racer;
  /** Kendaraan setiap peserta, sejajar dengan race.racers. */
  skins: Skin[];
  /** Rekor pemain di map ini sebelum balapan barusan. */
  previousRecord: number | null;
  /** Sesi Kejuaraan aktif, bila sedang di mode Piala. */
  cup?: CupSession | null;
}

/** Layar hasil balapan, Uji Waktu, maupun seri Piala Kejuaraan. */
export class Results {
  private table = $('results-table');
  private rows = $('results-rows');
  private cupBox = $('cup-box');
  private cupRows = $('cup-rows');
  private againBtn = $('again');
  private sameMapBtn = $('same-map');
  private timer = 0;

  show(result: RaceResult): void {
    const { mode, race, player, previousRecord, cup } = result;
    const place = race.standings().indexOf(player) + 1;
    const time = player.finishTime!;
    const mapLabel = `${text.maps[race.track.definition.id]}, ${formatDistance(race.distance)}`;

    if (mode === 'timeTrial') {
      $('results-title').textContent = text.results.timeTrialDone;
      $('results-map').textContent = mapLabel;
    } else if (mode === 'cup' && cup) {
      $('results-title').textContent = text.results.place(place);
      $('results-map').textContent = `${text.hud.cupRound(cup.roundNumber, cup.totalRounds)} • ${mapLabel}`;
    } else {
      $('results-title').textContent = text.results.place(place);
      $('results-map').textContent = mapLabel;
    }
    $('results-time').textContent = formatTime(time);

    const isRecord = previousRecord === null || time < previousRecord;
    const record = $('results-record');
    record.classList.toggle('new', isRecord);
    if (mode === 'timeTrial') {
      record.textContent = !isRecord
        ? text.results.record(formatTime(previousRecord))
        : previousRecord === null
          ? text.results.firstGhost
          : text.results.ghostSaved((previousRecord - time).toFixed(3));
    } else {
      record.textContent = !isRecord
        ? text.results.record(formatTime(previousRecord))
        : previousRecord === null
          ? text.results.firstRecord
          : text.results.newRecord((previousRecord - time).toFixed(3));
    }

    this.table.hidden = mode === 'timeTrial';
    this.cupBox.hidden = mode !== 'cup' || !cup;

    if (mode === 'timeTrial') {
      this.againBtn.textContent = text.results.tryAgain;
      this.sameMapBtn.hidden = true;
    } else if (mode === 'cup' && cup) {
      this.againBtn.textContent = cup.isFinalRound
        ? text.results.toPodium
        : text.results.nextRound(cup.roundNumber + 1, cup.totalRounds);
      this.sameMapBtn.textContent = text.results.replayRound;
      this.sameMapBtn.hidden = false;
    } else {
      this.againBtn.textContent = text.results.again;
      this.sameMapBtn.textContent = text.results.sameMap;
    }

    window.clearInterval(this.timer);
    if (mode === 'timeTrial') return;

    const pictures = new Map(race.racers.map((racer, i) => [racer, thumbnail(result.skins[i])]));
    this.render(race, player, pictures, cup ?? null);
    this.timer = window.setInterval(() => this.render(race, player, pictures, cup ?? null), 250);
  }

  hide(): void {
    window.clearInterval(this.timer);
  }

  /** Menampilkan klasemen akhir Piala Kejuaraan di layar Podium 3D. */
  showPodium(cup: CupSession): void {
    const rank = cup.playerRank();
    $('podium-title').textContent = text.results.cupPlace(rank);
    const rows = $('podium-rows');
    rows.replaceChildren(
      ...cup.standings().map((entry, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('me', entry.isPlayer);
        const name = entry.isPlayer ? text.you : text.skins[entry.skin.id].bot;
        for (const content of [String(i + 1), thumbnail(entry.skin), name, text.results.points(entry.points)]) {
          const cell = document.createElement('td');
          cell.append(content);
          row.append(cell);
        }
        return row;
      }),
    );
  }

  private render(race: Race, player: Racer, pictures: Map<Racer, HTMLImageElement>, cup: CupSession | null): void {
    const order = race.standings();
    if (cup) {
      cup.revertRound();
      cup.scoreRound(order);
    }
    const best = order[0].finishTime ?? 0;
    this.rows.replaceChildren(
      ...order.map((racer, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('me', racer === player);
        const time = racer.finishTime;
        const timeText = time === null ? text.results.stillRacing : i === 0 ? formatTime(time) : `+${(time - best).toFixed(3)}`;
        const timeCell = document.createElement('span');
        timeCell.textContent = timeText;
        if (cup) {
          const pts = document.createElement('span');
          pts.className = 'earned';
          pts.textContent = text.results.earnedPoints(CUP_POINTS[i] ?? 0);
          timeCell.append(pts);
        }
        for (const content of [String(i + 1), pictures.get(racer)!, racerName(racer), timeCell]) {
          const cell = document.createElement('td');
          cell.append(content);
          row.append(cell);
        }
        return row;
      }),
    );

    if (cup) {
      this.cupRows.replaceChildren(
        ...cup.standings().map((entry, i) => {
          const row = document.createElement('tr');
          row.classList.toggle('me', entry.isPlayer);
          const name = entry.isPlayer ? text.you : text.skins[entry.skin.id].bot;
          for (const content of [String(i + 1), thumbnail(entry.skin), name, text.results.points(entry.points)]) {
            const cell = document.createElement('td');
            cell.append(content);
            row.append(cell);
          }
          return row;
        }),
      );
    }

    if (order.every((racer) => racer.finishTime !== null)) window.clearInterval(this.timer);
  }
}
