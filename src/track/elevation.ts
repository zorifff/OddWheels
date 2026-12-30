/** Tinggi jalan (meter) pada jarak tertentu dari garis start (meter). */
export type HeightMark = [at: number, height: number];

/** Peralihan antara datar dan menanjak dilandaikan sepanjang ini (meter), seperti jalan raya sungguhan. */
const EASE = 120;
const EASE_STEPS = 24;

/**
 * Memberi ketinggian pada jalan yang datar.
 * Cukup tulis beberapa tanda, misalnya [400, 0] lalu [1100, 45]: di antaranya jalan menanjak rata.
 * Tanda pertama ada di garis start, dan sesudah tanda terakhir jalan kembali ke tinggi tanda pertama.
 */
export function withHeights(points: [number, number, number][], marks: HeightMark[]): [number, number, number][] {
  const n = points.length;
  const at: number[] = [0];
  points.forEach(([x, , z], i) => {
    const [nextX, , nextZ] = points[(i + 1) % n];
    at.push(at[i] + Math.hypot(nextX - x, nextZ - z));
  });
  const length = at[n];
  const all: HeightMark[] = [...marks, [length, marks[0][1]]];
  const straight = (distance: number): number => {
    const d = ((distance % length) + length) % length;
    const k = Math.max(1, all.findIndex(([mark]) => mark >= d));
    const [[from, low], [to, high]] = [all[k - 1], all[k]];
    return low + ((high - low) * (d - from)) / (to - from);
  };
  return points.map(([x, , z], i) => {
    // Rata-rata di sekitarnya mengubah setiap patahan menjadi lengkung yang halus.
    let sum = 0;
    for (let k = 0; k < EASE_STEPS; k++) sum += straight(at[i] + ((k + 0.5) / EASE_STEPS - 0.5) * EASE);
    return [x, sum / EASE_STEPS, z];
  });
}
