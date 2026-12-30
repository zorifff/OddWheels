import { VEHICLE, type SurfaceName } from '../vehicle/config';
import { EngineSim, type EngineSpec } from './engine';
import type { Rack } from './Mixer';
import { ENGINES, type EngineName, type SampleName } from './samples';
import { SURFACE_SOUNDS } from './surfaces';

/** Yang terdengar dari sebuah kendaraan ditentukan oleh angka-angka ini. */
export interface VoiceInput {
  /** m/s, selalu positif. */
  speed: number;
  throttle: number;
  steer: number;
  surface: SurfaceName;
  /** Menunggu lampu hijau. */
  parked: boolean;
  /** Pengali nada karena mendekat atau menjauh. */
  doppler: number;
  /** Kapan kaki menapak di dalam frame ini, 0..1. */
  landings: number[];
  dt: number;
}

export interface Voice {
  /** Seberapa menggelinding: menentukan suara jalan dan decit ban. */
  tyres: number;
  update(input: VoiceInput): void;
  /** Reaksi khas saat bersenggolan. */
  bumped?(): void;
}

const pace = (speed: number) => Math.min(1, speed / VEHICLE.maxSpeed);
const vary = (amount: number) => 1 + (Math.random() - 0.5) * 2 * amount;
/** Benar rata-rata `perSecond` kali setiap detik. */
const chance = (perSecond: number, dt: number) => Math.random() < perSecond * dt;

// Kendaraan bermesin

interface EngineTone {
  name: EngineName;
  sample: SampleName;
  spec: EngineSpec;
  gain: number;
  /** Batas nada tinggi saat langsam dan saat digas penuh pada putaran puncak (Hz). */
  tone: [number, number];
  /** Letupan knalpot per detik saat gas dilepas. */
  pops: number;
}

function motorized(rack: Rack, { name, sample, spec, gain, tone, pops }: EngineTone): Voice {
  const sim = new EngineSim(spec);
  const loop = rack.loop(sample, { filter: { type: 'lowpass', frequency: tone[0], q: 0.9 } });
  return {
    tyres: 1,
    update({ speed, throttle, parked, doppler, dt }) {
      sim.update(speed, throttle, parked, dt);
      const { level, load } = sim;
      loop.rate.set((sim.rpm / ENGINES[name].rpm) * doppler, 0.02);
      loop.gain.set(gain * (0.42 + level * 0.28 + load * 0.4), 0.03);
      loop.tone.set(tone[0] + (tone[1] - tone[0]) * (level * 0.45 + load * 0.55));
      if (load < 0.1 && level > 0.35 && chance(pops, dt)) rack.shot('pop', { gain: 0.16 + level * 0.25, rate: vary(0.2) });
    },
  };
}

const burger = (rack: Rack): Voice => {
  const engine = motorized(rack, {
    name: 'burger', sample: 'engineBurger', gain: 0.72, tone: [420, 2300], pops: 0,
    spec: { idle: 820, redline: 5200, gears: [0.24, 0.46, 0.72, 1.06] },
  });
  // Dagingnya masih di atas wajan.
  const sizzle = rack.loop('sizzle', { filter: { type: 'highpass', frequency: 2600 } });
  return {
    tyres: 1,
    update(input) {
      engine.update(input);
      sizzle.gain.set(0.1 + input.throttle * 0.13, 0.2);
    },
  };
};

const klasik = (rack: Rack): Voice => {
  const engine = motorized(rack, {
    name: 'klasik', sample: 'engineKlasik', gain: 0.82, tone: [700, 2600], pops: 1.6,
    spec: { idle: 330, redline: 1500, gears: [0.36, 1.08] },
  });
  return { ...engine, tyres: 0.7 };
};

const motor = (rack: Rack): Voice => {
  const engine = motorized(rack, {
    name: 'motor', sample: 'engineMotor', gain: 0.68, tone: [600, 4200], pops: 3,
    spec: { idle: 1350, redline: 9200, gears: [0.24, 0.38, 0.53, 0.69, 0.86, 1.07] },
  });
  return { ...engine, tyres: 0.85 };
};

