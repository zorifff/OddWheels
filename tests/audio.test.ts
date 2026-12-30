import { describe, expect, it } from 'vitest';
import { AMBIENCES } from '../src/audio/ambience';
import { EngineSim } from '../src/audio/engine';
import { echo, SAMPLES } from '../src/audio/samples';
import { dopplerAt, loudnessAt } from '../src/audio/Soundscape';
import { landingsBetween } from '../src/audio/steps';
import { squealLevel, SURFACE_SOUNDS, type Contact } from '../src/audio/surfaces';
import { VOICES, type VoiceInput } from '../src/audio/voices';
import type { Rack } from '../src/audio/Mixer';
import { THEMES } from '../src/track/themes';
import { SURFACES, VEHICLE } from '../src/vehicle/config';
import { SKINS } from '../src/vehicle/skins';

const DT = 1 / 60;
const LOOPS = ['pink', 'brown', 'gravel', 'sizzle', 'swish', 'squelch', 'squeal', 'crickets', 'planks', 'cracks', 'freewheel', 'knocks', 'engineBurger', 'engineKlasik', 'engineMotor', 'engineSport', 'engineEskrim', 'engineJip', 'engineBajaj', 'engineBakmandi', 'engineMonster'];

describe('bahan suara', () => {
  for (const [name, make] of Object.entries(SAMPLES)) {
    it(`${name}: terdengar, tidak pecah, dan tidak "tek" di ujungnya`, () => {
      const sound = make();
      let [peak, sum, biggestStep] = [0, 0, 0];
      for (let i = 0; i < sound.length; i++) {
        peak = Math.max(peak, Math.abs(sound[i]));
        sum += sound[i] ** 2;
        if (i > 0) biggestStep = Math.max(biggestStep, Math.abs(sound[i] - sound[i - 1]));
      }
      expect(Number.isFinite(sum)).toBe(true);
      expect(peak).toBeLessThanOrEqual(1);
      expect(Math.sqrt(sum / sound.length)).toBeGreaterThan(0.01);
      if (LOOPS.includes(name)) {
        // Sambungan ulangannya tidak lebih kasar dari isi suaranya sendiri.
        expect(Math.abs(sound[0] - sound[sound.length - 1])).toBeLessThanOrEqual(biggestStep);
      } else {
        expect(Math.abs(sound[0])).toBeLessThan(0.05);
        expect(Math.abs(sound[sound.length - 1])).toBeLessThan(0.05);
      }
    });
  }
});

describe('gema', () => {
  it('panjangnya mengikuti laju sampel perangkat audio', () => {
    expect(echo(0, 44100).length).toBe(66150);
    expect(echo(0, 48000).length).toBe(72000);
  });
});

describe('kelengkapan', () => {
  it('setiap kendaraan, permukaan, dan map punya suara', () => {
    for (const { id } of SKINS) expect(VOICES[id], id).toBeTypeOf('function');
    expect(Object.keys(SURFACE_SOUNDS).sort()).toEqual(Object.keys(SURFACES).sort());
    expect(Object.keys(AMBIENCES).sort()).toEqual(Object.keys(THEMES).sort());
  });
});

describe.each(SKINS)('suara $id', ({ id }) => {
  it('wajar dari diam sampai ngebut, dan bereaksi saat bersenggolan', () => {
    const shots: string[] = [];
    let loudest = 0;
    const check = (value: number) => expect(Number.isFinite(value)).toBe(true);
    const gain = (value: number) => {
      check(value);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1.2);
      loudest = Math.max(loudest, value);
    };
    const rate = (value: number) => {
      check(value);
      // Batas aman supaya tidak terdengar seperti nyamuk.
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(5);
    };
    const rack = {
      loop: () => ({ gain: { set: gain }, rate: { set: rate }, tone: { set: check } }),
      shot: (name: string, shot: { gain?: number; rate?: number; delay?: number } = {}) => {
        shots.push(name);
        gain(shot.gain ?? 1);
        rate(shot.rate ?? 1);
        expect(shot.delay ?? 0).toBeGreaterThanOrEqual(0);
      },
    } as unknown as Rack;
    const voice = VOICES[id](rack);
    for (let t = 0; t < 12; t += DT) {
      const speed = t < 1 ? 0 : Math.min(VEHICLE.maxSpeed, (t - 1) * 6);
      const input: VoiceInput = { speed, throttle: t % 4 < 3 ? 1 : 0, steer: Math.sin(t), surface: 'asphalt', parked: t < 1, doppler: 1, landings: Math.round(t / DT) % 12 ? [] : [0.5], dt: DT };
      voice.update(input);
    }
    expect(loudest).toBeGreaterThan(0.1);
    const before = shots.length;
    voice.bumped?.();
    if (voice.bumped) expect(shots.length).toBeGreaterThan(before);
  });
});

