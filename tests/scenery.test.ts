import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { GRAIN } from '../src/effects/Particles';
import { sprayFor } from '../src/effects/surfaceSpray';
import { ALL_MAPS } from '../src/track/maps';
import { Terrain } from '../src/track/Terrain';
import { THEMES } from '../src/track/themes';
import { Track } from '../src/track/Track';
import { SURFACES, type SurfaceName } from '../src/vehicle/config';

const names = Object.keys(SURFACES) as SurfaceName[];

describe('semburan partikel', () => {
  it('ada di setiap permukaan kecuali aspal', () => {
    for (const theme of Object.values(THEMES)) {
      for (const name of names) {
        const spray = sprayFor(name, theme);
        expect(Boolean(spray.dust) || spray.bits.length > 0, name).toBe(name !== 'asphalt');
        for (const bit of spray.bits) expect(bit.grain in GRAIN).toBe(true);
      }
    }
  });

  it('rumput melempar helai rumput, lumpur melempar gumpalan', () => {
    expect(sprayFor('grass', THEMES.meadow).bits[0].grain).toBe('blade');
    expect(sprayFor('mud', THEMES.swamp).bits[0].grain).toBe('clod');
  });

  it('pasir mengikuti warna map', () => {
    expect(sprayFor('sand', THEMES.desert).bits[0].color).not.toBe(sprayFor('sand', THEMES.beach).bits[0].color);
  });
});

describe('tanah pemandangan', () => {
  // Bukit Jurang dan Gurun Pasir memakai CliffTerrain, diperiksa di tes masing-masing.
  for (const definition of ALL_MAPS.filter(({ theme }) => theme !== 'cliff' && theme !== 'desert')) {
    it(`${definition.id}: tidak pernah menutupi jalan atau bahunya`, () => {
      const track = new Track(definition);
      const center = track.samples.reduce((sum, s) => sum.add(s.position), new Vector3()).divideScalar(track.samples.length);
      const reach = Math.max(...track.samples.map((s) => s.position.distanceTo(center)));
      const terrain = new Terrain(track, THEMES[definition.theme], center, reach);
      let highest = -Infinity;
      for (const s of track.samples) {
        for (const offset of [-s.barrier, 0, s.barrier]) {
          const ground = terrain.height(s.position.x + s.right.x * offset, s.position.z + s.right.z * offset);
          highest = Math.max(highest, ground - s.position.y);
        }
      }
      expect(highest).toBeLessThan(-0.1);
    });
  }
});
