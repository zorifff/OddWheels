import { CatmullRomCurve3, MathUtils, Vector3 } from 'three';
import type { MapId } from '../i18n';
import { SURFACES, type Surface, type SurfaceName } from '../vehicle/config';
import type { ThemeName } from './themes';

/** Rintangan berbentuk lonjong di atas jalan, misalnya kubangan lumpur. */
export interface Patch {
  surface: SurfaceName;
  /** Letak titik tengahnya, dalam meter dari garis start. */
  at: number;
  length: number;
  /** Jarak titik tengah dari garis tengah jalan. Positif = kanan. */
  lateral: number;
  width: number;
}

/** Ruas jembatan: jalan menyempit dan pagarnya merapat. */
export interface Bridge {
  from: number;
  to: number;
  halfWidth: number;
  /** Jembatan gantung yang bergoyang, lihat BridgeSway. Ruasnya harus lurus. */
  suspended?: boolean;
}

/** Ruas dengan permukaan jalan yang lain dari sisanya. */
export interface Stretch {
  from: number;
  to: number;
  surface: SurfaceName;
}

/** Jalur pintas bercabang yang memotong tikungan: lebih pendek, tapi lebih sempit atau berpermukaan berisiko. */
export interface ShortcutDefinition {
  /** Jarak keluar dari jalan utama dan jarak bergabung kembali (meter, `from < to`). */
  from: number;
  to: number;
  /** Titik perantara di bidang datar: [x, z]. */
  via: [number, number][];
  halfWidth: number;
  surface: SurfaceName;
  shoulderWidth?: number;
}

export interface BuiltShortcut {
  definition: ShortcutDefinition;
  samples: TrackSample[];
  spacing: number;
  length: number;
}

/** Data satu map. Menambah lintasan baru cukup dengan menulis objek seperti ini. */
export interface TrackDefinition {
  /** Namanya ada di kamus, src/i18n. */
  id: MapId;
  theme: ThemeName;
  /** Titik yang dilalui garis tengah jalan: [x, tinggi, z]. */
  points: [number, number, number][];
  roadHalfWidth: number;
  /** Lebar bahu jalan sebelum pagar. */
  shoulderWidth: number;
  /** Jumlah putaran dalam satu balapan. */
  laps: number;
  road: SurfaceName;
  offRoad: SurfaceName;
  stretches?: Stretch[];
  patches?: Patch[];
  bridges?: Bridge[];
  shortcuts?: ShortcutDefinition[];
}

export interface TrackSample {
  position: Vector3;
  /** Arah jalan. */
  tangent: Vector3;
  /** Arah kanan jalan. */
  right: Vector3;
  /** Kelengkungan (1/radius). Positif = belok kanan. */
  curvature: number;
  /** Setengah lebar jalan di titik ini. */
  halfWidth: number;
  /** Jarak pagar dari garis tengah di titik ini. */
  barrier: number;
  /** Kemiringan jalan: naik sekian meter setiap satu meter maju. Negatif = turun. */
  grade: number;
  onBridge: boolean;
}

/** Letak sebuah titik terhadap lintasan. */
export interface TrackProjection {
  index: number;
  /** Jarak dari garis start menyusuri lintasan (meter). */
  distance: number;
  /** Jarak dari garis tengah. Positif = sisi kanan. */
  lateral: number;
  height: number;
  /** Arah jalan di titik ini, dalam bidang datar. */
  tangentX: number;
  tangentZ: number;
  halfWidth: number;
  barrier: number;
  /** Kemiringan searah jalan, lihat TrackSample. */
  grade: number;
  /** Nomor jalur pintas bila kendaraan sedang berada di dalam shortcut. */
  shortcut?: number;
}

/** Kemiringan yang dirasakan kendaraan dengan arah hadap tertentu: ke depan, dan ke sisi kirinya. */
export function slopeAt({ grade, tangentX, tangentZ }: TrackProjection, heading: number): { ahead: number; left: number } {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return { ahead: grade * (sin * tangentX + cos * tangentZ), left: grade * (cos * tangentX - sin * tangentZ) };
}

const SAMPLE_SPACING = 2;
const SEARCH_WINDOW = 12;
/** Jarak penyempitan jalan sebelum dan sesudah jembatan. */
const BRIDGE_TAPER = 30;
const BRIDGE_SHOULDER = 0.8;

/**
 * Lintasan tertutup dari kurva Catmull-Rom.
 * Kurva dipecah menjadi titik sampel setiap ~2 meter. Jalan, pagar, tabrakan,
 * dan jalur bot nanti semuanya dihitung dari sampel yang sama.
 */
