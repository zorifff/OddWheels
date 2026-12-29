import { text, type Language } from '../i18n';

/** Mencari teks lewat alamatnya, misalnya "settings.volume". */
export function lookUp(path: string): string {
  const found = path.split('.').reduce<unknown>((part, key) => (part as Record<string, unknown> | undefined)?.[key], text);
  if (typeof found !== 'string') throw new Error(`Teks "${path}" tidak ada di kamus`);
  return found;
}

/** Mengisi semua teks tetap di index.html: isi elemen lewat `data-text`, namanya untuk pembaca layar lewat `data-label`. */
export function translatePage(language: Language): void {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll<HTMLElement>('[data-text]')) element.textContent = lookUp(element.dataset.text!);
  for (const element of document.querySelectorAll<HTMLElement>('[data-label]')) element.ariaLabel = lookUp(element.dataset.label!);
}
