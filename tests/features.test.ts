import { describe, expect, it } from 'vitest';
import { seededRandom } from '../src/core/random';
import { bestCupPlace, CUP_POINTS, CupSession, submitCupPlace } from '../src/race/cup';
import {
  createGhostModel,
  GhostRecorder,
  ghostPoseAt,
  loadGhost,
  splitDelta,
  submitGhost,
  timeTrialRecordFor,
} from '../src/race/ghost';
import { Racer } from '../src/race/Racer';
import { resolveBarrier } from '../src/track/collision';
import { RACE_MAPS } from '../src/track/maps';
import { createPodiumStage } from '../src/track/podium';
import { THEMES } from '../src/track/themes';
import { adaptTheme, isTimeOfDay } from '../src/track/timeOfDay';
import { Track } from '../src/track/Track';
import { SURFACES } from '../src/vehicle/config';
import { attachVehicleLights } from '../src/vehicle/headlights';
import { findSkin, SKINS } from '../src/vehicle/skins';
import { createVehicleState } from '../src/vehicle/VehiclePhysics';

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  } as Storage;
}

describe('jalur bercabang (shortcut berisiko)', () => {
  it.each(RACE_MAPS)('$id: punya shortcut yang benar-benar lebih pendek namun lebih sempit dari jalan utama', (definition) => {
    const track = new Track(definition);
    expect(track.shortcuts.length).toBeGreaterThanOrEqual(1);

    for (let s = 0; s < track.shortcuts.length; s++) {
      const sc = track.shortcuts[s];
      const mainSpan = sc.definition.to - sc.definition.from;
      expect(sc.length).toBeLessThan(mainSpan * 0.92);
      expect(sc.definition.halfWidth).toBeLessThan(definition.roadHalfWidth);

      // Titik tengah jalur pintas harus dikenali sebagai bagian shortcut dengan permukaan dan pagarnya sendiri.
      const mid = sc.samples[Math.floor(sc.samples.length / 2)];
      const proj = track.project(mid.position.x, mid.position.z);
      expect(proj.shortcut).toBe(s);
      expect(Math.abs(proj.lateral)).toBeLessThan(0.5);
      expect(track.surfaceAt(proj.distance, 0, proj.shortcut)).toBe(SURFACES[sc.definition.surface]);

      // Pagar jalur pintas tetap menahan kendaraan yang melebar keluar batas shortcut.
      const outside = mid.position.clone().addScaledVector(mid.right, mid.barrier + 1.5);
      const state = createVehicleState(outside.x, mid.position.y, outside.z, Math.atan2(mid.tangent.x, mid.tangent.z));
      state.vx = mid.right.x * 8;
      state.vz = mid.right.z * 8;
      const outProj = track.project(state.x, state.z);
      expect(outProj.shortcut).toBe(s);
      expect(resolveBarrier(state, outProj, 1 / 60)).toBeGreaterThan(0);
    }
  });
});

describe('waktu dinamis dan lampu kendaraan', () => {
  it('mengubah suasana tema untuk bawaan, siang, senja, dan malam berbintang', () => {
    expect(isTimeOfDay('malam')).toBe(true);
    expect(isTimeOfDay('subuh')).toBe(false);

    const base = THEMES.desert;
    expect(adaptTheme(base, 'bawaan')).toBe(base);

    const day = adaptTheme( THEMES.city, 'siang');
    expect(day.headlights).toBe(false);
    expect(day.sun.intensity).toBeGreaterThan(THEMES.city.sun.intensity);

    const dusk = adaptTheme(base, 'senja');
    expect(dusk.headlights).toBe(true);
    expect(dusk.sun.direction[1]).toBeLessThan(0.35);

    const night = adaptTheme(base, 'malam');
    expect(night.headlights).toBe(true);
    expect(night.stars).toBe(1);
    expect(night.sun.intensity).toBeLessThan(1.2);
  });

  it('memasang lampu depan dan lampu rem untuk kendaraan beroda lebar maupun sempit/berkaki', () => {
    for (const id of ['burger', 'motor', 'kuda', 'pelari']) {
      const skin = findSkin(id);
      const model = skin.create();
      const lights = attachVehicleLights(model.root, skin.stance);
      const [front, tail] = lights.group.children;

      lights.update(false, false);
      expect([front.visible, tail.visible]).toEqual([false, false]);

      lights.update(false, true);
      expect([front.visible, tail.visible]).toEqual([false, true]);

      lights.update(true, false);
      expect([front.visible, tail.visible]).toEqual([true, true]);
    }
  });
});

