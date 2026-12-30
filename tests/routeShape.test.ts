import { describe, expect, it } from 'vitest';
import { ALL_MAPS } from '../src/track/maps';
import { Track } from '../src/track/Track';
import { SKINS } from '../src/vehicle/skins';
import { fitRoute, routeShape } from '../src/ui/routeShape';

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

describe('peta kecil saat balapan', () => {
  it.each(ALL_MAPS)('$id: semua tempat yang bisa didatangi tetap di dalam peta', (map) => {
    const track = new Track(map);
    const { place } = fitRoute(track.samples.map(({ position }) => position), 260, 190, 17);
    for (const { position, right, barrier } of track.samples) {
      for (const side of [-barrier, barrier]) {
        const [x, y] = place({ x: position.x + right.x * side, z: position.z + right.z * side });
        // Setengah penanda pemain harus tetap muat di tepinya.
        expect(Math.min(x, 260 - x, y, 190 - y)).toBeGreaterThan(8);
      }
    }
  });

  it('arah penanda searah dengan gerakannya di peta', () => {
    const track = new Track(ALL_MAPS[0]);
    const { place, turn } = fitRoute(track.samples.map(({ position }) => position), 260, 190, 17);
    track.samples.forEach(({ position, tangent }, i) => {
      const [[x, y], [nextX, nextY], [dx, dy]] = [place(position), place(track.sample(i + 1).position), turn(tangent)];
      expect((nextX - x) * dx + (nextY - y) * dy).toBeGreaterThan(0);
    });
  });

  it('warna penandanya mudah dibedakan, juga dari kuning milik pemain', () => {
    const colors = ['#ffd84d', ...SKINS.map(({ color }) => color)].map((color) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16)));
    colors.forEach((a, i) =>
      colors.slice(i + 1).forEach((b) => expect(Math.hypot(...a.map((value, k) => value - b[k]))).toBeGreaterThan(55)),
    );
  });
});
