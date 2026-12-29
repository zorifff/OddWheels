import { describe, expect, it } from 'vitest';
import { ALL_MAPS, nextMap, RACE_MAPS } from '../src/track/maps';
import { Track } from '../src/track/Track';

describe.each(ALL_MAPS)('lintasan $id', (definition) => {
  const track = new Track(definition);
  const n = track.samples.length;

  it('tikungannya tidak lebih sempit dari jarak pagar', () => {
    for (const s of track.samples) expect(1 / Math.abs(s.curvature)).toBeGreaterThan(s.barrier + 3);
  });

  it('ruas yang berbeda tidak saling bertumpuk', () => {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const along = Math.min(j - i, n - (j - i)) * track.spacing;
        const a = track.samples[i];
        const b = track.samples[j];
        const minGap = a.barrier + b.barrier + 2;
        if (along < minGap * 2) continue;
        const gap = a.position.distanceTo(b.position);
        if (gap < minGap) throw new Error(`sampel ${i} dan ${j} hanya berjarak ${gap.toFixed(1)} m`);
      }
    }
  });

  it('proyeksi mengenali jarak tempuh dan sisi jalan', () => {
    for (let i = 0; i < n; i += 7) {
      const { position, right } = track.samples[i];
      for (const lateral of [-3.5, 0, 3.5]) {
        const at = track.project(position.x + right.x * lateral, position.z + right.z * lateral);
        expect(at.lateral).toBeCloseTo(lateral, 0);
        const diff = Math.abs(at.distance - i * track.spacing);
        expect(Math.min(diff, track.length - diff)).toBeLessThan(1.5);
      }
    }
  });

  it('garis start bersih dari rintangan', () => {
    for (let d = -40; d <= 30; d += 2) {
      const distance = (d + track.length) % track.length;
      for (const lateral of [-3, 0, 3]) expect(track.surfaceAt(distance, lateral).speed).toBe(1);
    }
  });
});

describe('undian map', () => {
  it('memunculkan semua map dan tidak pernah mengulang map yang sama', () => {
    const seen = new Set<string>();
    let previous = nextMap('acak');
    for (let i = 0; i < 200; i++) {
      const next = nextMap('acak', previous);
      expect(next).not.toBe(previous);
      seen.add(next.id);
      previous = next;
    }
    expect(seen.size).toBe(RACE_MAPS.length);
  });

  it('menuruti pilihan pemain', () => {
    expect(nextMap('rawa', RACE_MAPS[2]).id).toBe('rawa');
  });
});