const sport = (rack: Rack): Voice =>
  motorized(rack, {
    name: 'sport', sample: 'engineSport', gain: 0.66, tone: [650, 5200], pops: 5,
    spec: { idle: 1050, redline: 8600, gears: [0.26, 0.4, 0.55, 0.71, 0.88, 1.07] },
  });

/** Lagu truk es krim, ciptaan sendiri. Angkanya jarak dari nada dasar dalam setengah nada; null berarti diam. */
const TUNE = [
  7, 4, 7, 12, null, 7, 9, 5, 9, 14, null, 12,
  11, 7, 11, 14, 12, 11, 12, 7, 4, 0, null, null,
  5, 9, 12, 9, 12, 17, 16, 12, 7, 4, 7, 12,
  14, 11, 7, 11, 9, 11, 12, null, 7, 12, null, null,
];
const NOTE_LENGTH = 0.165;
/** Jeda sebelum lagunya diulang (detik), supaya tidak membosankan. */
const TUNE_REST = 7;

const eskrim = (rack: Rack): Voice => {
  const engine = motorized(rack, {
    name: 'eskrim', sample: 'engineEskrim', gain: 0.58, tone: [480, 2500], pops: 0,
    spec: { idle: 760, redline: 4600, gears: [0.26, 0.5, 0.76, 1.07] },
  });
  const chime = (steps: number, gain: number, doppler: number, delay = 0) => rack.shot('chime', { gain, rate: 2 ** (steps / 12) * doppler, delay });
  let note = 0;
  let wait = 0.05;
  return {
    tyres: 0.9,
    update(input) {
      engine.update(input);
      const { dt, speed, doppler } = input;
      wait -= dt;
      while (wait <= 0) {
        const steps = TUNE[note];
        // Dibunyikan tepat pada waktunya di dalam frame ini, supaya iramanya tidak tersendat.
        if (steps !== null) chime(steps, note % 3 === 0 ? 0.3 : 0.22, doppler, Math.max(0, wait + dt));
        note = (note + 1) % TUNE.length;
        // Makin ngebut, makin tergesa lagunya.
        wait += NOTE_LENGTH * (1 - pace(speed) * 0.22) + (note === 0 ? TUNE_REST : 0);
      }
    },
    // Kotak musiknya terguncang.
    bumped: () => [1, 6, -3].forEach((steps, i) => chime(steps, 0.24, 1, i * 0.05)),
  };
};

const jip = (rack: Rack): Voice =>
  motorized(rack, {
    name: 'jip', sample: 'engineJip', gain: 0.8, tone: [620, 2400], pops: 0,
    spec: { idle: 640, redline: 2900, gears: [0.2, 0.36, 0.55, 0.79, 1.07] },
  });

const bajaj = (rack: Rack): Voice => {
  const engine = motorized(rack, {
    name: 'bajaj', sample: 'engineBajaj', gain: 0.74, tone: [1100, 3600], pops: 2,
    spec: { idle: 330, redline: 1650, gears: [0.3, 0.6, 1.08] },
  });
  // Klaksonnya cempreng, dan selalu dibunyikan setelah menyenggol, bukan sebelumnya.
  return { ...engine, tyres: 0.6, bumped: () => rack.shot('horn', { gain: 0.3, rate: 1.7, delay: 0.12 }) };
};

