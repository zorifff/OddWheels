import type { Track } from '../track/Track';

/** Jalur ideal yang diikuti bot, satu nilai untuk setiap sampel lintasan. */
export interface RacingLine {
  /** Jarak dari garis tengah (meter). Positif = kanan. */
  offsets: number[];
  /** Kelengkungan jalur ini (1/radius), selalu positif. */
  curvatures: number[];
  /** Cengkeraman permukaan di jalur ini. */
  grips: number[];
}

/** Jarak aman dari tepi aspal. */
const EDGE_MARGIN = 2;
/** Ruang bersih paling sedikit supaya bot mau melewati sisi sebuah rintangan. */
const MIN_GAP = 2.6;
const GROUP = 5;
const ITERATIONS = 3000;

/** Batas kiri dan kanan yang boleh dilalui di satu titik. Rintangan di satu sisi memersempitnya. */
function boundsAt(track: Track, index: number): [low: number, high: number] {
  const limit = track.sample(index).halfWidth - EDGE_MARGIN;
  let low = -limit;
  let high = limit;
  const distance = index * track.spacing;
  for (const patch of track.definition.patches ?? []) {
    // Diperiksa sedikit sebelum dan sesudahnya, supaya bot sudah bergeser saat sampai.
    const half = Math.max(...[-8, 0, 8].map((shift) => track.patchHalfWidth(patch, distance + shift)));
    if (half === 0) continue;
    const leftEnd = patch.lateral - half - 1.2;
    const rightStart = patch.lateral + half + 1.2;
    if (leftEnd - low >= high - rightStart && leftEnd + limit > MIN_GAP - EDGE_MARGIN) high = Math.min(high, leftEnd);
    else if (limit - rightStart > MIN_GAP - EDGE_MARGIN) low = Math.max(low, rightStart);
  }
  return low <= high ? [low, high] : [(low + high) / 2, (low + high) / 2];
}

/**
 * Mencari jalur "luar-dalam-luar" secara otomatis.
 * Bayangkan bilah lentur yang ditaruh di antara dua tepi jalan: ia akan meluruskan
 * diri sebisanya. Makin lurus jalurnya, makin kencang tikungan bisa dilewati.
 */
export function buildRacingLine(track: Track): RacingLine {
  const n = track.samples.length;
  const count = Math.floor(n / GROUP);
  const knotIndex = Array.from({ length: count }, (_, i) => Math.round((i * n) / count));
  const knots = knotIndex.map((i) => track.sample(i));
  const bounds = knotIndex.map((i) => boundsAt(track, i));
  const offset = new Array<number>(count).fill(0);
  const x = knots.map((k) => k.position.x);
  const z = knots.map((k) => k.position.z);
  const wrap = (i: number) => (i + count) % count;

  for (let pass = 0; pass < ITERATIONS; pass++) {
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = [wrap(i - 2), wrap(i - 1), wrap(i + 1), wrap(i + 2)];
      const bendX = x[a] - 4 * x[b] + 6 * x[i] - 4 * x[c] + x[d];
      const bendZ = z[a] - 4 * z[b] + 6 * z[i] - 4 * z[c] + z[d];
      const { position, right } = knots[i];
      const moved = offset[i] - 0.12 * (bendX * right.x + bendZ * right.z);
      offset[i] = Math.max(bounds[i][0], Math.min(bounds[i][1], moved));
      x[i] = position.x + right.x * offset[i];
      z[i] = position.z + right.z * offset[i];
    }
  }

  // Kembalikan ke kerapatan sampel lintasan dengan peralihan halus (Catmull-Rom).
  const offsets = Array.from({ length: n }, (_, i) => {
    const at = (i * count) / n;
    const k = Math.floor(at);
    const t = at - k;
    const [p0, p1, p2, p3] = [offset[wrap(k - 1)], offset[wrap(k)], offset[wrap(k + 1)], offset[wrap(k + 2)]];
    const value =
      0.5 *
      (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
    const limit = track.sample(i).halfWidth - EDGE_MARGIN;
    return Math.max(-limit, Math.min(limit, value));
  });

  const point = (i: number) => {
    const s = track.sample(i);
    const o = offsets[(i + n) % n];
    return [s.position.x + s.right.x * o, s.position.z + s.right.z * o];
  };
  const curvatures = offsets.map((_, i) => {
    const [ax, az] = point(i - 4);
    const [bx, bz] = point(i);
    const [cx, cz] = point(i + 4);
    const [ux, uz, vx, vz] = [bx - ax, bz - az, cx - bx, cz - bz];
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
    return Math.abs(turn) / ((Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2);
  });
  const grips = offsets.map((offset, i) => track.surfaceAt(i * track.spacing, offset).grip);
  return { offsets, curvatures, grips };
}
