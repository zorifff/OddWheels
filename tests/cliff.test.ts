import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { seededRandom } from '../src/core/random';
import { gameTime } from '../src/core/time';
import { rattleAt } from '../src/effects/rattle';
import { BotDriver } from '../src/race/BotDriver';
import { Race } from '../src/race/Race';
import { Racer, type Driver } from '../src/race/Racer';
import { buildRacingLine } from '../src/race/racingLine';
import { createSway } from '../src/track/BridgeSway';
import { CliffTerrain } from '../src/track/CliffTerrain';
import { ALL_MAPS } from '../src/track/maps';
import { cliffTrack } from '../src/track/maps/cliff';
import { cliffLand, forestAt } from '../src/track/scenery/cliffLand';
import { THEMES } from '../src/track/themes';
import { Track } from '../src/track/Track';
import { SURFACES, VEHICLE } from '../src/vehicle/config';

const DT = 1 / 60;
const track = new Track(cliffTrack);
const bridge = cliffTrack.bridges![0];
const indexAt = (meters: number) => Math.round(meters / track.spacing);

describe('tanah Bukit Jurang', () => {
  let terrain: CliffTerrain;
  beforeAll(() => {
    const center = track.samples.reduce((sum, s) => sum.add(s.position), new Vector3()).divideScalar(track.samples.length);
    terrain = new CliffTerrain(track, THEMES.cliff, center, Math.max(...track.samples.map((s) => s.position.distanceTo(center))), cliffLand, forestAt);
  }, 30_000);
  /** Tinggi tanah terhadap jalan, sekian meter di luar pagar. Positif = kanan. */
  const beside = (index: number, out: number) => {
    const { position, right, barrier } = track.sample(index);
    const offset = Math.sign(out) * barrier + out;
    return terrain.height(position.x + right.x * offset, position.z + right.z * offset) - position.y;
  };

  it('tidak pernah menembus jalan atau bahunya', () => {
    let highest = -Infinity;
    track.samples.forEach(({ position, right, barrier }) => {
      for (let t = -1; t <= 1; t += 0.2) {
        highest = Math.max(highest, terrain.height(position.x + right.x * t * barrier, position.z + right.z * t * barrier) - position.y);
      }
    });
    expect(highest).toBeLessThan(-0.1);
  });

  it('tidak meninggalkan celah: bibir jalan selalu masuk ke dalam tanah', () => {
    // Bahu jalan turun sampai 6,5 meter di bawah jalan, 2,7 meter di luar pagar.
    track.samples.forEach(({ onBridge }, i) => {
      if (onBridge) return;
      for (const side of [-1, 1]) expect(beside(i, side * 2.7), `${Math.round(i * track.spacing)} m`).toBeGreaterThan(-6.2);
    });
  });

  it('tebing di kiri dan jurang di kanan sepanjang tanjakan', () => {
    for (let meters = 460; meters <= 780; meters += 20) {
      expect(beside(indexAt(meters), -38), `kiri ${meters} m`).toBeGreaterThan(12);
      expect(beside(indexAt(meters), 38), `kanan ${meters} m`).toBeLessThan(-8);
    }
  });

  it('punggung bukitnya sempit, dan jembatannya melintasi jurang sedalam 45 meter lebih', () => {
    for (const meters of [1000, 1040, 1080, 1360]) for (const side of [-1, 1]) expect(beside(indexAt(meters), side * 32), `${meters} m`).toBeLessThan(-15);
    for (let meters = bridge.from + 60; meters <= bridge.to - 60; meters += 10) expect(beside(indexAt(meters), 0.01)).toBeLessThan(-45);
  });

  it('jembatannya tidak menyentuh tanah di mana pun', () => {
    for (let i = indexAt(bridge.from + 8); i <= indexAt(bridge.to - 8); i++) for (const out of [-1, 0.01, 1]) expect(beside(i, out), `${Math.round(i * track.spacing)} m`).toBeLessThan(-1);
  });
});

