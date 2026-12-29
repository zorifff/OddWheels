import { en } from './en';
import { id } from './id';

export type Text = typeof id;
export type SkinId = keyof Text['skins'];
export type MapId = keyof Text['maps'];

/** Menambah bahasa: tulis kamusnya seperti en.ts, daftarkan di sini, lalu tambah tombolnya di index.html. */
export const LANGUAGES = { id, en };
export type Language = keyof typeof LANGUAGES;
export const DEFAULT_LANGUAGE: Language = 'id';

export function isLanguage(value: string | null): value is Language {
  return value !== null && Object.hasOwn(LANGUAGES, value);
}

/** Kamus bahasa yang sedang dipakai. Selalu dibaca saat menulis ke layar, jangan disalin ke variabel. */
export let text: Text = LANGUAGES[DEFAULT_LANGUAGE];

export function setLanguage(language: Language): void {
  text = LANGUAGES[language];
}
