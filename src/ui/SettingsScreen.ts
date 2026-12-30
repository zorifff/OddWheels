import { DEFAULT_QUALITY, isQuality, type Quality } from '../core/quality';
import { DEFAULT_LANGUAGE, isLanguage, text, type Language } from '../i18n';
import { DEFAULT_DIFFICULTY, isDifficulty, type Difficulty } from '../race/difficulty';

const LANGUAGE_KEY = 'gameku.language';
const SENSITIVITY_KEY = 'gameku.sensitivity';
const DIFFICULTY_KEY = 'gameku.difficulty';
const QUALITY_KEY = 'gameku.quality';
const SHAKE_KEY = 'gameku.shake';
const VOLUME_KEY = 'gameku.volume';

interface Handlers {
  onLanguage: (value: Language) => void;
  onSensitivity: (value: number) => void;
  onDifficulty: (value: Difficulty) => void;
  onQuality: (value: Quality) => void;
  /** Kamera ikut bergoyang di jembatan gantung dan bergetar di kerikil. */
  onShake: (on: boolean) => void;
  /** 0..1 */
  onVolume: (value: number) => void;
}

const isSwitch = (value: string | null): value is 'hidup' | 'mati' => value === 'hidup' || value === 'mati';

/** Halaman Setting. Nilainya langsung berlaku dan disimpan di browser. */
export class SettingsScreen {
  /** Menulis ulang angka di samping setiap penggeser. */
  private sliderValues: (() => void)[] = [];

  constructor(handlers: Handlers) {
    // Bahasa paling dulu, supaya yang di bawahnya langsung memakai kamus yang benar.
    choice('#language', LANGUAGE_KEY, isLanguage, DEFAULT_LANGUAGE, (value) => {
      handlers.onLanguage(value);
      for (const write of this.sliderValues) write();
    });
    this.sliderValues = [
      slider('#sensitivity', SENSITIVITY_KEY, (value) => `${text.decimal.format(value)}×`, handlers.onSensitivity),
      slider('#volume', VOLUME_KEY, (value) => (value === 0 ? text.settings.muted : `${value}%`), (value) => handlers.onVolume(value / 100)),
    ];
    choice('#difficulty', DIFFICULTY_KEY, isDifficulty, DEFAULT_DIFFICULTY, handlers.onDifficulty);
    choice('#quality', QUALITY_KEY, isQuality, DEFAULT_QUALITY, handlers.onQuality);
    choice('#shake', SHAKE_KEY, isSwitch, 'hidup', (value) => handlers.onShake(value === 'hidup'));
  }
}

/**
 * Penggeser yang nilainya tersimpan di browser. Nilai awalnya ada di index.html.
 * Mengembalikan fungsi untuk menulis ulang angkanya.
 */
function slider(selector: string, key: string, format: (value: number) => string, onChange: (value: number) => void): () => void {
  const input = document.querySelector<HTMLInputElement>(selector)!;
  const output = document.querySelector(`${selector}-value`)!;
  const write = () => {
    output.textContent = format(input.valueAsNumber);
  };
  const apply = () => {
    write();
    onChange(input.valueAsNumber);
  };
  input.value = localStorage.getItem(key) ?? input.value;
  apply();
  input.addEventListener('input', () => {
    apply();
    localStorage.setItem(key, input.value);
  });
  return write;
}

/** Deretan tombol pilihan yang nilainya tersimpan di browser. */
function choice<T extends string>(
  selector: string,
  key: string,
  isValid: (value: string | null) => value is T,
  fallback: T,
  onChange: (value: T) => void,
): void {
  const saved = localStorage.getItem(key);
  const current = isValid(saved) ? saved : fallback;
  onChange(current);
  for (const radio of document.querySelectorAll<HTMLInputElement>(`${selector} input`)) {
    radio.checked = radio.value === current;
    radio.addEventListener('change', () => {
      if (!isValid(radio.value)) return;
      onChange(radio.value);
      localStorage.setItem(key, radio.value);
    });
  }
}
