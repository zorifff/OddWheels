/** Menghasilkan angka 0..1. Bentuknya sama dengan Math.random. */
export type Random = () => number;

/** Angka acak dengan benih tetap: benih yang sama selalu memberi urutan yang sama. */
export function seededRandom(seed: number): Random {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
