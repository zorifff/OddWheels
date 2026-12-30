import { seededRandom, type Random } from '../core/random';

/*
 * Semua bahan suara, dihitung dari rumus menjadi deretan angka -1..1.
 * Tidak memakai Web Audio sama sekali, jadi bisa diperiksa di dalam tes otomatis.
 */

export const RATE = 44100;
/** Kekuatan rata-rata (RMS) semua suara yang diputar berulang, supaya volumenya bisa dibandingkan. */
const LOOP_LEVEL = 0.2;
const TAU = Math.PI * 2;

const seconds = (time: number) => Math.round(time * RATE);

// Alat bantu

/** Menjadikan suara bisa diulang tanpa bunyi "tek" di sambungannya: ekornya dilebur ke awal. */
function seamless(long: Float32Array, length: number): Float32Array {
  const loop = long.slice(0, length);
  const fade = long.length - length;
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    loop[i] = long[i] * Math.sqrt(t) + long[length + i] * Math.sqrt(1 - t);
  }
  return loop;
}

function toLevel(sound: Float32Array, level = LOOP_LEVEL): Float32Array {
  let sum = 0;
  for (const value of sound) sum += value * value;
  const gain = level / Math.sqrt(sum / sound.length || 1);
  // tanh melunakkan puncak yang terlalu tinggi.
  return sound.map((value) => Math.tanh(value * gain));
}

function toPeak(sound: Float32Array, peak = 0.9): Float32Array {
  const highest = sound.reduce((max, value) => Math.max(max, Math.abs(value)), 1e-6);
  return sound.map((value) => (value / highest) * peak);
}

/** Suara sekali bunyi. `at` menerima waktu dalam detik. Ujungnya selalu dilembutkan ke nol. */
function once(duration: number, at: (t: number, i: number) => number): Float32Array {
  const length = seconds(duration);
  const sound = new Float32Array(length);
  const tail = seconds(Math.min(0.02, duration / 4));
  for (let i = 0; i < length; i++) sound[i] = at(i / RATE, i) * Math.min(1, (length - 1 - i) / tail, i / 12);
  return toPeak(sound);
}

function loop(duration: number, at: (t: number, i: number) => number): Float32Array {
  const length = seconds(duration);
  const long = new Float32Array(length + seconds(0.25));
  for (let i = 0; i < long.length; i++) long[i] = at(i / RATE, i);
  return toLevel(seamless(long, length));
}

/** Penyaring sederhana satu kutub: membuang nada tinggi. */
function lowpass(frequency: number): (value: number) => number {
  const k = 1 - Math.exp((-TAU * frequency) / RATE);
  let held = 0;
  return (value) => (held += (value - held) * k);
}

