import { describe, expect, it } from 'vitest';
import { ALL_MAPS } from '../src/track/maps';
import { Track } from '../src/track/Track';
import { routeShape } from '../src/ui/routeShape';

describe('gambar rute di menu map', () => {
  const shapes = ALL_MAPS.map((map) => routeShape(new Track(map).samples.map(({ position }) => position)));

  it('selalu pas di dalam kotaknya dan mengisi salah satu sisinya', () => {
    for (const shape of shapes) {
      const numbers = shape.match(/-?[\d.]+/g)!.map(Number);
      const [xs, ys] = [numbers.filter((_, i) => i % 2 === 0), numbers.filter((_, i) => i % 2 === 1)];
      const [width, height] = [xs, ys].map((values) => Math.max(...values) - Math.min(...values));
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(6.9);
      expect(Math.max(...xs)).toBeLessThanOrEqual(57.1);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(6.9);
      expect(Math.max(...ys)).toBeLessThanOrEqual(37.1);
      expect(width > 49 || height > 29).toBe(true);
    }
  });

  it('berbeda untuk setiap map', () => expect(new Set(shapes).size).toBe(ALL_MAPS.length));

  it('tidak bercermin: belok kanan di jalan juga belok kanan di gambar', () => {
    // Maju ke +z lalu ke kanan pemain, yaitu -x. Diputar 90 derajat pun arah putarnya harus tetap searah jarum jam.
    const loop = [{ x: 0, z: 0 }, { x: 0, z: 100 }, { x: -40, z: 100 }, { x: -40, z: 0 }];
    const numbers = routeShape(loop).match(/-?[\d.]+/g)!.map(Number);
    const points = [0, 1, 2, 3].map((i) => [numbers[i * 2], numbers[i * 2 + 1]]);
    const area = points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % 4][1] - points[(i + 1) % 4][0] * y, 0);
    // Sumbu y layar mengarah ke bawah, jadi searah jarum jam bernilai positif.
    expect(area).toBeGreaterThan(0);
  });
});
