import type { Random } from '../core/random';
import { RACE_MAPS } from '../track/maps';
import type { TrackDefinition } from '../track/Track';
import { drawBotSkins, type Skin } from '../vehicle/skins';
import type { Racer } from './Racer';

/** Poin untuk juara 1 sampai posisi ke-6 di setiap seri kejuaraan. */
export const CUP_POINTS = [10, 8, 6, 4, 2, 1] as const;
const BEST_CUP_KEY = 'gameku.cup.best';

export interface CupEntry {
  readonly skin: Skin;
  readonly isPlayer: boolean;
  points: number;
  wins: number;
  /** Poin yang baru didapat pada seri terakhir. */
  lastEarned: number;
  /** Posisi finis (1..6) pada seri terakhir. */
  lastPlace: number;
}

/**
 * Satu turnamen Piala Kejuaraan (Grand Prix) melintasi rangkaian map balapan
 * melawan 5 lawan tetap dengan akumulasi poin klasemen.
 */
export class CupSession {
  readonly maps: TrackDefinition[];
  readonly entries: CupEntry[];
  readonly botSkins: Skin[];
  round = 0;
  private scored = false;

  constructor(playerSkin: Skin, startMap?: TrackDefinition, random: Random = Math.random) {
    // Urutan map: bila pemain memilih map tertentu, jadikan pembuka lalu ikuti sisanya.
    const ordered = [...RACE_MAPS];
    if (startMap) {
      const idx = ordered.indexOf(startMap);
      if (idx > 0) ordered.unshift(...ordered.splice(idx, 1));
    }
    this.maps = ordered;
    this.botSkins = drawBotSkins(playerSkin, 5, random);
    this.entries = [
      ...this.botSkins.map((skin): CupEntry => ({ skin, isPlayer: false, points: 0, wins: 0, lastEarned: 0, lastPlace: 6 })),
      { skin: playerSkin, isPlayer: true, points: 0, wins: 0, lastEarned: 0, lastPlace: 6 },
    ];
  }

  get currentMap(): TrackDefinition {
    return this.maps[this.round];
  }

  get roundNumber(): number {
    return this.round + 1;
  }

  get totalRounds(): number {
    return this.maps.length;
  }

  get isFinalRound(): boolean {
    return this.round >= this.maps.length - 1;
  }

  /** Mencatat hasil satu seri dari urutan klasemen balapan saat ini. Aman dipanggil sekali per seri. */
  scoreRound(raceOrder: Racer[]): void {
    if (this.scored) return;
    this.scored = true;
    raceOrder.forEach((racer, index) => {
      const entry = this.entries.find((e) => (racer.isPlayer ? e.isPlayer : !e.isPlayer && e.skin.id === racer.id));
      if (!entry) return;
      const earned = CUP_POINTS[index] ?? 0;
      entry.lastPlace = index + 1;
      entry.lastEarned = earned;
      entry.points += earned;
      if (index === 0) entry.wins++;
    });
  }

  /** Membatalkan poin seri ini bila pemain memilih mengulangi seri yang sama sebelum lanjut. */
  revertRound(): void {
    if (!this.scored) return;
    this.scored = false;
    for (const entry of this.entries) {
      entry.points -= entry.lastEarned;
      if (entry.lastPlace === 1) entry.wins = Math.max(0, entry.wins - 1);
      entry.lastEarned = 0;
    }
  }

  /** Pindah ke seri berikutnya. Mengembalikan false bila semua seri sudah selesai (waktunya podium!). */
  nextRound(): boolean {
    if (this.isFinalRound) return false;
    this.round++;
    this.scored = false;
    return true;
  }

  /** Klasemen kumulatif dari poin tertinggi ke terendah. */
  standings(): CupEntry[] {
    return [...this.entries].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return a.lastPlace - b.lastPlace;
    });
  }

  /** Posisi pemain di klasemen keseluruhan saat ini (1..6). */
  playerRank(): number {
    return this.standings().findIndex((e) => e.isPlayer) + 1;
  }
}

export function bestCupPlace(storage: Storage = localStorage): number | null {
  const raw = Number(storage.getItem(BEST_CUP_KEY));
  return Number.isInteger(raw) && raw >= 1 && raw <= 6 ? raw : null;
}

export function submitCupPlace(place: number, storage: Storage = localStorage): number | null {
  const prev = bestCupPlace(storage);
  if (prev === null || place < prev) {
    try {
      storage.setItem(BEST_CUP_KEY, String(place));
    } catch {
      // Abaikan bila penyimpanan penuh.
    }
  }
  return prev;
}