/** Penyaring beresonansi: menyisakan nada di sekitar `frequency`, seperti rongga kayu atau mulut. */
function resonator(frequency: number, width: number): (value: number) => number {
  const r = Math.exp((-Math.PI * width) / RATE);
  const a = 2 * r * Math.cos((TAU * frequency) / RATE);
  let [y1, y2] = [0, 0];
  return (value) => {
    const y = value * (1 - r) + a * y1 - r * r * y2;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** Benda keras yang dipukul: beberapa nada yang padam dengan cepat. */
type Partial = [frequency: number, decay: number, level: number];
const struck = (t: number, partials: Partial[]) =>
  partials.reduce((sum, [frequency, decay, level]) => sum + Math.sin(TAU * frequency * t) * Math.exp(-t / decay) * level, 0);

const hiss = (random: Random) => () => random() * 2 - 1;

// Derau

function pinkNoise(random: Random): () => number {
  // Resep Paul Kellet: beberapa penyaring yang dijumlahkan menghasilkan derau yang terdengar alami.
  const b = [0, 0, 0];
  return () => {
    const white = random() * 2 - 1;
    b[0] = 0.99765 * b[0] + white * 0.099046;
    b[1] = 0.963 * b[1] + white * 0.2965164;
    b[2] = 0.57 * b[2] + white * 1.0526913;
    return b[0] + b[1] + b[2] + white * 0.1848;
  };
}

function brownNoise(random: Random): () => number {
  let value = 0;
  return () => (value = (value + (random() * 2 - 1) * 0.02) * 0.996);
}

/** Butiran kecil yang beradu: kerikil, pasir, salju, atau minyak goreng. */
function crackle(density: number, decay: number, dark: number, seed: number): Float32Array {
  const random = seededRandom(seed);
  const filter = lowpass(dark);
  let energy = 0;
  return loop(2.6, () => {
    if (random() < density / RATE) energy = Math.max(energy, random() ** 2.5);
    energy *= Math.exp(-1 / (decay * RATE));
    return filter((random() * 2 - 1) * energy);
  });
}

// Mesin

interface EngineShape {
  /** Putaran mesin saat rekaman diputar dengan kecepatan normal. */
  rpm: number;
  /** Saat setiap silinder meledak, 0..1 di dalam satu siklus (dua putaran). Jarak tak rata membuatnya menggeram. */
  firing: number[];
  /** Nada ruang bakar dan knalpot: [frekuensi, lama padam, keras]. */
  body: Partial[];
  noise: number;
  /** Keras setiap ledakan, urut seperti `firing`. Tanpa ini semuanya sama. */
  accents?: number[];
  /** Ketidakteraturan antar ledakan. Mesin tua lebih besar. */
  rough: number;
}

export const ENGINES = {
  burger: { rpm: 2600, firing: [0, 0.25, 0.5, 0.75], body: [[88, 0.011, 1], [176, 0.008, 0.6], [410, 0.004, 0.35]], noise: 0.22, rough: 0.14 },
  klasik: { rpm: 700, firing: [0, 0.46], body: [[62, 0.034, 1], [128, 0.024, 0.75], [310, 0.012, 0.5], [900, 0.005, 0.22]], noise: 0.4, rough: 0.3 },
  motor: { rpm: 4600, firing: [0, 0.375], body: [[96, 0.0085, 1], [205, 0.006, 0.8], [520, 0.0035, 0.5], [1150, 0.0018, 0.3]], noise: 0.26, rough: 0.1 },
  // Tiga silinder kecil yang rajin.
  eskrim: { rpm: 2300, firing: [0, 0.333, 0.667], body: [[104, 0.013, 1], [222, 0.009, 0.65], [540, 0.004, 0.4]], noise: 0.16, rough: 0.16 },
  // V8 berporos datar: ledakannya rapat dan rata, jadi terdengar melengking, bukan menggeram.
  sport: { rpm: 5200, firing: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], body: [[118, 0.0075, 1], [265, 0.005, 0.85], [610, 0.003, 0.6], [1380, 0.0016, 0.35]], noise: 0.18, rough: 0.09 },
  // Diesel: berat, dengan ketukan keras di setiap ledakan.
  jip: { rpm: 1500, firing: [0, 0.25, 0.5, 0.75], body: [[58, 0.024, 1], [121, 0.016, 0.8], [265, 0.008, 0.5], [1480, 0.0028, 0.3], [2350, 0.0016, 0.18]], noise: 0.42, rough: 0.26 },
  // Satu silinder kecil di dalam kotak kaleng. Ledakan pertamanya paling keras: TROK-tok-tok.
  bajaj: { rpm: 800, firing: [0, 0.36, 0.64], accents: [1.6, 0.8, 0.9], body: [[172, 0.013, 1], [365, 0.009, 0.9], [790, 0.005, 0.55], [1650, 0.0022, 0.25]], noise: 0.3, rough: 0.24 },
  // Mesin pompa air yang mungil.
  bakmandi: { rpm: 3000, firing: [0, 0.5], body: [[150, 0.009, 1], [335, 0.006, 0.7], [760, 0.003, 0.35]], noise: 0.14, rough: 0.12 },
  // V8 besar dengan jarak ledakan tak rata: menggeram, bukan melengking.
  monster: { rpm: 1900, firing: [0, 0.1, 0.25, 0.39, 0.5, 0.6, 0.75, 0.89], accents: [1.4, 0.9, 1, 0.8, 1.3, 0.85, 1, 0.8], body: [[44, 0.026, 1], [93, 0.017, 0.85], [205, 0.009, 0.6], [620, 0.0035, 0.35]], noise: 0.34, rough: 0.2 },
} satisfies Record<string, EngineShape>;

export type EngineName = keyof typeof ENGINES;

/** Dua belas siklus mesin. Setiap ledakan sedikit berbeda, supaya tidak terdengar seperti nada komputer. */
function engine({ rpm, firing, accents, body, noise, rough }: EngineShape): Float32Array {
  const random = seededRandom(rpm);
  const cycles = 12;
  const cycle = 120 / rpm;
  const length = seconds(cycles * cycle);
  const sound = new Float32Array(length);
  for (let c = 0; c < cycles; c++) {
    for (const [k, offset] of firing.entries()) {
      const start = Math.round((c + offset + (random() - 0.5) * rough * 0.03) * cycle * RATE);
      const strength = (1 + (random() - 0.5) * rough * 2) * (accents?.[k] ?? 1);
      const long = seconds(cycle * 0.9);
      for (let i = 0; i < long; i++) {
        const t = i / RATE;
        const burst = struck(t, body) + (random() * 2 - 1) * noise * Math.exp(-t / (cycle * 0.12));
        // Ekor ledakan terakhir dilanjutkan ke awal, jadi ulangannya mulus.
        sound[(start + i + length) % length] += burst * strength * Math.min(1, i / 20);
      }
    }
  }
  return toLevel(sound);
}

/** Ketukan yang berulang teratur, misalnya roda gigi sepeda atau sambungan jalan. */
function ticks(duration: number, times: number[], partials: Partial[], noise: number, seed: number): Float32Array {
  const random = seededRandom(seed);
  const length = seconds(duration);
  const sound = new Float32Array(length);
  for (const time of times) {
    const start = seconds(time * duration);
    const strength = 0.7 + random() * 0.6;
    const pitch = 0.94 + random() * 0.12;
    for (let i = 0; i < Math.min(length, seconds(0.12)); i++) {
      const t = i / RATE;
      sound[(start + i) % length] += (struck(t * pitch, partials) + (random() * 2 - 1) * noise * Math.exp(-t / 0.004)) * strength;
    }
  }
  return toLevel(sound, 0.12);
}

const evenly = (count: number) => Array.from({ length: count }, (_, i) => i / count);

/** Ban yang menjerit: beberapa nada yang bergetar tak menentu, bercampur derau. */
function squeal(): Float32Array {
  const random = seededRandom(51);
  const drift = lowpass(9);
  const rasp = lowpass(2600);
  const phases = [0, 0, 0];
  return loop(2.4, () => {
    const wobble = drift(random() * 2 - 1) * 9;
    let tone = 0;
    [940, 1218, 1905].forEach((frequency, k) => {
      phases[k] += (TAU * frequency * (1 + wobble * (0.05 + k * 0.02))) / RATE;
      tone += Math.sin(phases[k]) / (1 + k * 0.7);
    });
    const grain = rasp(random() * 2 - 1);
    return tone * (0.55 + grain * 1.6) + grain * 0.8;
  });
}

/** Tapak basah: gelembung nada rendah yang naik cepat. */
function squelch(): Float32Array {
  const random = seededRandom(61);
  const wet = resonator(520, 380);
  let [phase, pitch, level] = [0, 200, 0];
  return loop(2.8, () => {
    if (random() < 26 / RATE) [pitch, level] = [130 + random() * 260, 0.4 + random() * 0.6];
    pitch *= 1 + 5.5 / RATE;
    level *= Math.exp(-1 / (0.035 * RATE));
    phase += (TAU * pitch) / RATE;
    return Math.sin(phase) * level + wet(random() * 2 - 1) * (0.4 + level) * 2.2;
  });
}

// Makhluk hidup dan alam

interface Note {
  at: number;
  length: number;
  from: number;
  to: number;
  /** Kekuatan nada kelipatan di atas nada dasarnya; membuat suara lebih serak. */
  overtones?: number;
  /** Getaran keras-lembut per detik. */
  flutter?: number;
}

/** Suara yang tersusun dari nada-nada yang meluncur, seperti kicau burung. */
function call(notes: Note[], breath = 0, seed = 1): Float32Array {
  const random = seededRandom(seed);
  const duration = Math.max(...notes.map(({ at, length }) => at + length)) + 0.05;
  const phases = notes.map(() => 0);
  return once(duration, (t) =>
    notes.reduce((sum, { at, length, from, to, overtones = 0, flutter = 0 }, k) => {
      const progress = (t - at) / length;
      if (progress < 0 || progress > 1) return sum;
      phases[k] += (TAU * (from + (to - from) * progress)) / RATE;
      const envelope = Math.sin(Math.PI * progress ** 0.7) * (flutter ? 0.5 + 0.5 * Math.sin(TAU * flutter * t) : 1);
      const voice = Math.sin(phases[k]) + overtones * (Math.sin(phases[k] * 2) * 0.7 + Math.sin(phases[k] * 3) * 0.5 + Math.sin(phases[k] * 5) * 0.25);
      return sum + envelope * (voice + breath * (random() * 2 - 1));
    }, 0),
  );
}

function songbird(seed: number): Float32Array {
  const random = seededRandom(seed);
  const base = 2600 + random() * 1500;
  let at = 0;
  return call(
    Array.from({ length: 3 + Math.floor(random() * 5) }, () => {
      const note = { at, length: 0.05 + random() * 0.11, from: base * (0.85 + random() * 0.5), to: base * (0.85 + random() * 0.5) };
      at += note.length + 0.02 + random() * 0.07;
      return note;
    }),
  );
}

const repeated = (count: number, gap: number, notes: Note[]): Note[] =>
  Array.from({ length: count }, (_, i) => notes.map((note) => ({ ...note, at: note.at + i * gap }))).flat();

/** Jangkrik: derik tiga denyut yang berulang. */
function crickets(): Float32Array {
  const singers = [
    { pitch: 4300, every: 0.62, start: 0, level: 1 },
    { pitch: 4720, every: 0.62 * 1.25, start: 0.2, level: 0.6 },
    { pitch: 3950, every: 0.31, start: 0.1, level: 0.35 },
  ];
  return loop(3.1, (t) =>
    singers.reduce((sum, { pitch, every, start, level }) => {
      const inside = (t + start) % every;
      const pulse = inside < 0.13 ? Math.max(0, Math.sin(TAU * 23 * inside)) ** 2 : 0;
      return sum + Math.sin(TAU * pitch * t) * pulse * level;
    }, 0),
  );
}

/**
 * Gema ruangan: derau yang padam perlahan. Dipakai oleh ConvolverNode, satu-satunya yang
 * menuntut `rate` sama persis dengan perangkat audio pemain (44100 atau 48000).
 */
export function echo(channel: number, rate: number): Float32Array {
  const random = seededRandom(90 + channel);
  const length = Math.round(1.5 * rate);
  const sound = new Float32Array(length);
  let held = 0;
  for (let i = 0; i < length; i++) {
    const t = i / length;
    // Makin lama makin gelap, karena nada tinggi lebih cepat diserap dinding dan udara.
    held += (random() * 2 - 1 - held) * (0.75 - t * 0.6);
    sound[i] = i < 0.018 * rate ? 0 : held * Math.exp(-t * 6.5);
  }
  return sound;
}

const noisy = (seed: number) => hiss(seededRandom(seed));

export const SAMPLES = {
  // Berulang
  pink: () => {
    const noise = pinkNoise(seededRandom(11));
    return loop(4, noise);
  },
  brown: () => {
    const noise = brownNoise(seededRandom(12));
    return loop(4, noise);
  },
  gravel: () => crackle(900, 0.004, 5200, 13),
  sizzle: () => crackle(420, 0.0022, 9000, 14),
  swish: () => {
    // Helai rumput yang menampar: derau halus yang kerasnya naik turun cepat.
    const random = seededRandom(15);
    const [slow, soft] = [lowpass(22), lowpass(5200)];
    return loop(2.4, () => soft(random() * 2 - 1) * Math.max(0.12, 0.5 + slow(random() * 2 - 1) * 14));
  },
  squelch,
  squeal,
  crickets,
  planks: () => ticks(1, [0, 0.13, 0.25, 0.385, 0.5, 0.63, 0.75, 0.88], [[105, 0.03, 1], [230, 0.018, 0.6], [470, 0.009, 0.3]], 0.25, 16),
  cracks: () => ticks(1.4, [0, 0.055, 0.5, 0.555], [[380, 0.007, 1], [1150, 0.004, 0.7]], 0.8, 17),
  freewheel: () => ticks(0.5, evenly(20), [[3300, 0.0016, 1], [5200, 0.0011, 0.6]], 0.5, 18),
  knocks: () => ticks(0.9, [0, 0.21, 0.27, 0.5, 0.71, 0.78], [[210, 0.02, 1], [540, 0.011, 0.7], [890, 0.006, 0.35]], 0.3, 19),
  engineBurger: () => engine(ENGINES.burger),
  engineKlasik: () => engine(ENGINES.klasik),
  engineMotor: () => engine(ENGINES.motor),
  engineSport: () => engine(ENGINES.sport),
  engineEskrim: () => engine(ENGINES.eskrim),
  engineJip: () => engine(ENGINES.jip),
  engineBajaj: () => engine(ENGINES.bajaj),
  engineBakmandi: () => engine(ENGINES.bakmandi),
  engineMonster: () => engine(ENGINES.monster),

  // Langkah
  hoofHard: () => {
    const noise = noisy(21);
    return once(0.16, (t) => struck(t, [[640, 0.016, 1], [1120, 0.01, 0.8], [1730, 0.006, 0.5], [170, 0.03, 0.7]]) + noise() * 0.7 * Math.exp(-t / 0.004));
  },
  hoofSoft: () => {
    const [noise, filter] = [noisy(22), lowpass(700)];
    return once(0.24, (t) => struck(t, [[74, 0.05, 1], [128, 0.03, 0.6]]) + filter(noise()) * 1.6 * Math.exp(-t / 0.035));
  },
  hoofWood: () => once(0.24, (t) => struck(t, [[150, 0.05, 1], [320, 0.03, 0.9], [690, 0.014, 0.6], [1180, 0.007, 0.3]])),
  shoeHard: () => {
    const [noise, filter] = [noisy(24), lowpass(3200)];
    return once(0.13, (t) => struck(t, [[150, 0.016, 1], [320, 0.008, 0.5]]) + filter(noise()) * 1.4 * Math.exp(-t / 0.012));
  },
  shoeSoft: () => {
    const [noise, filter] = [noisy(25), lowpass(1900)];
    return once(0.2, (t) => struck(t, [[95, 0.03, 0.7]]) + filter(noise()) * 1.8 * Math.exp(-t / 0.045));
  },
  shoeWood: () => once(0.2, (t) => struck(t, [[118, 0.045, 1], [265, 0.022, 0.7], [610, 0.008, 0.3]])),
  splash: () => {
    const [noise, body, bright] = [noisy(27), lowpass(950), lowpass(4200)];
    return once(0.55, (t) => {
      const n = noise();
      return body(n) * 2 * Math.exp(-t / 0.09) + bright(n) * 0.7 * Math.min(1, t / 0.03) * Math.exp(-t / 0.16);
    });
  },

  // Benturan
  clang: () => {
    const noise = noisy(31);
    return once(0.9, (t) => struck(t, [[186, 0.12, 1], [417, 0.16, 0.6], [733, 0.13, 0.45], [1290, 0.09, 0.3], [2140, 0.05, 0.18]]) + noise() * 0.9 * Math.exp(-t / 0.012));
  },
  thunk: () => {
    const [noise, filter] = [noisy(32), lowpass(1500)];
    return once(0.4, (t) => struck(t, [[110, 0.06, 1], [245, 0.035, 0.8], [505, 0.016, 0.45]]) + filter(noise()) * 1.4 * Math.exp(-t / 0.018));
  },
  bump: () => {
    const [noise, filter] = [noisy(33), lowpass(900)];
    return once(0.32, (t) => struck(t, [[82, 0.06, 1], [160, 0.03, 0.6]]) + filter(noise()) * 1.7 * Math.exp(-t / 0.03));
  },
  creak: () => {
    // Kayu yang bergesek tersendat-sendat: deretan hentakan yang makin cepat di dalam rongga kayu.
    const [low, high] = [resonator(610, 90), resonator(1130, 130)];
    let phase = 0;
    return once(0.42, (t) => {
      phase += (48 + 85 * Math.sin((Math.PI * t) / 0.42)) / RATE;
      const pulse = phase >= 1 ? 1 : 0;
      phase %= 1;
      return (low(pulse) + high(pulse) * 0.7) * Math.sin((Math.PI * t) / 0.42);
    });
  },
  pop: () => {
    const [noise, filter] = [noisy(35), lowpass(1700)];
    return once(0.13, (t) => struck(t, [[125, 0.02, 1]]) + filter(noise()) * 2 * Math.exp(-t / 0.014));
  },
  bell: () => {
    const partials: Partial[] = [[2093, 0.3, 1], [4240, 0.18, 0.5], [6350, 0.09, 0.25]];
    return once(0.8, (t) => struck(t, partials) + (t > 0.13 ? struck(t - 0.13, partials) : 0));
  },
  /** Satu gigi kotak musik, nada C6. Nada lain didapat dengan mengubah kecepatan putarnya. */
  chime: () => once(1.1, (t) => struck(t, [[1046.5, 0.3, 1], [2093, 0.16, 0.28], [2884, 0.09, 0.3], [5651, 0.03, 0.16]])),
  /** Sendok yang diketukkan ke mangkuk porselen. */
  bowl: () => once(0.7, (t) => struck(t, [[2380, 0.17, 1], [3910, 0.1, 0.55], [6240, 0.05, 0.4], [8900, 0.02, 0.25]])),
  /** Bebek karet yang terpencet lalu mengembang lagi. */
  squeak: () => call([{ at: 0, length: 0.11, from: 980, to: 1720, overtones: 0.6 }, { at: 0.15, length: 0.14, from: 1500, to: 860, overtones: 0.5 }], 0.12, 39),
  snort: () => {
    const [noise, nose] = [noisy(37), resonator(620, 500)];
    return once(0.55, (t) => nose(noise()) * (0.45 + 0.55 * Math.sin(TAU * 24 * t)) * Math.sin(Math.PI * (t / 0.55) ** 0.6));
  },
  breath: () => {
    const [noise, mouth] = [noisy(38), resonator(1250, 900)];
    return once(0.24, (t) => mouth(noise()) * Math.sin((Math.PI * t) / 0.24));
  },

  // Penghuni map
  bird1: () => songbird(41),
  bird2: () => songbird(42),
  bird3: () => songbird(45),
  gull: () => call(repeated(3, 0.42, [{ at: 0, length: 0.34, from: 1050, to: 1480, overtones: 0.5 }, { at: 0.12, length: 0.24, from: 1500, to: 880, overtones: 0.5 }]), 0.12, 44),
  hawk: () => call([{ at: 0, length: 1.15, from: 2850, to: 1950, overtones: 0.25, flutter: 13 }], 0.3, 45),
  crow: () => call(repeated(3, 0.46, [{ at: 0, length: 0.27, from: 560, to: 470, overtones: 1, flutter: 74 }]), 0.7, 46),
  frog: () => call(repeated(2, 0.34, [{ at: 0, length: 0.24, from: 430, to: 610, overtones: 0.7, flutter: 41 }]), 0.1, 47),
  bullfrog: () => call(repeated(2, 0.62, [{ at: 0, length: 0.46, from: 128, to: 108, overtones: 1, flutter: 27 }]), 0.05, 48),
  bubble: () => call([{ at: 0, length: 0.07, from: 260, to: 620 }, { at: 0.12, length: 0.06, from: 330, to: 790 }, { at: 0.21, length: 0.05, from: 300, to: 700 }]),
  horn: () => call([{ at: 0, length: 0.42, from: 415, to: 415, overtones: 0.8 }, { at: 0, length: 0.42, from: 523, to: 523, overtones: 0.8 }]),
} satisfies Record<string, () => Float32Array>;

export type SampleName = keyof typeof SAMPLES;

const made = new Map<SampleName, Float32Array>();

/** Setiap bahan dihitung sekali saja. */
export function sample(name: SampleName): Float32Array {
  let sound = made.get(name);
  if (!sound) made.set(name, (sound = SAMPLES[name]()));
  return sound;
}

/** Mencicil perhitungan selagi pemain masih di menu, supaya klik pertama tidak tersendat. */
export function warmUp(names = Object.keys(SAMPLES) as SampleName[]): void {
  const [next, ...rest] = names;
  if (!next) return;
  sample(next);
  setTimeout(() => warmUp(rest), 25);
}
