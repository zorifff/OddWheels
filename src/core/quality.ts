export const QUALITIES = ['otomatis', 'ringan', 'tinggi'] as const;
export type Quality = (typeof QUALITIES)[number];
export const DEFAULT_QUALITY: Quality = 'otomatis';

export function isQuality(value: string | null): value is Quality {
  return QUALITIES.includes(value as Quality);
}

const WINDOW = 60;
/** Lebih lambat dari ini (sekitar 53 FPS) berarti GPU kewalahan. */
const TOO_SLOW = 18.8;
const COMFORTABLE = 17.4;
const LOWEST = 0.55;
/** Lama menunggu dalam keadaan lancar sebelum mencoba lebih tajam (jendela 60 frame). */
const PATIENCE = 8;

/**
 * Menjaga permainan tetap 60 FPS dengan mengatur ketajaman gambar.
 * Lebih baik gambar sedikit kurang tajam daripada kendali terasa tersendat.
 */
export class AdaptiveResolution {
  /** Pengali resolusi, 1 = setajam layar. */
  scale = 1;
  private sum = 0;
  private count = 0;
  private calm = 0;
  private sinceRaise = Infinity;
  private ceiling = 1;
  private slowBefore: number | null = null;
  private useless = 0;
  private scaleBeforeDrop = 1;
  private paused = 0;

  /** Beri lama satu frame (ms). Mengembalikan true kalau skalanya berubah. */
  sample(ms: number): boolean {
    // Jeda panjang berarti tab ditinggal atau map sedang dimuat, bukan GPU yang lambat.
    if (ms <= 0 || ms > 200) return false;
    this.sum += ms;
    if (++this.count < WINDOW) return false;
    const average = this.sum / this.count;
    this.sum = this.count = 0;
    return this.judge(average);
  }

  private judge(average: number): boolean {
    if (this.paused > 0) {
      this.paused--;
      return false;
    }
    this.sinceRaise++;
    if (average > TOO_SLOW) {
      this.calm = 0;
      if (this.sinceRaise <= 3) this.ceiling = Math.max(LOWEST, this.scale * 0.9);
      // Menurunkan resolusi dua kali tanpa hasil berarti penyebabnya bukan GPU, misalnya layar 30 Hz.
      if (this.slowBefore !== null && average > this.slowBefore * 0.95) this.useless++;
      else this.useless = 0;
      if (this.useless >= 2) {
        this.useless = 0;
        this.slowBefore = null;
        this.paused = 30;
        return this.set(this.scaleBeforeDrop);
      }
      if (this.slowBefore === null) this.scaleBeforeDrop = this.scale;
      this.slowBefore = average;
      return this.set(Math.max(LOWEST, this.scale * 0.85));
    }
    this.slowBefore = null;
    this.useless = 0;
    this.calm = average < COMFORTABLE ? this.calm + 1 : 0;
    if (this.calm < PATIENCE || this.scale >= this.ceiling) return false;
    this.calm = 0;
    this.sinceRaise = 0;
    return this.set(Math.min(this.ceiling, this.scale * 1.12));
  }

  private set(scale: number): boolean {
    const changed = scale !== this.scale;
    this.scale = scale;
    return changed;
  }

  reset(): void {
    Object.assign(this, new AdaptiveResolution());
  }
}
