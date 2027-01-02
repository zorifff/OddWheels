import { VEHICLE, type SurfaceName } from '../vehicle/config';
import { Rack, type Loop, type Mixer } from './Mixer';
import type { SampleName } from './samples';

/** Bahan suara gesekan jalan. Setiap permukaan adalah campurannya. */
const LAYERS = ['hum', 'hiss', 'gravel', 'swish', 'squelch', 'planks'] as const;
type Layer = (typeof LAYERS)[number];

/** Bagaimana telapak kaki terdengar. */
export type Footing = 'hard' | 'soft' | 'wood';

interface SurfaceSound {
  mix: Partial<Record<Layer, number>>;
  footing: Footing;
  /** Bunyi sekali saat baru masuk ke permukaan ini. */
  enter?: SampleName;
  /** Ban bisa menjerit di sini. */
  grippy?: boolean;
}

export const SURFACE_SOUNDS: Record<SurfaceName, SurfaceSound> = {
  asphalt: { mix: { hum: 0.5, hiss: 0.28 }, footing: 'hard', grippy: true },
  wood: { mix: { hum: 0.35, planks: 1.1 }, footing: 'wood', enter: 'thunk' },
  dirt: { mix: { hum: 0.55, gravel: 0.5 }, footing: 'soft' },
  gravel: { mix: { hum: 0.4, hiss: 0.12, gravel: 1.05 }, footing: 'soft' },
  sandRoad: { mix: { hum: 0.38, gravel: 0.72, swish: 0.28 }, footing: 'soft' },
  grass: { mix: { hum: 0.45, swish: 0.85 }, footing: 'soft', enter: 'bump' },
  sidewalk: { mix: { hum: 0.4, hiss: 0.2, planks: 0.4 }, footing: 'hard', enter: 'bump', grippy: true },
  sand: { mix: { hum: 0.35, gravel: 0.95 }, footing: 'soft', enter: 'bump' },
  bog: { mix: { hum: 0.4, swish: 0.35, squelch: 0.8 }, footing: 'soft', enter: 'splash' },
  snow: { mix: { hum: 0.35, gravel: 0.75, swish: 0.25 }, footing: 'soft', enter: 'bump' },
  wetSand: { mix: { hum: 0.4, gravel: 0.5, squelch: 0.35 }, footing: 'soft', enter: 'splash' },
  drift: { mix: { hum: 0.45, gravel: 1.15 }, footing: 'soft', enter: 'bump' },
  pebbles: { mix: { hum: 0.68, gravel: 1.35, planks: 0.48 }, footing: 'hard', enter: 'bump' },
  mud: { mix: { hum: 0.45, squelch: 1.1 }, footing: 'soft', enter: 'splash' },
  ice: { mix: { hum: 0.12, hiss: 0.4 }, footing: 'hard' },
};

export interface Contact {
  surface: SurfaceName;
  speed: number;
  /** Tergelincir ke samping, 0..1. */
  slide: number;
  brake: number;
  /** Menggesek pagar, 0..1. */
  scrape: number;
  /** Tarikan angin di belakang lawan, 0..1. */
  slipstream: number;
  /** Terbuka terhadap angin, 0..1. Penuh di jembatan gantung. */
  exposure: number;
  /** Seberapa beroda kendaraannya: ban karet 1, tapal kuda 0. */
  tyres: number;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Seberapa keras ban menjerit, 0..1. Hanya di permukaan keras, saat rem atau belokan dipaksa. */
export function squealLevel({ surface, speed, slide, brake, tyres }: Contact): number {
  if (!SURFACE_SOUNDS[surface].grippy) return 0;
  const pace = clamp((speed - 5) / 14);
  return pace * tyres * Math.max(brake * 0.75, clamp((slide - 0.35) / 0.65));
}

/** Suara jalan, angin, ban, dan pagar milik pemain. Bot tidak memakainya supaya balapan tidak bising. */
export class SurfaceVoice {
  private rack: Rack;
  private layers: Record<Layer, Loop>;
  private wind: Loop;
  private squeal: Loop;
  private rail: Loop;
  private lastSurface?: SurfaceName;

