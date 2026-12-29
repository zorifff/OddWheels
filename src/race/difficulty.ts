import type { BotSkill } from './BotDriver';

/**
 * Kesulitan hanya mengubah cara bot mengemudi: seberapa berani menikung dan
 * seberapa sering salah. Kecepatan maksimal mereka tetap sama dengan pemain.
 */
export const DIFFICULTIES = {
  mudah: { pace: 0.62, mistakes: 1.6 },
  sedang: { pace: 0.92, mistakes: 1 },
  sulit: { pace: 1.28, mistakes: 0.4 },
} as const;

export type Difficulty = keyof typeof DIFFICULTIES;

export const DEFAULT_DIFFICULTY: Difficulty = 'sedang';

export function isDifficulty(value: string | null): value is Difficulty {
  return value !== null && Object.hasOwn(DIFFICULTIES, value);
}

export function adjustSkill(skill: BotSkill, difficulty: Difficulty): BotSkill {
  const { pace, mistakes } = DIFFICULTIES[difficulty];
  return { ...skill, pace: skill.pace * pace, mistakes: skill.mistakes * mistakes };
}