export class Track {
  readonly samples: TrackSample[];
  readonly shortcuts: BuiltShortcut[];
  /** Semua sampel jalan utama ditambah sampel jalur pintas, untuk pembatas tanah dan pemandangan. */
  readonly allSamples: TrackSample[];
  readonly length: number;
  readonly spacing: number;

  constructor(readonly definition: TrackDefinition) {
    const curve = new CatmullRomCurve3(
      definition.points.map(([x, y, z]) => new Vector3(x, y, z)),
      true,
      'centripetal',
    );
    curve.arcLengthDivisions = Math.max(4000, definition.points.length * 12);
    this.length = curve.getLength();
    const count = Math.round(this.length / SAMPLE_SPACING);
    this.spacing = this.length / count;

    this.samples = Array.from({ length: count }, (_, i) => {
      const tangent = curve.getTangentAt(i / count);
      return {
        position: curve.getPointAt(i / count),
        tangent,
        right: new Vector3(-tangent.z, 0, tangent.x).normalize(),
        curvature: 0,
        grade: tangent.y / Math.hypot(tangent.x, tangent.z),
        ...this.widthAt(i * this.spacing),
      };
    });

    for (let i = 0; i < count; i++) {
      const a = this.sample(i - 1).tangent;
      const b = this.sample(i + 1).tangent;
      const turn = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z);
      this.samples[i].curvature = turn / (2 * this.spacing);
    }
    // Rata-ratakan dengan tetangganya, supaya batas tikungan tidak berkedip karena pembulatan.
    const raw = this.samples.map((s) => s.curvature);
    this.samples.forEach((s, i) => {
      let sum = 0;
      for (let k = -2; k <= 2; k++) sum += raw[(i + k + count) % count];
      s.curvature = sum / 5;
    });

