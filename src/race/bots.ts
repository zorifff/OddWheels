import type { BotSkill } from './BotDriver';

/**
 * Kemampuan kelima lawan, dari yang tercepat. Disesuaikan lagi oleh difficulty.ts.
 * Kendaraannya diundi terpisah, jadi si tercepat bisa saja naik sepeda.
 */
export const BOT_SKILLS: BotSkill[] = [
  { pace: 0.72, mistakes: 0.05, lane: 0 },
  { pace: 0.7, mistakes: 0.14, lane: 0.6 },
  { pace: 0.62, mistakes: 0.06, lane: -0.6 },
  { pace: 0.56, mistakes: 0.16, lane: 0.8 },
  { pace: 0.47, mistakes: 0.08, lane: -0.8 },
];

/** Dipakai semua kendaraan setelah finis. */
export const COOLDOWN_SKILL: BotSkill = { pace: 0.35, mistakes: 0, lane: 2 };