describe('Time Trial, Ghost Racer, dan Split Time', () => {
  it('merekam jejak ghost, menghitung split tiap sektor, dan menyimpan hanya rekor tercepat', () => {
    const storage = fakeStorage();
    const rec1 = new GhostRecorder(1000, 'burger', null);
    const state = createVehicleState(0, 0, 0, 0);

    // Simulasikan laju menembus 1000 meter dalam 40 detik.
    const events1 = [];
    for (let t = 0; t <= 40; t += 0.5) {
      state.z = t * 25;
      const ev = rec1.step(t, state.z, state);
      if (ev) events1.push(ev);
    }
    expect(events1.map((e) => e.sector)).toEqual([1, 2, 3]);
    expect(events1.every((e) => e.delta === null)).toBe(true);

    const run1 = rec1.finish(40, state);
    expect(run1.splits).toEqual([10, 20, 30, 40]);
    expect(submitGhost('kota', run1, storage)).toBeNull();
    expect(timeTrialRecordFor('kota', storage)).toBe(40);

    // Percobaan kedua lebih cepat (36 detik): split harus bernilai negatif (unggul).
    const saved = loadGhost('kota', storage)!;
    const rec2 = new GhostRecorder(1000, 'sport', saved);
    const events2 = [];
    for (let t = 0; t <= 36; t += 0.5) {
      state.z = (t / 36) * 1000;
      const ev = rec2.step(t, state.z, state);
      if (ev) events2.push(ev);
    }
    expect(events2.map((e) => e.sector)).toEqual([1, 2, 3]);
    for (const ev of events2) expect(ev.delta!).toBeLessThan(0);
    expect(splitDelta(2, 21.5, saved)).toBeCloseTo(1.5, 3);

    const run2 = rec2.finish(36, state);
    expect(submitGhost('kota', run2, storage)).toBe(40);
    expect(timeTrialRecordFor('kota', storage)).toBe(36);

    // Percobaan lebih lambat tidak menimpa ghost terbaik.
    expect(submitGhost('kota', run1, storage)).toBe(36);
    expect(timeTrialRecordFor('kota', storage)).toBe(36);

    const midPose = ghostPoseAt(loadGhost('kota', storage)!, 18);
    expect(midPose).not.toBeNull();
    expect(midPose!.z).toBeCloseTo(500, 0);
    expect(midPose!.speed).toBeGreaterThan(20);
    expect(ghostPoseAt(run2, 99)).toBeNull();

    const ghostVisual = createGhostModel(SKINS[0]);
    expect(ghostVisual.root.children.length).toBeGreaterThan(0);
  });
});

describe('Mode Kejuaraan (Grand Prix Cup) dan Podium 3D', () => {
  const dummyDriver = { drive: () => ({ throttle: 0, brake: 0, steer: 0 }) };

  it('mengakumulasi poin 6 seri dengan lawan tetap, mendukung ulangi seri, dan mencatat peringkat terbaik', () => {
    const storage = fakeStorage();
    const cup = new CupSession(SKINS[0], RACE_MAPS[3], seededRandom(9));
    expect(cup.totalRounds).toBe(RACE_MAPS.length);
    expect(cup.currentMap).toBe(RACE_MAPS[3]);
    expect(cup.botSkins.length).toBe(5);

    const makeRacers = () => [
      ...cup.botSkins.map((s) => new Racer(s.id, dummyDriver, false)),
      new Racer(SKINS[0].id, dummyDriver, true),
    ];

    // Seri 1: pemain finis posisi ke-2 (+8 poin), lalu memilih ulangi seri dan juara 1 (+10 poin).
    const racers = makeRacers();
    cup.scoreRound([racers[0], racers[5], ...racers.slice(1, 5)]);
    expect(cup.entries.find((e) => e.isPlayer)!.points).toBe(CUP_POINTS[1]);

    cup.revertRound();
    expect(cup.entries.find((e) => e.isPlayer)!.points).toBe(0);

    // Pemain menjuarai seluruh seri sampai akhir kejuaraan.
    let roundsPlayed = 0;
    do {
      roundsPlayed++;
      cup.scoreRound([racers[5], ...racers.slice(0, 5)]);
    } while (cup.nextRound());

    expect(roundsPlayed).toBe(RACE_MAPS.length);
    expect(cup.playerRank()).toBe(1);
    expect(cup.standings()[0].points).toBe(RACE_MAPS.length * CUP_POINTS[0]);

    expect(submitCupPlace(3, storage)).toBeNull();
    expect(submitCupPlace(1, storage)).toBe(3);
    expect(submitCupPlace(4, storage)).toBe(1);
    expect(bestCupPlace(storage)).toBe(1);
  });

  it('membangun panggung podium trofi 3D dengan tinggi panggung juara 1 > juara 2 > juara 3', () => {
    const original = globalThis.document;
    const context = new Proxy({}, { get: () => () => {} });
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) } as unknown as Document;
    try {
      const stage = createPodiumStage();
      const track = new Track(RACE_MAPS[0]);
      const { positions } = stage.placeOnTrack(track);
      expect(positions[0].y).toBeGreaterThan(positions[1].y);
      expect(positions[1].y).toBeGreaterThan(positions[2].y);
      stage.update(0.5);
    } finally {
      globalThis.document = original;
    }
  });
});