const bakmandi = (rack: Rack): Voice => {
  const engine = motorized(rack, {
    name: 'bakmandi', sample: 'engineBakmandi', gain: 0.42, tone: [500, 2100], pops: 0,
    spec: { idle: 1000, redline: 5400, gears: [0.32, 0.64, 1.08] },
  });
  let lastSpeed = 0;
  let calm = 0;
  return {
    tyres: 0.55,
    update(input) {
      engine.update(input);
      const { speed, steer, doppler, dt } = input;
      if (chance(2.2 + pace(speed) * 5, dt)) rack.shot('bubble', { gain: 0.1 + Math.random() * 0.12, rate: (0.8 + Math.random() * 1.1) * doppler });
      // Airnya tumpah sedikit saat direm atau dibelokkan mendadak.
      const jolt = Math.abs(speed - lastSpeed) / dt / 30 + Math.abs(steer) * pace(speed) * 0.6;
      lastSpeed = speed;
      calm -= dt;
      if (jolt < 0.45 || calm > 0) return;
      calm = 0.7 + Math.random() * 0.6;
      rack.shot('splash', { gain: Math.min(0.3, jolt * 0.3), rate: vary(0.2) * 0.9 });
    },
    bumped: () => rack.shot('squeak', { gain: 0.42, rate: vary(0.1) }),
  };
};

const monster = (rack: Rack): Voice =>
  motorized(rack, {
    name: 'monster', sample: 'engineMonster', gain: 0.92, tone: [520, 3000], pops: 4,
    spec: { idle: 560, redline: 4400, gears: [0.34, 0.65, 1.08] },
  });

// Kendaraan tanpa mesin

const kayu = (rack: Rack): Voice => {
  const rumble = rack.loop('brown', { filter: { type: 'bandpass', frequency: 160, q: 0.8 } });
  const knocks = rack.loop('knocks', { filter: { type: 'lowpass', frequency: 1800 } });
  let lastSteer = 0;
  return {
    tyres: 0.15,
    update({ speed, steer, doppler, dt }) {
      const p = pace(speed);
      rumble.gain.set(p ** 0.6 * 0.95);
      rumble.tone.set(110 + p * 170);
      knocks.gain.set(Math.min(1, speed / 6) * (0.55 + p * 0.5));
      knocks.rate.set((0.35 + p * 2.1) * doppler);
      // Rangkanya berderit saat dipaksa berbelok, dan sesekali tanpa sebab.
      const strain = Math.abs(steer - lastSteer) / dt;
      lastSteer = steer;
      if (speed > 3 && chance(0.7 + Math.min(4, strain * 0.6), dt)) rack.shot('creak', { gain: 0.16 + p * 0.16, rate: vary(0.3) });
    },
  };
};

const FOOTSTEPS = {
  hoof: { hard: 'hoofHard', soft: 'hoofSoft', wood: 'hoofWood' },
  shoe: { hard: 'shoeHard', soft: 'shoeSoft', wood: 'shoeWood' },
} as const satisfies Record<string, Record<string, SampleName>>;

function step(rack: Rack, kind: keyof typeof FOOTSTEPS, { surface, landings, speed, dt }: VoiceInput, gain: number): number {
  const { footing } = SURFACE_SOUNDS[surface];
  for (const at of landings) {
    rack.shot(FOOTSTEPS[kind][footing], { gain: gain * (0.55 + pace(speed) * 0.45) * vary(0.18), rate: vary(0.09), delay: at * dt });
  }
  return landings.length;
}

const kuda = (rack: Rack): Voice => {
  let nextSnort = 3 + Math.random() * 6;
  return {
    tyres: 0,
    update(input) {
      step(rack, 'hoof', input, 0.75);
      nextSnort -= input.dt * (input.parked ? 2 : 1);
      if (nextSnort > 0) return;
      nextSnort = 5 + Math.random() * 8;
      rack.shot('snort', { gain: 0.3, rate: vary(0.12) });
    },
    bumped: () => rack.shot('snort', { gain: 0.5, rate: 1.25 }),
  };
};

/** Ketukan penjual bakso: "ting ting ... ting-ting-ting". Angkanya jeda sebelum ketukan berikutnya (detik). */
const TAPS = [0.19, 1.15, 0.19, 0.19, 1.7];

