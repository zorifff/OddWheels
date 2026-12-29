import { text } from '../i18n';
import type { Race } from '../race/Race';
import type { Racer } from '../race/Racer';
import type { Skin } from '../vehicle/skins';
import { formatDistance, formatTime } from './format';
import { racerName } from './racerName';
import { thumbnail } from './thumbnails';

const $ = (id: string) => document.getElementById(id)!;

export interface RaceResult {
  race: Race;
  player: Racer;
  /** Kendaraan setiap peserta, sejajar dengan race.racers. */
  skins: Skin[];
  /** Rekor pemain di map ini sebelum balapan barusan. */
  previousRecord: number | null;
}

/** Layar hasil. Diperbarui terus karena bot bisa finis setelah pemain. */
export class Results {
  private rows = $('results-rows');
  private timer = 0;

  show(result: RaceResult): void {
    const { race, player, previousRecord } = result;
    // Dibaca dari waktu finis semua peserta; posisi pemain tidak bisa berubah lagi setelah ini.
    const place = race.standings().indexOf(player) + 1;
    const time = player.finishTime!;
    $('results-title').textContent = text.results.place(place);
    $('results-map').textContent = `${text.maps[race.track.definition.id]}, ${formatDistance(race.distance)}`;
    $('results-time').textContent = formatTime(time);

    const isRecord = previousRecord === null || time < previousRecord;
    const record = $('results-record');
    record.classList.toggle('new', isRecord);
    record.textContent = !isRecord
      ? text.results.record(formatTime(previousRecord))
      : previousRecord === null
        ? text.results.firstRecord
        : text.results.newRecord((previousRecord - time).toFixed(3));

    // Gambarnya dibuat sekali lalu dipindah-pindah, supaya tidak berkedip saat tabel diperbarui.
    const pictures = new Map(race.racers.map((racer, i) => [racer, thumbnail(result.skins[i])]));
    window.clearInterval(this.timer);
    this.render(race, player, pictures);
    this.timer = window.setInterval(() => this.render(race, player, pictures), 250);
  }

  hide(): void {
    window.clearInterval(this.timer);
  }

  private render(race: Race, player: Racer, pictures: Map<Racer, HTMLImageElement>): void {
    const order = race.standings();
    const best = order[0].finishTime ?? 0;
    this.rows.replaceChildren(
      ...order.map((racer, i) => {
        const row = document.createElement('tr');
        row.classList.toggle('me', racer === player);
        const time = racer.finishTime;
        const timeText = time === null ? text.results.stillRacing : i === 0 ? formatTime(time) : `+${(time - best).toFixed(3)}`;
        for (const content of [String(i + 1), pictures.get(racer)!, racerName(racer), timeText]) {
          const cell = document.createElement('td');
          cell.append(content);
          row.append(cell);
        }
        return row;
      }),
    );
    if (order.every((racer) => racer.finishTime !== null)) window.clearInterval(this.timer);
  }
}
