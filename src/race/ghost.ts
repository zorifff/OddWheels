import { Color, Mesh, MeshLambertMaterial, MeshStandardMaterial, type Material } from 'three';
import type { Skin } from '../vehicle/skins';
import type { VehicleModel } from '../vehicle/VehicleModel';
import type { VehicleState } from '../vehicle/VehiclePhysics';

export const GHOST_INTERVAL = 0.1;
export const SECTOR_COUNT = 4;
const KEY_PREFIX = 'gameku.ghost.';

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
}

export interface GhostRun {
  /** Waktu finis total (detik). */
  time: number;
  /** Id kendaraan yang dipakai saat mencetak rekor ini. */
  skinId: string;
  /** Waktu tempuh di setiap batas sektor (25%, 50%, 75%, 100%). */
  splits: number[];
  /** Empat angka per sampel [x, y, z, heading] setiap GHOST_INTERVAL detik. */
  frames: number[];
}

export interface SplitUpdate {
  /** Nomor sektor 1..SECTOR_COUNT. */
  sector: number;
  /** Waktu pemain saat melewati batas sektor ini (detik). */
  time: number;
  /** Selisih terhadap rekor ghost (negatif = lebih cepat, positif = tertinggal), atau null bila belum ada ghost. */
  delta: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Perekam laju pemain selama satu percobaan Time Trial, sekaligus pemeriksa waktu per sektor. */
export class GhostRecorder {
  private frames: number[] = [];
  private splits: number[] = [];
  private nextSampleTime = 0;
  private nextSector = 1;
  private lastTime = 0;
  private lastProgress = 0;

  constructor(
    private distance: number,
    private skinId: string,
    private reference: GhostRun | null = null,
  ) {}

  /** Dipanggil setiap langkah balapan. Mengembalikan info sektor bila pemain baru saja melewati batas sektor. */
  step(time: number, progress: number, state: VehicleState): SplitUpdate | null {
    while (time + 1e-6 >= this.nextSampleTime) {
      this.frames.push(round2(state.x), round2(state.y), round2(state.z), round3(state.heading));
      this.nextSampleTime = round3(this.nextSampleTime + GHOST_INTERVAL);
    }

    let event: SplitUpdate | null = null;
    while (this.nextSector < SECTOR_COUNT) {
      const target = (this.nextSector / SECTOR_COUNT) * this.distance;
      if (progress < target) break;
      const span = progress - this.lastProgress;
      const ratio = span > 1e-6 ? Math.max(0, Math.min(1, (target - this.lastProgress) / span)) : 1;
      const crossTime = round3(this.lastTime + (time - this.lastTime) * ratio);
      const sector = this.nextSector++;
      this.splits.push(crossTime);
      event = {
        sector,
        time: crossTime,
        delta: splitDelta(sector, crossTime, this.reference),
      };
    }
    this.lastTime = time;
    this.lastProgress = progress;
    return event;
  }

  finish(finishTime: number, state: VehicleState): GhostRun {
    this.frames.push(round2(state.x), round2(state.y), round2(state.z), round3(state.heading));
    const exact = round3(finishTime);
    while (this.splits.length < SECTOR_COUNT) this.splits.push(exact);
    this.splits[SECTOR_COUNT - 1] = exact;
    return { time: exact, skinId: this.skinId, splits: [...this.splits], frames: [...this.frames] };
  }
}

/** Selisih waktu di sebuah sektor terhadap ghost: negatif = lebih cepat, positif = lebih lambat. */
export function splitDelta(sector: number, sectorTime: number, ghost: GhostRun | null): number | null {
  const ref = ghost?.splits[sector - 1];
  return ref !== undefined && Number.isFinite(ref) ? sectorTime - ref : null;
}

/** Posisi dan kecepatan bayangan ghost pada detik `time`. */
export function ghostPoseAt(ghost: GhostRun, time: number): GhostPose | null {
  const count = Math.floor(ghost.frames.length / 4);
  if (count === 0 || time > ghost.time + 1.2) return null;
  if (count === 1 || time >= ghost.time) {
    const base = (count - 1) * 4;
    return { x: ghost.frames[base], y: ghost.frames[base + 1], z: ghost.frames[base + 2], heading: ghost.frames[base + 3], speed: 0 };
  }
  const exact = Math.max(0, Math.min(count - 1, time / GHOST_INTERVAL));
  const i0 = Math.floor(exact);
  const i1 = Math.min(count - 1, i0 + 1);
  const t = exact - i0;
  const a = i0 * 4;
  const b = i1 * 4;
  const x = ghost.frames[a] + (ghost.frames[b] - ghost.frames[a]) * t;
  const y = ghost.frames[a + 1] + (ghost.frames[b + 1] - ghost.frames[a + 1]) * t;
  const z = ghost.frames[a + 2] + (ghost.frames[b + 2] - ghost.frames[a + 2]) * t;
  const h0 = ghost.frames[a + 3];
  const turn = Math.atan2(Math.sin(ghost.frames[b + 3] - h0), Math.cos(ghost.frames[b + 3] - h0));
  const speed = i1 > i0 ? Math.hypot(ghost.frames[b] - ghost.frames[a], ghost.frames[b + 2] - ghost.frames[a + 2]) / GHOST_INTERVAL : 0;
  return { x, y, z, heading: h0 + turn * t, speed };
}

function isGhostRun(value: unknown): value is GhostRun {
  if (!value || typeof value !== 'object') return false;
  const run = value as Partial<GhostRun>;
  return (
    typeof run.time === 'number' &&
    Number.isFinite(run.time) &&
    run.time > 0 &&
    typeof run.skinId === 'string' &&
    Array.isArray(run.splits) &&
    Array.isArray(run.frames) &&
    run.frames.length >= 4 &&
    run.frames.length % 4 === 0
  );
}

export function loadGhost(mapId: string, storage: Storage = localStorage): GhostRun | null {
  try {
    const raw = storage.getItem(KEY_PREFIX + mapId);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isGhostRun(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function timeTrialRecordFor(mapId: string, storage: Storage = localStorage): number | null {
  return loadGhost(mapId, storage)?.time ?? null;
}

/** Menyimpan ghost baru bila lebih cepat dari rekor Time Trial sebelumnya. Mengembalikan rekor lama. */
export function submitGhost(mapId: string, run: GhostRun, storage: Storage = localStorage): number | null {
  const previous = loadGhost(mapId, storage);
  if (previous === null || run.time < previous.time) {
    try {
      storage.setItem(KEY_PREFIX + mapId, JSON.stringify(run));
    } catch {
      // Abaikan bila ruang penyimpanan browser penuh.
    }
  }
  return previous?.time ?? null;
}

/** Membuat model kendaraan bayangan transparan kebiruan tanpa bayangan tanah. */
export function createGhostModel(skin: Skin): VehicleModel {
  const model = skin.create();
  const tint = new Color(0x7be0ff);
  const convert = (mat: Material): Material => {
    const copy = mat.clone();
    copy.transparent = true;
    copy.opacity = 0.36;
    copy.depthWrite = false;
    if (copy instanceof MeshStandardMaterial || copy instanceof MeshLambertMaterial) {
      copy.color.lerp(tint, 0.55);
      copy.emissive.setHex(0x1f6b8c);
      copy.emissiveIntensity = 0.55;
    }
    return copy;
  };
  model.root.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.castShadow = false;
    child.receiveShadow = false;
    child.renderOrder = 2;
    child.material = Array.isArray(child.material) ? child.material.map(convert) : convert(child.material);
  });
  return model;
}
