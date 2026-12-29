import { BoxGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/*
 * Bentuk dasar yang halus. Jumlah sisinya mengikuti ukuran benda:
 * bola besar butuh banyak sisi supaya bundar, sedangkan biji wijen tidak.
 */

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)));

let detail = 1;

/** Membuat bentuk dengan sisi lebih sedikit. Untuk pemandangan, yang jumlahnya ratusan dan dilihat dari jauh. */
export function withDetail<T>(factor: number, build: () => T): T {
  const before = detail;
  detail = factor;
  try {
    return build();
  } finally {
    detail = before;
  }
}

/** Kotak dengan tepi membulat. `round` 0..1: 0 = tajam, 1 = sebulat mungkin. */
export function box(width: number, height: number, depth: number, round = 0.4): BufferGeometry {
  const thinnest = Math.min(width, height, depth);
  // Lempengan tipis: bulatannya toh tidak terlihat.
  if (thinnest < 0.045 / detail ** 2 || round === 0) return new BoxGeometry(width, height, depth);
  return new RoundedBoxGeometry(width, height, depth, detail === 1 && thinnest * round > 0.12 ? 4 : 2, (thinnest / 2) * round * 0.98);
}

type SphereExtra = [phiStart?: number, phiLength?: number, thetaStart?: number, thetaLength?: number];

export function ball(radius: number, ...extra: SphereExtra): BufferGeometry {
  const around = clamp((11 + radius * 28) * detail, 7, 44 * detail);
  const [, width = Math.PI * 2, , height = Math.PI] = extra;
  // Potongan bola hanya perlu sisi sebanyak bagiannya.
  const columns = Math.max(2, Math.ceil((around * width) / (Math.PI * 2)));
  return new SphereGeometry(radius, columns, Math.max(4, Math.ceil((around * 0.65 * height) / Math.PI)), ...extra);
}

/** Tabung atau kerucut terpotong. */
export function tube(top: number, bottom: number, height: number, ...extra: [openEnded?: boolean, start?: number, length?: number]): BufferGeometry {
  return new CylinderGeometry(top, bottom, height, clamp((9 + Math.max(top, bottom) * 34) * detail, 5, 44 * detail), 1, ...extra);
}

export function ring(radius: number, thickness: number, arc?: number): BufferGeometry {
  return new TorusGeometry(radius, thickness, clamp(6 + thickness * 60, 7, 14), clamp(16 + radius * 50, 20, 48), arc);
}

/** Cakram tebal dengan tepi membulat, misalnya roti, daging, dan ban. */
export function puck(radius: number, height: number, round = 0.9): BufferGeometry {
  const corner = (height / 2) * round;
  const profile = [new Vector2(0.001, -height / 2)];
  for (let i = 0; i <= 8; i++) {
    const angle = -Math.PI / 2 + (i / 8) * Math.PI;
    const middle = i < 4 ? -height / 2 + corner : i > 4 ? height / 2 - corner : 0;
    profile.push(new Vector2(radius - corner + Math.cos(angle) * corner, middle + Math.sin(angle) * corner));
  }
  profile.push(new Vector2(0.001, height / 2));
  return new LatheGeometry(profile, clamp(14 + radius * 24, 20, 48));
}