describe('jembatan gantung', () => {
  const crowd = Array.from({ length: 6 }, (_, i) => {
    const { x, z } = track.sample(indexAt(bridge.from + 90 + i * 12)).position;
    return { x, z, speed: 40 };
  });
  /** Goyangan terbesar di tengah jembatan selama beberapa detik. */
  const measure = (sway: NonNullable<ReturnType<typeof createSway>>, vehicles: typeof crowd) => {
    const { x, z } = track.sample(indexAt((bridge.from + bridge.to) / 2)).position;
    let most = 0;
    for (let t = 0; t < 12; t += DT) {
      gameTime.value += DT;
      sway.update(vehicles, DT);
      if (t > 4) most = Math.max(most, Math.abs(sway.lift(x, z)));
    }
    return most;
  };

  it('hanya ada di Bukit Jurang, dan lurus', () => {
    for (const map of ALL_MAPS) expect(Boolean(createSway(new Track(map))), map.id).toBe(map === cliffTrack);
    for (let i = indexAt(bridge.from); i <= indexAt(bridge.to); i++) expect(Math.abs(track.sample(i).curvature)).toBeLessThan(1e-3);
  });

  it('sedikit turun di tengah', () => {
    const [start, middle, end] = [bridge.from, (bridge.from + bridge.to) / 2, bridge.to].map((at) => track.sample(indexAt(at)).position.y);
    expect(start - middle).toBeGreaterThan(1.2);
    expect(end - middle).toBeGreaterThan(1.2);
  });

  it('bergoyang pelan saat sepi, dan lebih kuat saat ramai', () => {
    const sway = createSway(track)!;
    const quiet = measure(sway, []);
    const busy = measure(sway, crowd);
    expect(quiet).toBeGreaterThan(0.02);
    expect(quiet).toBeLessThan(0.08);
    expect(busy).toBeGreaterThan(quiet * 3);
    expect(busy).toBeLessThan(0.45);
    expect(measure(sway, []), 'kembali tenang').toBeLessThan(0.08);
  });

  it('diam di kedua ujungnya dan di luar jembatan, jadi sambungannya tidak patah', () => {
    const sway = createSway(track)!;
    measure(sway, crowd);
    // Seluruh lintasan, dari pagar ke pagar. Lembah di selatan sejajar dengan jembatan, dan pernah ikut terangkat 33 meter.
    track.samples.forEach(({ position, right, barrier }, i) => {
      const meters = i * track.spacing;
      const onBridge = meters > bridge.from + 1 && meters < bridge.to - 1;
      for (const side of [-1, 0, 1]) {
        const [x, z] = [position.x + right.x * side * barrier, position.z + right.z * side * barrier];
        const { x: dx, z: dz } = sway.drift(x, z);
        expect(Math.abs(sway.lift(x, z)) + Math.hypot(dx, dz), `${Math.round(meters)} m`).toBeLessThan(onBridge ? 0.7 : 0.02);
      }
    });
  });

  it('papannya mengguncang mobil lebih terasa dari kerikil, tapi tetap sedikit', () => {
    const strongest = (road: 'gravel' | 'bridge') => Math.max(...Array.from({ length: 500 }, (_, i) => Math.abs(rattleAt(road, 40, i * 0.013, 1).lift)));
    expect(strongest('bridge')).toBeGreaterThan(strongest('gravel') * 1.3);
    expect(strongest('bridge')).toBeLessThan(0.05);
  });
});

describe('jalan kerikil', () => {
  it('sama kencang dengan aspal, tapi cengkeramannya sedikit di bawahnya', () => {
    expect(SURFACES.gravel.speed).toBe(SURFACES.asphalt.speed);
    expect(SURFACES.gravel.grip).toBeLessThan(SURFACES.asphalt.grip);
    expect(SURFACES.gravel.grip).toBeGreaterThan(0.88);
  });

  it('menutupi tanjakan dan punggung bukit saja', () => {
    for (const meters of [400, 700, 1000]) expect(track.surfaceAt(meters, 0)).toBe(SURFACES.gravel);
    expect(track.surfaceAt(1200, 0)).toBe(SURFACES.wood);
    for (const meters of [0, 250, 1400, 2000, 3000]) expect(track.surfaceAt(meters, 0)).toBe(SURFACES.asphalt);
    expect(track.surfaceAt(700, 8)).toBe(SURFACES.grass);
  });

  it('getarannya makin terasa saat kencang, tetap kecil, dan tidak ada di jalan mulus', () => {
    const strongest = (speed: number) => Math.max(...Array.from({ length: 500 }, (_, i) => Math.abs(rattleAt('gravel', speed, i * 0.013, 1).lift)));
    expect(strongest(0)).toBe(0);
    expect(strongest(15)).toBeLessThan(strongest(40) * 0.5);
    expect(strongest(VEHICLE.maxSpeed * 1.2)).toBeLessThan(0.03);
    expect(rattleAt(null, 40, 1.3, 1)).toEqual({ lift: 0, pitch: 0, roll: 0 });
  });
});

describe('pagar Bukit Jurang', () => {
  it('menahan pengemudi paling ugal-ugalan di sepanjang lintasan', () => {
    const line = buildRacingLine(track);
    /** Mengikuti jalan, tapi sering tiba-tiba membanting setir ke pagar dengan gas penuh. */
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
    for (let t = 0; t < 400 && racers.some(({ finishTime }) => finishTime === null); t += DT) {
      race.step(DT);
      for (const { state, at, impact } of racers) {
        const now = track.project(state.x, state.z, at.index);
        if (impact.rail > 1.6) hits++;
        impact.rail = 0;
        if (Math.abs(now.lateral) > now.barrier - VEHICLE.collisionRadius + 0.35) throw new Error(`keluar pagar di ${Math.round(now.distance)} m`);
        expect(Math.abs(state.y - now.height)).toBeLessThan(0.2);
        furthest = Math.max(furthest, now.distance);
      }
    }
    expect(hits).toBeGreaterThan(40);
    expect(furthest).toBeGreaterThan(track.length - 60);
  }, 30_000);
});
