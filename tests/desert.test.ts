import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { seededRandom } from '../src/core/random';
import { rattleAt } from '../src/effects/rattle';
import { BotDriver } from '../src/race/BotDriver';
import { Race } from '../src/race/Race';
import { Racer, type Driver } from '../src/race/Racer';
import { buildRacingLine } from '../src/race/racingLine';
import { CliffTerrain } from '../src/track/CliffTerrain';
import { buildScenery } from '../src/track/buildScenery';
import { buildTrackMesh } from '../src/track/buildTrackMesh';
import { desertTrack } from '../src/track/maps/desert';
import { DESERT_ROCK, desertLand, duneShade, OASIS, OASIS_WATER_LEVEL } from '../src/track/scenery/desertLand';
import { THEMES } from '../src/track/themes';
import { Track } from '../src/track/Track';
import { SURFACES, VEHICLE } from '../src/vehicle/config';

const DT = 1 / 60;
const track = new Track(desertTrack);
const indexAt = (meters: number) => Math.round(meters / track.spacing);

describe('lintasan Gurun Pasir', () => {
  it('berjalan penuh di atas pasir dengan panjang sekitar 6,85 km dan banyak lurusan', () => {
    expect(desertTrack.road).toBe('sandRoad');
    expect(desertTrack.offRoad).toBe('sand');
    expect(track.length).toBeGreaterThan(6700);
    expect(track.length).toBeLessThan(7000);

    const straightSamples = track.samples.filter(({ curvature }) => Math.abs(curvature) < 1e-3).length;
    expect(straightSamples / track.samples.length).toBeGreaterThan(0.85);
  });

  it('memiliki satu lurusan tunggal 3 km utuh tepat di pertengahan map yang mulus bebas kerikil', () => {
    // Cari ruas lurus terpanjang tanpa putus.
    let [bestStart, bestCount, runStart, runCount] = [0, 0, 0, 0];
    track.samples.forEach(({ curvature }, i) => {
      if (Math.abs(curvature) < 1e-3) {
        if (runCount === 0) runStart = i;
        runCount++;
        if (runCount > bestCount) [bestStart, bestCount] = [runStart, runCount];
      } else {
        runCount = 0;
      }
    });

    const straightLength = bestCount * track.spacing;
    const straightStart = bestStart * track.spacing;
    const straightEnd = (bestStart + bestCount) * track.spacing;
    const straightMid = (straightStart + straightEnd) / 2;

    expect(straightLength).toBeGreaterThanOrEqual(2980);
    expect(straightLength).toBeLessThan(3100);
    // Berada tepat di pertengahan sirkuit.
    expect(Math.abs(straightMid - track.length / 2)).toBeLessThan(60);

    // Seluruh lebar jalan di sepanjang lurusan 3 km harus mulus berpasir tanpa satu pun kerikil besar.
    for (let d = straightStart; d <= straightEnd; d += 5) {
      for (const lateral of [-6, -3, 0, 3, 6]) {
        expect(track.surfaceAt(d, lateral), `jarak ${Math.round(d)} m`).toBe(SURFACES.sandRoad);
      }
    }
  });

  it('memiliki kerikil besar di sektor awal dan akhir yang menggoyang bodi mobil dengan kuat', () => {
    const before = (desertTrack.patches ?? []).filter(({ surface, at }) => surface === 'pebbles' && at < 1900);
    const middle = (desertTrack.patches ?? []).filter(({ at }) => at >= 1900 && at <= 4980);
    const after = (desertTrack.patches ?? []).filter(({ surface, at }) => surface === 'pebbles' && at > 4980);

    expect(before.length).toBeGreaterThanOrEqual(6);
    expect(middle.length).toBe(0);
    expect(after.length).toBeGreaterThanOrEqual(6);

    for (const patch of [...before, ...after]) {
      expect(track.surfaceAt(patch.at, patch.lateral)).toBe(SURFACES.pebbles);
    }

    expect(SURFACES.pebbles.speed).toBeLessThan(1);
    expect(SURFACES.pebbles.grip).toBeLessThan(0.85);

    const peak = (road: 'gravel' | 'bridge' | 'pebbles', axis: 'lift' | 'roll') =>
      Math.max(...Array.from({ length: 600 }, (_, i) => Math.abs(rattleAt(road, 32, i * 0.015, 1)[axis])));
    expect(peak('pebbles', 'lift')).toBeGreaterThan(peak('bridge', 'lift') * 1.8);
    expect(peak('pebbles', 'roll')).toBeGreaterThan(peak('gravel', 'roll') * 5);
  });

  it('naik turun melintasi bukit pasir dan lembah wadi dengan kemiringan halus', () => {
    const heights = track.samples.map(({ position }) => position.y);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(40);
    for (const { grade } of track.samples) expect(Math.abs(grade)).toBeLessThan(0.08);
    for (const { grade } of [...track.samples.slice(0, 40), ...track.samples.slice(-40)]) {
      expect(Math.abs(grade)).toBeLessThan(1e-6);
    }
  });
  it('membangun mesh jalan pasir, batu 3D, dan pemandangan gurun tanpa kendala', () => {
    const gradient = { addColorStop: () => {} };
    const context = new Proxy(
      {
        createRadialGradient: () => gradient,
        createLinearGradient: () => gradient,
        getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      },
      { get: (target, key) => (key in target ? target[key as keyof typeof target] : () => {}) },
    );
    const original = globalThis.document;
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) } as unknown as Document;
    try {
      const road = buildTrackMesh(track);
      const scenery = buildScenery(track);
      expect(road.children.length).toBeGreaterThan(20);
      expect(scenery.children.length).toBeGreaterThan(30);
    } finally {
      globalThis.document = original;
    }
  }, 30_000);
});