describe('mesin', () => {
  const spec = { idle: 1000, redline: 8000, gears: [0.3, 0.5, 0.75, 1.07] };

  it('naik gigi satu per satu saat ngebut, tidak pernah melewati putaran puncak', () => {
    const engine = new EngineSim(spec);
    const shifts: number[] = [];
    for (let t = 0; t < 12; t += DT) {
      const before = engine.gear;
      engine.update(VEHICLE.maxSpeed * Math.min(1, t / 8), 1, false, DT);
      if (engine.gear !== before) shifts.push(engine.gear);
      expect(engine.rpm).toBeLessThanOrEqual(spec.redline + 1);
    }
    expect(shifts).toEqual([1, 2, 3]);
  });

  it('tidak bolak-balik gigi di kecepatan tetap', () => {
    for (let speed = 2; speed < VEHICLE.maxSpeed; speed += 0.7) {
      const engine = new EngineSim(spec);
      for (let i = 0; i < 120; i++) engine.update(speed, 1, false, DT);
      const { gear } = engine;
      for (let i = 0; i < 120; i++) {
        engine.update(speed, 1, false, DT);
        expect(engine.gear).toBe(gear);
      }
    }
  });

  it('bisa digeber saat menunggu lampu hijau, lalu kembali langsam', () => {
    const engine = new EngineSim(spec);
    for (let i = 0; i < 60; i++) engine.update(0, 1, true, DT);
    expect(engine.level).toBeGreaterThan(0.4);
    for (let i = 0; i < 120; i++) engine.update(0, 0, true, DT);
    expect(engine.rpm).toBeCloseTo(spec.idle, 0);
  });
});

describe('langkah kaki', () => {
  it('setiap tapak berbunyi tepat sekali, berapa pun panjang frame-nya', () => {
    const landings = [Math.PI / 2, -Math.PI / 2];
    for (const stepSize of [0.05, 0.21, 0.9]) {
      let count = 0;
      let phase = 0;
      while (phase < Math.PI * 20) {
        const next = Math.min(Math.PI * 20, phase + stepSize);
        const found = landingsBetween(phase, next, landings);
        for (const at of found) expect(at > 0 && at <= 1).toBe(true);
        count += found.length;
        phase = next;
      }
      expect(count).toBe(20);
    }
  });

  it('diam saat berhenti atau mundur', () => {
    expect(landingsBetween(5, 5, [0])).toEqual([]);
    expect(landingsBetween(7, 5, [0])).toEqual([]);
  });
});

describe('decit ban', () => {
  const contact: Contact = { surface: 'asphalt', speed: 35, slide: 0, brake: 0, scrape: 0, slipstream: 0, exposure: 0, tyres: 1 };

  it('hanya saat mengerem atau tergelincir di permukaan keras', () => {
    expect(squealLevel(contact)).toBe(0);
    expect(squealLevel({ ...contact, brake: 1 })).toBeGreaterThan(0.5);
    expect(squealLevel({ ...contact, slide: 0.9 })).toBeGreaterThan(0.5);
    expect(squealLevel({ ...contact, brake: 1, surface: 'grass' })).toBe(0);
    expect(squealLevel({ ...contact, brake: 1, speed: 3 })).toBe(0);
    expect(squealLevel({ ...contact, brake: 1, tyres: 0 })).toBe(0);
  });
});

describe('jarak', () => {
  it('makin jauh makin pelan, dan nadanya turun saat menjauh', () => {
    expect(loudnessAt(0)).toBe(1);
    expect(loudnessAt(10)).toBeGreaterThan(loudnessAt(30));
    expect(loudnessAt(200)).toBe(0);
    expect(dopplerAt(20)).toBeLessThan(1);
    expect(dopplerAt(-20)).toBeGreaterThan(1);
  });
});
