import { afterEach, describe, expect, it } from 'vitest';
import page from '../index.html?raw';
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGES, setLanguage, text, type Language } from '../src/i18n';
import { Racer } from '../src/race/Racer';
import { ALL_MAPS } from '../src/track/maps';
import { formatDistance } from '../src/ui/format';
import { racerName } from '../src/ui/racerName';
import { lookUp } from '../src/ui/translatePage';
import { SURFACES } from '../src/vehicle/config';
import { SKINS } from '../src/vehicle/skins';

const languages = Object.keys(LANGUAGES) as Language[];
const driver = { drive: () => ({ throttle: 0, brake: 0, steer: 0 }) };

/** Alamat semua teks di sebuah kamus, misalnya "hud.go". */
function paths(part: unknown, prefix = ''): string[] {
  if (part === null || typeof part !== 'object' || part instanceof Intl.NumberFormat) return [prefix];
  return Object.entries(part).flatMap(([key, value]) => paths(value, prefix ? `${prefix}.${key}` : key));
}

afterEach(() => setLanguage(DEFAULT_LANGUAGE));

describe.each(languages)('bahasa %s', (language) => {
  it('lengkap dan tidak ada yang kosong', () => {
    setLanguage(language);
    expect(paths(text).sort()).toEqual(paths(LANGUAGES[DEFAULT_LANGUAGE]).sort());
    for (const path of paths(text)) {
      const value = path.split('.').reduce<any>((part, key) => part[key], text);
      if (typeof value === 'string') expect(value.trim(), path).not.toBe('');
    }
  });

  it('punya semua teks yang diminta index.html, dan tombolnya ada', () => {
    setLanguage(language);
    const wanted = [...page.matchAll(/data-(?:text|label)="([^"]+)"/g)].map((match) => match[1]);
    expect(wanted.length).toBeGreaterThan(30);
    for (const path of wanted) expect(lookUp(path)).toBeTruthy();
    expect(page).toContain(`name="language" value="${language}"`);
  });

  it('punya nama untuk setiap map, permukaan, kendaraan, dan lawan yang semuanya berbeda', () => {
    setLanguage(language);
    for (const { id } of ALL_MAPS) expect(text.maps[id]).toBeTruthy();
    expect(Object.keys(text.surfaces).sort()).toEqual(Object.keys(SURFACES).sort());
    const bots = SKINS.map(({ id }) => racerName(new Racer(id, driver)));
    expect(new Set(bots).size).toBe(SKINS.length);
  });
});

describe('ganti bahasa', () => {
  it('langsung mengubah kalimat, angka, dan nama', () => {
    const player = new Racer('burger', driver, true);
    expect([formatDistance(2468), text.hud.lap(1, 3), racerName(player)]).toEqual(['2,5 km', 'Putaran 1/3', 'Kamu']);
    setLanguage('en');
    expect([formatDistance(2468), text.hud.lap(1, 3), racerName(player)]).toEqual(['2.5 km', 'Lap 1/3', 'You']);
  });

  it('urutan juara dalam bahasa Inggris', () => {
    setLanguage('en');
    const places = [1, 2, 3, 4, 5, 6].map((place) => text.results.place(place));
    expect(places).toEqual(['You won!', 'You finished 2nd', 'You finished 3rd', 'You finished 4th', 'You finished 5th', 'You finished 6th']);
  });

  it('menolak simpanan yang tidak dikenal', () => {
    expect(isLanguage('en')).toBe(true);
    for (const value of [null, '', 'fr', 'toString']) expect(isLanguage(value)).toBe(false);
  });
});