  constructor(
    mixer: Mixer,
    private woodenRail: boolean,
  ) {
    this.rack = new Rack(mixer, mixer.vehicles);
    this.layers = {
      hum: this.rack.loop('brown', { filter: { type: 'lowpass', frequency: 260 } }),
      hiss: this.rack.loop('pink', { filter: { type: 'bandpass', frequency: 1300, q: 0.5 } }),
      gravel: this.rack.loop('gravel'),
      swish: this.rack.loop('swish', { filter: { type: 'highpass', frequency: 700 } }),
      squelch: this.rack.loop('squelch'),
      planks: this.rack.loop('planks'),
    };
    this.wind = this.rack.loop('pink', { filter: { type: 'bandpass', frequency: 420, q: 0.8 } });
    this.squeal = this.rack.loop('squeal', { filter: { type: 'bandpass', frequency: 1250, q: 0.6 } });
    this.rail = this.rack.loop('pink', { filter: { type: 'bandpass', frequency: woodenRail ? 520 : 2400, q: 1.4 } });
  }

  update(contact: Contact): void {
    const { surface, speed, slide, brake, scrape, slipstream, exposure, tyres } = contact;
    const { mix, enter } = SURFACE_SOUNDS[surface];
    const pace = clamp(speed / VEHICLE.maxSpeed);
    // Kaki tidak menggelinding, jadi suara jalannya datang dari langkah.
    const rolling = pace ** 0.8 * (0.25 + tyres * 0.75);
    const effort = 1 + (slide + brake * clamp(speed / 10)) * 0.6;
    for (const layer of LAYERS) this.layers[layer].gain.set((mix[layer] ?? 0) * rolling * effort * 0.62, 0.05);
    this.layers.hum.tone.set(130 + pace * 420);
    this.layers.gravel.rate.set(0.65 + pace * 0.75);
    this.layers.squelch.rate.set(0.7 + pace * 0.9);
    this.layers.swish.rate.set(0.7 + pace * 0.8);
    this.layers.planks.rate.set(0.15 + speed / 9);

    // Di belakang lawan angin menderu lebih keras dan lebih tinggi, jadi tarikannya juga terdengar.
    // Di jembatan angin bertiup dari samping, jadi terdengar juga saat pelan, dan nadanya lebih rendah.
    this.wind.gain.set(pace ** 2.2 * (0.5 + slipstream * 0.55) + exposure * (0.22 + pace * 0.3), exposure ? 0.5 : 0.15);
    this.wind.tone.set(300 + pace * 500 + slipstream * 450 - exposure * 160 * pace, 0.15);
    const squeal = squealLevel(contact);
    this.squeal.gain.set(squeal * 0.4, squeal > 0 ? 0.03 : 0.07);
    this.squeal.rate.set(0.84 + pace * 0.2 + slide * 0.08);
    this.rail.gain.set(scrape * pace ** 0.5 * (this.woodenRail ? 0.9 : 0.6), 0.04);

    if (this.lastSurface && this.lastSurface !== surface && enter && speed > 4) {
      this.rack.shot(enter, { gain: 0.25 + pace * 0.5, rate: 0.9 + Math.random() * 0.2 });
    }
    this.lastSurface = surface;
  }

  /** Menabrak pagar. `force` dalam m/s. */
  hitRail(force: number): void {
    this.rack.shot(this.woodenRail ? 'thunk' : 'clang', { gain: Math.min(0.6, 0.12 + force / 18), rate: 0.88 + Math.random() * 0.24 });
    this.rack.shot('bump', { gain: Math.min(0.7, force / 14) });
  }

  stop(): void {
    this.rack.stop();
  }
}
