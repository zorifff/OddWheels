/** Irama langkah sebuah model: fase gerakan kakinya, dan fase saat setiap kaki menyentuh tanah. */
export interface Gait {
  phase: number;
  landings: number[];
}

const TURN = Math.PI * 2;

/**
 * Kaki yang menapak di antara dua fase. Mengembalikan letaknya di dalam jeda itu (0..1),
 * supaya bunyinya dijadwalkan tepat, bukan dibulatkan ke frame terdekat.
 */
export function landingsBetween(before: number, after: number, landings: number[]): number[] {
  if (after <= before) return [];
  const found: number[] = [];
  for (const landing of landings) {
    for (let at = Math.ceil((before - landing) / TURN) * TURN + landing; at <= after; at += TURN) {
      if (at > before) found.push((at - before) / (after - before));
    }
  }
  return found.sort((a, b) => a - b);
}
