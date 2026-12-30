import type { ThemeName } from '../track/themes';
import { SHORE } from '../track/scenery/shore';
import { Rack, type Loop, type LoopOptions, type Mixer, type Shot } from './Mixer';
import type { SampleName } from './samples';

/** Suara yang terus ada, naik turun perlahan. */
interface Bed {
  sample: SampleName;
  filter?: LoopOptions['filter'];
  gain: number;
  /** Lama satu gelombang (detik) dan dalamnya, 0..1. Angka yang tidak seirama membuatnya tidak terasa berulang. */
  swell?: [period: number, depth: number];
  /** Berubah dengan tempat, misalnya ombak yang makin keras di dekat laut. */
  nearSea?: boolean;
}

/** Suara yang muncul sesekali dari arah acak. */
interface Visitor {
  samples: SampleName[];
  /** Jeda antar kemunculan (detik). */
  every: [min: number, max: number];
  shot: Shot;
}

interface Ambience {
  /** Gema: jalan kota yang diapit gedung jauh lebih bergema dari padang rumput. */
  echo: number;
  beds: Bed[];
  visitors: Visitor[];
}

const BIRDS: SampleName[] = ['bird1', 'bird2', 'bird3'];

export const AMBIENCES: Record<ThemeName, Ambience> = {
  meadow: {
    echo: 0.1,
    beds: [{ sample: 'pink', filter: { type: 'bandpass', frequency: 520, q: 0.6 }, gain: 0.2, swell: [7.3, 0.6] }],
    visitors: [
      { samples: BIRDS, every: [0.8, 3.2], shot: { gain: 0.09, lowpass: 6500 } },
      { samples: ['crow'], every: [14, 30], shot: { gain: 0.05, lowpass: 1800 } },
    ],
  },
  city: {
    echo: 0.42,
    beds: [
      { sample: 'brown', filter: { type: 'lowpass', frequency: 190 }, gain: 0.19, swell: [11.7, 0.35] },
      { sample: 'pink', filter: { type: 'bandpass', frequency: 700, q: 0.5 }, gain: 0.07, swell: [6.1, 0.5] },
      { sample: 'crickets', gain: 0.018 },
    ],
    visitors: [{ samples: ['horn'], every: [7, 18], shot: { gain: 0.05, lowpass: 900 } }],
  },
  beach: {
    echo: 0.05,
    beds: [
      { sample: 'pink', filter: { type: 'lowpass', frequency: 900 }, gain: 0.42, swell: [8.7, 0.85], nearSea: true },
      { sample: 'pink', filter: { type: 'bandpass', frequency: 2100, q: 0.5 }, gain: 0.2, swell: [5.9, 0.95], nearSea: true },
      { sample: 'brown', filter: { type: 'lowpass', frequency: 240 }, gain: 0.26, swell: [13.1, 0.6], nearSea: true },
    ],
    visitors: [{ samples: ['gull'], every: [3.5, 10], shot: { gain: 0.07, lowpass: 4200 } }],
  },
  swamp: {
    echo: 0.2,
    beds: [
      { sample: 'crickets', gain: 0.085, swell: [9.1, 0.4] },
      { sample: 'brown', filter: { type: 'lowpass', frequency: 300 }, gain: 0.13, swell: [12.3, 0.5] },
    ],
    visitors: [
      { samples: ['frog'], every: [1.2, 4.5], shot: { gain: 0.11, lowpass: 3000 } },
      { samples: ['bullfrog'], every: [3, 9], shot: { gain: 0.16, lowpass: 1500 } },
      { samples: ['bubble'], every: [2.5, 7], shot: { gain: 0.1 } },
    ],
  },
  desert: {
    echo: 0.14,
    beds: [
      { sample: 'pink', filter: { type: 'bandpass', frequency: 460, q: 3.2 }, gain: 0.7, swell: [9.7, 0.8] },
      { sample: 'pink', filter: { type: 'bandpass', frequency: 760, q: 4.5 }, gain: 0.42, swell: [6.3, 0.9] },
    ],
    visitors: [{ samples: ['hawk'], every: [9, 22], shot: { gain: 0.07, lowpass: 3600 } }],
  },
  mountain: {
    echo: 0.3,
    beds: [
      { sample: 'pink', filter: { type: 'bandpass', frequency: 340, q: 1.8 }, gain: 0.5, swell: [10.3, 0.7] },
      { sample: 'pink', filter: { type: 'bandpass', frequency: 980, q: 5 }, gain: 0.34, swell: [7.1, 0.95] },
    ],
    visitors: [{ samples: ['crow'], every: [8, 20], shot: { gain: 0.07, lowpass: 2200 } }],
  },
  cliff: {
    echo: 0.24,
    beds: [
      { sample: 'pink', filter: { type: 'bandpass', frequency: 400, q: 1.4 }, gain: 0.42, swell: [9.1, 0.7] },
      { sample: 'pink', filter: { type: 'bandpass', frequency: 860, q: 4 }, gain: 0.26, swell: [6.7, 0.9] },
    ],
    visitors: [{ samples: ['hawk'], every: [9, 22], shot: { gain: 0.06, lowpass: 3600 } }],
  },
};

/** Suasana satu map: angin, ombak, serangga, dan penghuninya. */
export class AmbienceVoice {
  private rack: Rack;
  private beds: { bed: Bed; loop: Loop }[];
  private visitors: { visitor: Visitor; wait: number }[];
  private time = Math.random() * 100;

  constructor(mixer: Mixer, theme: ThemeName) {
    const { echo, beds, visitors } = AMBIENCES[theme];
    mixer.setEcho(echo);
    this.rack = new Rack(mixer, mixer.nature);
    this.beds = beds.map((bed) => ({ bed, loop: this.rack.loop(bed.sample, { filter: bed.filter }) }));
    this.visitors = visitors.map((visitor) => ({ visitor, wait: visitor.every[0] * Math.random() }));
  }

  /** `x` adalah letak pendengar; laut di map pantai ada di sisi x yang kecil. */
  update(x: number, dt: number): void {
    this.time += dt;
    const sea = 1 / (1 + Math.max(0, x - SHORE) / 90);
    this.beds.forEach(({ bed, loop }, i) => {
      const [period, depth] = bed.swell ?? [1, 0];
      const wave = 0.5 + 0.5 * Math.sin((this.time / period + i * 0.37) * Math.PI * 2);
      loop.gain.set(bed.gain * (1 - depth * (1 - wave ** 1.5)) * (bed.nearSea ? 0.25 + sea * 0.75 : 1), 0.2);
      if (bed.swell && bed.filter) loop.tone.set(bed.filter.frequency * (0.8 + wave * 0.4), 0.2);
    });
    for (const entry of this.visitors) {
      entry.wait -= dt;
      if (entry.wait > 0) continue;
      const { samples, every, shot } = entry.visitor;
      entry.wait = every[0] + Math.random() * (every[1] - every[0]);
      this.rack.shot(samples[Math.floor(Math.random() * samples.length)], {
        ...shot,
        gain: shot.gain! * (0.5 + Math.random() * 0.7),
        rate: 0.92 + Math.random() * 0.16,
        pan: Math.random() * 1.8 - 0.9,
      });
    }
  }

  stop(): void {
    this.rack.stop();
  }
}