    this.shortcuts = (definition.shortcuts ?? []).map((sc) => this.buildShortcut(sc));
    this.allSamples = [...this.samples, ...this.shortcuts.flatMap((sc) => sc.samples)];
  }

  private buildShortcut(sc: ShortcutDefinition): BuiltShortcut {
    const startSample = this.sample(Math.round(sc.from / this.spacing));
    const endSample = this.sample(Math.round(sc.to / this.spacing));
    const [fx, fz] = sc.via[0];
    const [lx, lz] = sc.via[sc.via.length - 1];
    const sideFrom = Math.sign((fx - startSample.position.x) * startSample.right.x + (fz - startSample.position.z) * startSample.right.z) || 1;
    const sideTo = Math.sign((lx - endSample.position.x) * endSample.right.x + (lz - endSample.position.z) * endSample.right.z) || sideFrom;

    const p0 = startSample.position.clone().addScaledVector(startSample.right, sideFrom * Math.max(0, startSample.halfWidth - sc.halfWidth));
    const pEnd = endSample.position.clone().addScaledVector(endSample.right, sideTo * Math.max(0, endSample.halfWidth - sc.halfWidth));
    const flatPoints: [number, number][] = [[p0.x, p0.z], ...sc.via, [pEnd.x, pEnd.z]];
    const cumulative = [0];
    for (let i = 1; i < flatPoints.length; i++) {
      cumulative.push(cumulative[i - 1] + Math.hypot(flatPoints[i][0] - flatPoints[i - 1][0], flatPoints[i][1] - flatPoints[i - 1][1]));
    }
    const totalChord = Math.max(1, cumulative[cumulative.length - 1]);
    // Hermite kubik menjaga tinggi dan kemiringan ujung jalur pintas menyatu halus dengan jalan utama.
    const slope0 = startSample.grade * totalChord;
    const slope1 = endSample.grade * totalChord;
    const heightAt = (t: number) => {
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        (2 * t3 - 3 * t2 + 1) * p0.y +
        (t3 - 2 * t2 + t) * slope0 +
        (-2 * t3 + 3 * t2) * pEnd.y +
        (t3 - t2) * slope1
      );
    };
    const control = flatPoints.map(([x, z], i) => new Vector3(x, heightAt(cumulative[i] / totalChord), z));
    const curve = new CatmullRomCurve3(control, false, 'centripetal');
    curve.arcLengthDivisions = Math.max(600, control.length * 40);
    const length = curve.getLength();
    const segments = Math.max(8, Math.round(length / SAMPLE_SPACING));
    const spacing = length / segments;
    const barrier = sc.halfWidth + (sc.shoulderWidth ?? 0.95);

    const samples: TrackSample[] = Array.from({ length: segments + 1 }, (_, i) => {
      const u = i / segments;
      const tangent = curve.getTangentAt(u);
      return {
        position: curve.getPointAt(u),
        tangent,
        right: new Vector3(-tangent.z, 0, tangent.x).normalize(),
        curvature: 0,
        halfWidth: sc.halfWidth,
        barrier,
        grade: tangent.y / Math.max(1e-4, Math.hypot(tangent.x, tangent.z)),
        onBridge: false,
      };
    });
    for (let i = 1; i < segments; i++) {
      const a = samples[i - 1].tangent;
      const b = samples[i + 1].tangent;
      const turn = Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z);
      samples[i].curvature = turn / (2 * spacing);
    }
    return { definition: sc, samples, spacing, length };
  }

  private widthAt(distance: number): Pick<TrackSample, 'halfWidth' | 'barrier' | 'onBridge'> {
    const { roadHalfWidth, shoulderWidth, bridges = [] } = this.definition;
    let halfWidth = roadHalfWidth;
    let barrier = roadHalfWidth + shoulderWidth;
    let onBridge = false;
    for (const bridge of bridges) {
      const outside = Math.max(bridge.from - distance, distance - bridge.to, 0);
      const near = 1 - MathUtils.smoothstep(outside, 0, BRIDGE_TAPER);
      halfWidth = MathUtils.lerp(halfWidth, bridge.halfWidth, near);
      barrier = MathUtils.lerp(barrier, bridge.halfWidth + BRIDGE_SHOULDER, near);
      onBridge ||= outside === 0;
    }
    return { halfWidth, barrier, onBridge };
  }

  /** Setengah lebar rintangan pada jarak tertentu; 0 bila tidak ada di sana. Dipakai juga untuk menggambarnya. */
  patchHalfWidth(patch: Patch, distance: number): number {
    let along = Math.abs(distance - patch.at);
    along = Math.min(along, this.length - along) / (patch.length / 2);
    return along >= 1 ? 0 : (patch.width / 2) * Math.sqrt(1 - along ** 4);
  }

  /** Permukaan yang diinjak pada jarak dan posisi samping tertentu. */
  surfaceAt(distance: number, lateral: number, shortcut?: number): Surface {
    const { definition } = this;
    if (shortcut !== undefined) {
      const sc = this.shortcuts[shortcut]?.definition;
      if (sc) return SURFACES[Math.abs(lateral) > sc.halfWidth ? definition.offRoad : sc.surface];
    }
    const sample = this.sample(Math.round(distance / this.spacing));
    if (Math.abs(lateral) > sample.halfWidth) return SURFACES[sample.onBridge ? 'wood' : definition.offRoad];
    for (const patch of definition.patches ?? []) {
      if (Math.abs(lateral - patch.lateral) < this.patchHalfWidth(patch, distance)) return SURFACES[patch.surface];
    }
    if (sample.onBridge) return SURFACES.wood;
    return SURFACES[definition.stretches?.find(({ from, to }) => distance >= from && distance < to)?.surface ?? definition.road];
  }

  /** Apakah sampel ini bagian dari jembatan gantung. */
  isSuspended(index: number): boolean {
    if (!this.definition.bridges?.some(({ suspended }) => suspended)) return false;
    const n = this.samples.length;
    const i = ((index % n) + n) % n;
    const at = i * this.spacing;
    return this.samples[i].onBridge && this.definition.bridges.some(({ from, to, suspended }) => suspended && at >= from && at <= to);
  }

  /** Mengambil sampel; indeks di luar batas berputar kembali ke awal. */
  sample(index: number): TrackSample {
    const n = this.samples.length;
    return this.samples[((index % n) + n) % n];
  }

  /** Apakah titik (x, z) berada di dalam koridor pagar salah satu jalur pintas. */
  insideShortcut(x: number, z: number, margin = 0): boolean {
    for (let i = 0; i < this.shortcuts.length; i++) {
      const { u, projection } = this.projectShortcut(i, x, z);
      if (u > 0.005 && u < 0.995 && Math.abs(projection.lateral) < projection.barrier + margin) return true;
    }
    return false;
  }

  /** Apakah titik (x, z) berada di dalam koridor pagar jalan utama. */
  insideMain(x: number, z: number, margin = 0): boolean {
    const main = this.projectMain(x, z);
    return Math.abs(main.lateral) < main.barrier + margin;
  }

  private projectShortcut(shortcutIndex: number, x: number, z: number): { u: number; projection: TrackProjection } {
    const sc = this.shortcuts[shortcutIndex];
    const { samples } = sc;
    const segments = samples.length - 1;
    let bestSeg = 0;
    let bestT = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < segments; i++) {
      const a = samples[i].position;
      const b = samples[i + 1].position;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lenSq = Math.max(1e-6, dx * dx + dz * dz);
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / lenSq));
      const dSq = (a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSeg = i;
        bestT = t;
      }
    }
    const a = samples[bestSeg];
    const b = samples[bestSeg + 1];
    const dx = b.position.x - a.position.x;
    const dz = b.position.z - a.position.z;
    const len = Math.max(1e-4, Math.hypot(dx, dz));
    const tangentX = dx / len;
    const tangentZ = dz / len;
    const px = a.position.x + dx * bestT;
    const pz = a.position.z + dz * bestT;
    const u = (bestSeg + bestT) / segments;
    const distance = MathUtils.lerp(sc.definition.from, sc.definition.to, u);
    const n = this.samples.length;
    const index = ((Math.round(distance / this.spacing) % n) + n) % n;
    return {
      u,
      projection: {
        index,
        distance,
        lateral: (x - px) * -tangentZ + (z - pz) * tangentX,
        height: a.position.y + (b.position.y - a.position.y) * bestT,
        tangentX,
        tangentZ,
        halfWidth: MathUtils.lerp(a.halfWidth, b.halfWidth, bestT),
        barrier: MathUtils.lerp(a.barrier, b.barrier, bestT),
        grade: MathUtils.lerp(a.grade, b.grade, bestT),
        shortcut: shortcutIndex,
      },
    };
  }

  /**
   * Mencari titik lintasan terdekat, termasuk jalur pintas bercabang bila kendaraan keluar dari badan jalan utama.
   * Isi `hint` dengan indeks sebelumnya supaya pencarian tetap cepat dan tidak melompat ke ruas jalan lain.
   */
  project(x: number, z: number, hint?: number): TrackProjection {
    const main = this.projectMain(x, z, hint);
    if (this.shortcuts.length === 0 || Math.abs(main.lateral) <= main.halfWidth) return main;

    let chosen = main;
    let bestSigned = Math.abs(main.lateral) - main.barrier;
    for (let i = 0; i < this.shortcuts.length; i++) {
      const { u, projection } = this.projectShortcut(i, x, z);
      if (u <= 0.01 || u >= 0.99) continue;
      const signed = Math.abs(projection.lateral) - projection.barrier;
      if (signed < bestSigned) {
        bestSigned = signed;
        chosen = projection;
      }
    }
    return chosen;
  }

  private projectMain(x: number, z: number, hint?: number): TrackProjection {
    const n = this.samples.length;
    const from = hint === undefined ? 0 : hint - SEARCH_WINDOW;
    const to = hint === undefined ? n - 1 : hint + SEARCH_WINDOW;

    let best = from;
    let bestDistance = Infinity;
    for (let i = from; i <= to; i++) {
      const p = this.sample(i).position;
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }

    // Haluskan: proyeksikan ke ruas di antara dua sampel, bukan ke titiknya saja.
    const nearest = this.sample(best);
    const ahead = (x - nearest.position.x) * nearest.tangent.x + (z - nearest.position.z) * nearest.tangent.z;
    const start = ahead >= 0 ? best : best - 1;
    const a = this.sample(start);
    const b = this.sample(start + 1);
    const dx = b.position.x - a.position.x;
    const dz = b.position.z - a.position.z;
    const lengthSq = dx * dx + dz * dz;
    const t = Math.min(1, Math.max(0, ((x - a.position.x) * dx + (z - a.position.z) * dz) / lengthSq));
    const px = a.position.x + dx * t;
    const pz = a.position.z + dz * t;
    const len = Math.sqrt(lengthSq);
    const tangentX = dx / len;
    const tangentZ = dz / len;

    const index = ((best % n) + n) % n;
    return {
      index,
      distance: ((((start + t) % n) + n) % n) * this.spacing,
      lateral: (x - px) * -tangentZ + (z - pz) * tangentX,
      height: a.position.y + (b.position.y - a.position.y) * t,
      tangentX,
      tangentZ,
      halfWidth: MathUtils.lerp(a.halfWidth, b.halfWidth, t),
      barrier: MathUtils.lerp(a.barrier, b.barrier, t),
      grade: MathUtils.lerp(a.grade, b.grade, t),
    };
  }
}