describe('tanah Gurun Pasir', () => {
  let terrain: CliffTerrain;
  beforeAll(() => {
    const center = track.samples.reduce((sum, s) => sum.add(s.position), new Vector3()).divideScalar(track.samples.length);
    const reach = Math.max(...track.samples.map((s) => s.position.distanceTo(center)));
    terrain = new CliffTerrain(track, THEMES.desert, center, reach, desertLand, duneShade, DESERT_ROCK);
  }, 30_000);

  const beside = (index: number, out: number) => {
    const { position, right, barrier } = track.sample(index);
    const offset = Math.sign(out) * barrier + out;
    return terrain.height(position.x + right.x * offset, position.z + right.z * offset) - position.y;
  };

  it('tidak pernah menembus jalan atau bahunya di sepanjang 6,85 km', () => {
    let highest = -Infinity;
    track.samples.forEach(({ position, right, barrier }) => {
      for (let t = -1; t <= 1; t += 0.25) {
        highest = Math.max(highest, terrain.height(position.x + right.x * t * barrier, position.z + right.z * t * barrier) - position.y);
      }
    });
    expect(highest).toBeLessThan(-0.1);
  });

  it('tidak meninggalkan celah: bibir jalan selalu masuk ke dalam tanah', () => {
    track.samples.forEach((_, i) => {
      for (const side of [-1, 1]) expect(beside(i, side * 2.7), `${Math.round(i * track.spacing)} m`).toBeGreaterThan(-6.2);
    });
  });

  it('diapit tebing batu pasir tinggi di timur dan cekungan danau oasis di barat lurusan 3 km', () => {
    // Saat melaju ke selatan (-Z) di lurusan 3 km (x = -420), kanan pemain (+out) adalah timur (CENTRAL_SPINE) dan kiri (-out) adalah barat (OASIS).
    for (const meters of [2600, 3400, 4200]) {
      expect(beside(indexAt(meters), 95), `tebing timur ${meters} m`).toBeGreaterThan(35);
    }
    expect(beside(indexAt(3400), -88)).toBeLessThan(OASIS_WATER_LEVEL);
    expect(terrain.height(OASIS.x, OASIS.z)).toBeLessThan(OASIS_WATER_LEVEL - 1.5);
  });
});

describe('pagar Gurun Pasir', () => {
  it('menahan pengemudi ugal-ugalan di sepanjang lintasan 6,85 km', () => {
    const line = buildRacingLine(track);
    const reckless = (seed: number): Driver => {
      const random = seededRandom(seed);
      const sane = new BotDriver({ pace: 1, mistakes: 0, lane: 0 }, random);
      let [left, steer] = [2, 0];
      return {
        drive: (...args) => {
          const input = sane.drive(...args);
          if ((left -= DT) < 0) [left, steer] = [0.5 + random() * 1.4, steer ? 0 : random() < 0.5 ? -1 : 1];
          return steer ? { throttle: 1, brake: 0, steer } : input;
        },
      };
    };
    const racers = Array.from({ length: 6 }, (_, i) => new Racer(`Nekat ${i}`, reckless(i + 1)));
    const race = new Race(track, line, racers, () => new BotDriver({ pace: 0.5, mistakes: 0, lane: 0 }));
    let hits = 0;
    let furthest = 0;
    for (let t = 0; t < 520 && racers.some(({ finishTime }) => finishTime === null); t += DT) {
      race.step(DT);
      for (const { state, at, impact } of racers) {
        const now = track.project(state.x, state.z, at.index);
        if (impact.rail > 1.6) hits++;
        impact.rail = 0;
        if (Math.abs(now.lateral) > now.barrier - VEHICLE.collisionRadius + 0.35) {
          throw new Error(`keluar pagar di ${Math.round(now.distance)} m`);
        }
        expect(Math.abs(state.y - now.height)).toBeLessThan(0.2);
        furthest = Math.max(furthest, now.distance);
      }
    }
    expect(hits).toBeGreaterThan(50);
    expect(furthest).toBeGreaterThan(track.length - 60);
  }, 30_000);
});
