import { text, type MapId } from '../i18n';
import { ALL_MAPS, RANDOM_MAP } from '../track/maps';
import { THEMES } from '../track/themes';
import { Track } from '../track/Track';
import { formatDistance, formatTime } from './format';
import { recordFor } from './records';
import { routeShape, SHUFFLE_PATH } from './routeShape';

const css = (color: number) => `#${color.toString(16).padStart(6, '0')}`;
const nameOf = (id: string) => (id === RANDOM_MAP ? text.home.random : text.maps[id as MapId]);

interface MapOption {
  id: string;
  element: HTMLElement;
  name: HTMLElement;
  detail: HTMLElement;
  /** Panjang balapannya (meter). Tidak ada untuk pilihan acak. */
  distance?: number;
}

/**
 * Menu pilihan map buatan sendiri, dengan gambar rute asli setiap map.
 * Bisa dipakai dengan keyboard dan pembaca layar seperti <select> biasa: fokusnya tetap di tombol,
 * sedangkan pilihan yang sedang disorot ditunjuk lewat aria-activedescendant.
 */
export class MapPicker {
  /** Id map, atau RANDOM_MAP. Selalu kembali ke acak saat game dibuka, sesuai konsepnya. */
  value: string = RANDOM_MAP;
  private button = document.querySelector<HTMLButtonElement>('#map-choice')!;
  private shown = document.querySelector<HTMLElement>('#map-name')!;
  private list = document.querySelector<HTMLElement>('#map-list')!;
  private options: MapOption[] = [];
  private active = 0;
  private typed = '';
  private typedAt = 0;

  constructor(private onChange: () => void) {
    this.button.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    this.button.addEventListener('keydown', (event) => this.onKey(event));
    // Tanpa ini, melepas spasi dihitung sebagai klik lagi.
    this.button.addEventListener('keyup', (event) => event.key === ' ' && event.preventDefault());
    this.button.addEventListener('blur', () => this.close());
    // Menekan daftar tidak boleh mengambil fokus dari tombol, karena itu akan menutupnya.
    this.list.addEventListener('mousedown', (event) => event.preventDefault());
  }

  private get isOpen(): boolean {
    return !this.list.hidden;
  }

  refreshText(): void {
    this.shown.textContent = nameOf(this.value);
    this.describe();
  }

  /** Daftar dibuat saat pertama kali dibuka, karena menggambar rutenya perlu menghitung semua lintasan. */
  private build(): void {
    this.options = [
      this.createOption(RANDOM_MAP, SHUFFLE_PATH, ['#d8423a', '#7d2436']),
      ...ALL_MAPS.map((map) => {
        const track = new Track(map);
        const { zenith, sky, ground } = THEMES[map.theme];
        const option = this.createOption(map.id, routeShape(track.samples.map(({ position }) => position)), [css(zenith), css(sky), css(ground)]);
        option.distance = track.length * map.laps;
        return option;
      }),
    ];
    this.list.replaceChildren(...this.options.map(({ element }) => element));
    this.describe();
  }

  private createOption(id: string, path: string, colors: string[]): MapOption {
    const element = document.createElement('div');
    element.id = `map-option-${id}`;
    element.role = 'option';
    element.innerHTML = `<svg viewBox="0 0 64 44" aria-hidden="true"><path class="edge" d="${path}"/><path d="${path}"/></svg><span><b></b><small></small></span>`;
    element.querySelector('svg')!.style.background = `linear-gradient(${colors.join(', ')})`;
    const option = { id, element, name: element.querySelector('b')!, detail: element.querySelector('small')! };
    element.addEventListener('click', () => this.pick(this.options.indexOf(option)));
    element.addEventListener('mousemove', () => this.highlight(this.options.indexOf(option), false));
    return option;
  }

  private describe(): void {
    for (const { id, name, detail, distance } of this.options) {
      name.textContent = nameOf(id);
      const record = recordFor(id);
      detail.textContent =
        distance === undefined ? text.home.randomInfo : `${formatDistance(distance)}, ${record === null ? text.home.noRecord : text.home.record(formatTime(record))}`;
    }
  }

  private open(): void {
    if (this.options.length === 0) this.build();
    this.describe();
    this.list.hidden = false;
    this.button.ariaExpanded = 'true';
    // Dibuka ke arah yang lebih lapang, dan digulir kalau layarnya pendek.
    const { top, bottom } = this.button.getBoundingClientRect();
    const [above, below] = [top - 16, window.innerHeight - bottom - 16];
    const up = below < this.list.scrollHeight && above > below;
    this.list.classList.toggle('up', up);
    this.list.style.maxHeight = `${Math.max(140, up ? above : below)}px`;
    this.highlight(this.options.findIndex(({ id }) => id === this.value));
  }

  private close(): void {
    if (!this.isOpen) return;
    this.list.hidden = true;
    this.button.ariaExpanded = 'false';
    this.button.removeAttribute('aria-activedescendant');
  }

  private highlight(index: number, scroll = true): void {
    this.active = index;
    this.options.forEach(({ id, element }, i) => {
      element.classList.toggle('active', i === index);
      element.ariaSelected = String(id === this.value);
    });
    const { element } = this.options[index];
    this.button.setAttribute('aria-activedescendant', element.id);
    if (scroll) element.scrollIntoView({ block: 'nearest' });
  }

  private pick(index: number): void {
    const { id } = this.options[index];
    this.close();
    if (id === this.value) return;
    this.value = id;
    this.refreshText();
    this.onChange();
  }

  private onKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { key } = event;
    if (!this.isOpen) {
      if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) return;
      event.preventDefault();
      this.open();
      return;
    }
    const last = this.options.length - 1;
    if (key === 'ArrowDown') this.highlight(Math.min(last, this.active + 1));
    else if (key === 'ArrowUp') this.highlight(Math.max(0, this.active - 1));
    else if (key === 'Home') this.highlight(0);
    else if (key === 'End') this.highlight(last);
    else if (key === 'Enter' || key === ' ') this.pick(this.active);
    else if (key === 'Escape') this.close();
    else if (key.length === 1) this.search(key);
    else return;
    event.preventDefault();
  }

  /** Mengetik huruf awal meloncat ke map yang cocok. */
  private search(letter: string): void {
    const now = performance.now();
    this.typed = now - this.typedAt < 700 ? this.typed + letter : letter;
    this.typedAt = now;
    const found = this.options.findIndex(({ id }) => nameOf(id).toLowerCase().startsWith(this.typed.toLowerCase()));
    if (found >= 0) this.highlight(found);
  }
}
