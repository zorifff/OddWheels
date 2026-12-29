import type { Mixer } from './Mixer';

interface Tone {
  frequency: number;
  at: number;
  length: number;
  gain: number;
  type?: OscillatorType;
}

/** Nada bersih untuk tanda-tanda balapan, sengaja berbeda dari suara dunia supaya selalu terdengar jelas. */
function play(mixer: Mixer, tones: Tone[]): void {
  const { context } = mixer;
  for (const { frequency, at, length, gain, type = 'triangle' } of tones) {
    const start = context.currentTime + at;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    const level = context.createGain();
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(gain, start + 0.008);
    level.gain.setValueAtTime(gain, start + length * 0.35);
    level.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(level).connect(mixer.interface);
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
  }
}

const chord = (notes: number[], at: number, length: number, gain: number): Tone[] =>
  notes.map((frequency) => ({ frequency, at, length, gain }));

const [C5, E5, G5, A5, C6, E6, G6] = [523.25, 659.25, 783.99, 880, 1046.5, 1318.5, 1568];

export const jingles = {
  count: (mixer: Mixer) => play(mixer, [{ frequency: C5, at: 0, length: 0.22, gain: 0.4 }, { frequency: C5 * 2, at: 0, length: 0.1, gain: 0.08 }]),
  go: (mixer: Mixer) => play(mixer, [...chord([C6, G5], 0, 0.7, 0.3), { frequency: C6 * 2, at: 0, length: 0.2, gain: 0.07 }]),
  lap: (mixer: Mixer) => play(mixer, [{ frequency: G5, at: 0, length: 0.16, gain: 0.2 }, { frequency: C6, at: 0.12, length: 0.35, gain: 0.2 }]),
  lastLap: (mixer: Mixer) =>
    play(mixer, [0, 0.16, 0.32].map((at, i) => ({ frequency: [C6, C6, E6][i], at, length: i === 2 ? 0.5 : 0.14, gain: 0.22 }))),
  win: (mixer: Mixer) =>
    play(mixer, [
      ...[C5, E5, G5].map((frequency, i) => ({ frequency, at: i * 0.12, length: 0.2, gain: 0.24 })),
      ...chord([C6, E5, G5], 0.36, 0.3, 0.17),
      ...chord([A5, C5 * (4 / 3), C6], 0.62, 0.3, 0.17),
      ...chord([C6, E6, G6, C5], 0.9, 1.5, 0.15),
    ]),
  finish: (mixer: Mixer) => play(mixer, [...chord([G5, E5], 0, 0.28, 0.18), ...chord([C6, G5, E5], 0.24, 1, 0.16)]),
  click: (mixer: Mixer) => play(mixer, [{ frequency: 900, at: 0, length: 0.05, gain: 0.1, type: 'sine' }]),
};