const bakso = (rack: Rack): Voice => {
  const wheel = rack.loop('brown', { filter: { type: 'bandpass', frequency: 240, q: 0.9 } });
  const rattle = rack.loop('knocks', { filter: { type: 'highpass', frequency: 900 } });
  const ting = (gain: number, rate: number, delay = 0) => rack.shot('bowl', { gain, rate, delay });
  let tap = 0;
  let wait = 0.3;
  return {
    tyres: 0.25,
    update(input) {
      step(rack, 'shoe', input, 0.6);
      const { speed, doppler, dt } = input;
      const p = pace(speed);
      wheel.gain.set(p ** 0.7 * 0.7);
      wheel.tone.set(180 + p * 220);
      rattle.gain.set(Math.min(1, speed / 8) * (0.2 + p * 0.3));
      rattle.rate.set((0.6 + p * 1.5) * doppler);
      wait -= dt;
      while (wait <= 0) {
        ting(0.2, (tap % 2 ? 1.06 : 1) * doppler, Math.max(0, wait + dt));
        wait += TAPS[tap];
        tap = (tap + 1) % TAPS.length;
      }
    },
    // Tumpukan mangkuknya beradu.
    bumped: () => [1.2, 0.9, 1.35, 1.05].forEach((rate, i) => ting(0.24, rate * vary(0.04), i * 0.055)),
  };
};

const pelari = (rack: Rack): Voice => {
  let steps = 0;
  return {
    tyres: 0,
    update(input) {
      const landed = step(rack, 'shoe', input, 0.7);
      // Satu napas setiap tiga langkah, makin kencang makin terengah.
      if (Math.floor((steps + landed) / 3) > Math.floor(steps / 3)) {
        const out = Math.floor(steps / 3) % 2 === 0;
        rack.shot('breath', { gain: 0.06 + pace(input.speed) * 0.16, rate: (out ? 0.85 : 1.15) * vary(0.05) });
      }
      steps += landed;
    },
  };
};

const sepeda = (rack: Rack): Voice => {
  const freewheel = rack.loop('freewheel');
  const chain = rack.loop('freewheel', { filter: { type: 'bandpass', frequency: 1500, q: 0.8 } });
  const tyre = rack.loop('pink', { filter: { type: 'bandpass', frequency: 800, q: 0.7 } });
  return {
    tyres: 0.45,
    update({ speed, throttle, doppler }) {
      const p = pace(speed);
      const rolling = Math.min(1, speed / 3);
      // Saat dikayuh rantainya berdesir; saat meluncur roda belakangnya berdetik.
      freewheel.gain.set(rolling * (1 - throttle) * 0.7);
      freewheel.rate.set((0.25 + p * 1.9) * doppler);
      chain.gain.set(rolling * throttle * 0.75);
      chain.rate.set((0.3 + Math.min(1, speed / 30) * 0.8) * doppler);
      tyre.gain.set(p * 0.3);
      tyre.tone.set(600 + p * 900);
    },
    bumped: () => rack.shot('bell', { gain: 0.4 }),
  };
};

const skateboard = (rack: Rack): Voice => {
  const roll = rack.loop('pink', { filter: { type: 'bandpass', frequency: 900, q: 0.9 } });
  const deck = rack.loop('brown', { filter: { type: 'bandpass', frequency: 210, q: 1.1 } });
  const cracks = rack.loop('cracks');
  return {
    tyres: 0.4,
    update({ speed, surface, doppler }) {
      const p = pace(speed);
      // Roda kecilnya hanya bernyanyi di permukaan keras.
      const hard = SURFACE_SOUNDS[surface].footing === 'soft' ? 0.3 : 1;
      roll.gain.set(p ** 0.7 * 0.75 * hard);
      roll.tone.set((650 + p * 1500) * doppler);
      deck.gain.set(p ** 0.7 * 0.7);
      cracks.gain.set(Math.min(1, speed / 5) * 0.65 * hard);
      cracks.rate.set(0.3 + p * 1.6);
    },
  };
};

/** Suara setiap kendaraan, sesuai id di skins.ts. */
export const VOICES: Record<string, (rack: Rack) => Voice> = { burger, kayu, klasik, sport, eskrim, jip, bajaj, bakmandi, bakso, monster, kuda, sepeda, motor, skateboard, pelari };
