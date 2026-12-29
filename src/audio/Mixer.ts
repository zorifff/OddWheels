import { echo, RATE, sample, SAMPLES, type SampleName } from './samples';

/** Satu pengatur suara yang bergeser halus. Perubahan mendadak terdengar sebagai bunyi "tek". */
export class Knob {
  private last: number;

  constructor(
    private context: BaseAudioContext,
    private param: AudioParam,
    value: number,
  ) {
    param.value = value;
    this.last = value;
  }

  set(value: number, glide = 0.04): void {
    // Perubahan yang tak terdengar dilewati, supaya tidak menjadwalkan ratusan perintah per detik.
    if (Math.abs(value - this.last) <= Math.abs(this.last) * 0.004 + 1e-5) return;
    this.last = value;
    this.param.setTargetAtTime(value, this.context.currentTime, glide);
  }
}

/** Sisa ruang di atas suara terkeras, supaya puncaknya tidak pernah pecah di volume 100%. */
const HEADROOM = 0.85;

export interface Shot {
  gain?: number;
  /** Tinggi nada: 1 = asli, 2 = satu oktaf lebih tinggi. */
  rate?: number;
  /** Tunda sekian detik. */
  delay?: number;
  /** -1 kiri .. 1 kanan */
  pan?: number;
  /** Buang nada di atas ini (Hz), supaya terdengar jauh. */
  lowpass?: number;
}

export interface Loop {
  gain: Knob;
  rate: Knob;
  /** Hanya ada kalau diminta dengan `filter`. */
  tone: Knob;
}

export interface LoopOptions {
  filter?: { type: BiquadFilterType; frequency: number; q?: number };
}

/**
 * Meja suara. Jalur `vehicles` dan `nature` bergema dan diredam sendiri-sendiri saat jeda;
 * jalur `interface` untuk tombol dan hitung mundur. Semuanya lewat pembatas supaya tidak pernah pecah.
 */
export class Mixer {
  readonly vehicles: GainNode;
  readonly nature: GainNode;
  readonly vehiclesLevel: Knob;
  readonly natureLevel: Knob;
  readonly interface: GainNode;
  private master: Knob;
  private echoLevel: Knob;
  private buffers = new Map<SampleName, AudioBuffer>();

  constructor(readonly context: BaseAudioContext) {
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.18;
    const master = context.createGain();
    limiter.connect(master).connect(context.destination);
    this.master = new Knob(context, master.gain, 0);

    const world = context.createGain();
    world.connect(limiter);
    this.vehicles = context.createGain();
    this.nature = context.createGain();
    this.interface = context.createGain();
    this.vehicles.connect(world);
    this.nature.connect(world);
    this.interface.connect(limiter);
    this.vehiclesLevel = new Knob(context, this.vehicles.gain, 0);
    this.natureLevel = new Knob(context, this.nature.gain, 0);

    const room = context.createConvolver();
    const impulses = [0, 1].map((channel) => echo(channel, context.sampleRate));
    const impulse = context.createBuffer(2, impulses[0].length, context.sampleRate);
    impulses.forEach((sound, channel) => impulse.getChannelData(channel).set(sound));
    room.buffer = impulse;
    const wet = context.createGain();
    world.connect(room).connect(wet).connect(limiter);
    this.echoLevel = new Knob(context, wet.gain, 0);
  }

  /** 0..1. Dikuadratkan, karena telinga merasakan volume secara tidak lurus. */
  setVolume(volume: number): void {
    this.master.set(volume ** 2 * HEADROOM, 0.03);
  }

  setEcho(level: number): void {
    this.echoLevel.set(level, 0.3);
  }

  /** Menyiapkan semua bahan suara di awal, supaya tidak ada yang tersendat di tengah balapan. */
  prepare(): void {
    for (const name of Object.keys(SAMPLES) as SampleName[]) this.buffer(name);
  }

  buffer(name: SampleName): AudioBuffer {
    let buffer = this.buffers.get(name);
    if (!buffer) {
      const sound = sample(name);
      buffer = this.context.createBuffer(1, sound.length, RATE);
      buffer.getChannelData(0).set(sound);
      this.buffers.set(name, buffer);
    }
    return buffer;
  }

  /** Suara sekali bunyi. */
  shot(name: SampleName, output: AudioNode, { gain = 1, rate = 1, delay = 0, pan, lowpass }: Shot = {}): void {
    const { context } = this;
    const source = context.createBufferSource();
    source.buffer = this.buffer(name);
    source.playbackRate.value = rate;
    const level = context.createGain();
    level.gain.value = gain;
    let last: AudioNode = source.connect(level);
    if (lowpass !== undefined) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      last = last.connect(filter);
    }
    if (pan !== undefined) {
      const panner = context.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      last = last.connect(panner);
    }
    last.connect(output);
    source.start(context.currentTime + delay);
  }
}

/** Kumpulan suara milik satu benda, supaya bisa dimatikan bersama-sama. */
export class Rack {
  readonly output: GainNode;
  private sources: AudioScheduledSourceNode[] = [];

  constructor(
    readonly mixer: Mixer,
    destination: AudioNode,
  ) {
    this.output = mixer.context.createGain();
    this.output.connect(destination);
  }

  /** Suara yang terus berulang, mulai dalam keadaan diam. */
  loop(name: SampleName, { filter }: LoopOptions = {}): Loop {
    const { context } = this.mixer;
    const source = context.createBufferSource();
    source.buffer = this.mixer.buffer(name);
    source.loop = true;
    const gain = context.createGain();
    const biquad = context.createBiquadFilter();
    biquad.type = filter?.type ?? 'allpass';
    biquad.Q.value = filter?.q ?? 0.7;
    if (filter) source.connect(biquad).connect(gain);
    else source.connect(gain);
    gain.connect(this.output);
    // Mulai di titik acak, supaya dua suara yang sama tidak menumpuk persis.
    source.start(0, Math.random() * source.buffer.duration);
    this.sources.push(source);
    return {
      gain: new Knob(context, gain.gain, 0),
      rate: new Knob(context, source.playbackRate, 1),
      tone: new Knob(context, biquad.frequency, filter?.frequency ?? 1000),
    };
  }

  shot(name: SampleName, shot?: Shot): void {
    this.mixer.shot(name, this.output, shot);
  }

  stop(): void {
    const { context } = this.mixer;
    this.output.gain.setTargetAtTime(0, context.currentTime, 0.03);
    const last = this.sources.at(-1);
    for (const source of this.sources) source.stop(context.currentTime + 0.2);
    if (last) last.onended = () => this.output.disconnect();
    else this.output.disconnect();
  }
}
