import { describe, expect, it } from 'vitest';
import { AdaptiveResolution } from '../src/core/quality';

/** Menjalankan `seconds` detik; `cost` memberi lama satu frame (ms) untuk skala tertentu. */
function run(adaptive: AdaptiveResolution, seconds: number, cost: (scale: number) => number): number {
  let changes = 0;
  for (let t = 0; t < seconds * 1000; ) {
    const ms = cost(adaptive.scale);
    if (adaptive.sample(ms)) changes++;
    t += ms;
  }
  return changes;
}

/** Layar 60 Hz: frame tidak pernah lebih cepat dari 16,7 ms. */
const vsync = (ms: number) => Math.max(1000 / 60, ms);

describe('resolusi otomatis', () => {
  it('tidak berubah kalau sudah lancar', () => {
    const adaptive = new AdaptiveResolution();
    expect(run(adaptive, 60, () => vsync(9))).toBe(0);
    expect(adaptive.scale).toBe(1);
  });

  it('turun sampai lancar saat GPU kewalahan, dalam beberapa detik', () => {
    const adaptive = new AdaptiveResolution();
    const cost = (scale: number) => vsync(28 * scale ** 2);
    run(adaptive, 6, cost);
    expect(cost(adaptive.scale)).toBeLessThan(18.8);
  });

  it('tidak bolak-balik terus setelah menemukan skala yang pas', () => {
    const adaptive = new AdaptiveResolution();
    const cost = (scale: number) => vsync(28 * scale ** 2);
    run(adaptive, 60, cost);
    expect(run(adaptive, 120, cost)).toBeLessThanOrEqual(2);
  });

  it('kembali tajam setelah bebannya hilang', () => {
    const adaptive = new AdaptiveResolution();
    run(adaptive, 4, (scale) => vsync(24 * scale ** 2));
    expect(adaptive.scale).toBeLessThan(1);
    run(adaptive, 60, () => vsync(6));
    expect(adaptive.scale).toBeGreaterThan(0.85);
  });

  it('tidak mengorbankan ketajaman di layar 30 Hz, karena bukan GPU penyebabnya', () => {
    const adaptive = new AdaptiveResolution();
    run(adaptive, 30, () => 1000 / 30);
    expect(adaptive.scale).toBe(1);
  });

  it('mengabaikan jeda panjang, misalnya saat map dimuat', () => {
    const adaptive = new AdaptiveResolution();
    for (let i = 0; i < 300; i++) expect(adaptive.sample(900)).toBe(false);
    expect(adaptive.scale).toBe(1);
  });
});
