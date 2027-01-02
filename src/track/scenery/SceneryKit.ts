import {
  AdditiveBlending,
  Color,
  DataTexture,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  RGBAFormat,
  Vector3,
  Group,
  type BufferGeometry,
  type Material,
} from 'three';
import { seededRandom, type Random } from '../../core/random';
import { Terrain, type Ground } from '../Terrain';
import type { Theme } from '../themes';
import type { Track, TrackSample } from '../Track';
import { PlantBuilder, plantMaterial, type LeafKind } from './plants';

export interface Placement {
  position: Vector3;
  scale: number;
  spin: number;
}

interface ScatterOptions {
  castShadow?: boolean;
  /** Seberapa beragam terang-gelapnya, 0..1. */
  variation?: number;
  /** Menyala sendiri, tidak terpengaruh cahaya. Untuk jendela dan lampu. */
  glow?: boolean;
  /** Bahan khusus, misalnya air atau dinding gedung. */
  material?: Material;
  /** Hiasan kecil yang boleh disembunyikan pada kualitas ringan. */
  detail?: boolean;
  /** Ukuran petaknya (meter). Untuk benda di kejauhan, petak besar berarti lebih sedikit perintah gambar. */
  cell?: number;
}

const UP = new Vector3(0, 1, 0);
/** Ukuran petak pemandangan (meter). Petak di luar pandangan kamera tidak digambar sama sekali. */
const CELL = 90;
const BUCKET = 32;

/** Alat bantu untuk menata pemandangan di sekitar sebuah lintasan. */
export class SceneryKit {
  readonly group = new Group();
  readonly random: Random;
  readonly center = new Vector3();
  /** Jarak titik lintasan terjauh dari pusat map. */
  readonly reach: number;
  terrain!: Ground;
  /** Batasi tempat benda boleh diletakkan, misalnya tidak di laut. */
  allowed: (x: number, z: number) => boolean = () => true;
  /** Sampel lintasan per petak, supaya mencari jalan terdekat tidak perlu memeriksa semuanya. */
  private buckets = new Map<string, TrackSample[]>();
  private leaves = new Map<LeafKind, Material>();

  constructor(
    readonly track: Track,
    readonly theme: Theme,
  ) {
    this.random = seededRandom(7);
    for (const s of track.samples) {
      this.center.add(s.position);
    }
    for (const s of track.allSamples) {
      const key = `${Math.floor(s.position.x / BUCKET)},${Math.floor(s.position.z / BUCKET)}`;
      const bucket = this.buckets.get(key);
      if (bucket) bucket.push(s);
      else this.buckets.set(key, [s]);
    }
    this.center.divideScalar(track.samples.length);
    this.reach = Math.max(...track.samples.map((s) => s.position.distanceTo(this.center)));
  }

  between(min: number, max: number): number {
    return min + this.random() * (max - min);
  }

  /** Membuat tanah. Dipanggil sebelum menaruh benda, karena tinggi benda mengikutinya. */
  ground(shape?: ConstructorParameters<typeof Terrain>[4]): void {
    this.place(new Terrain(this.track, this.theme, this.center, this.reach, shape));
  }

  /** Memakai tanah buatan sendiri, misalnya yang bertebing. */
  place<T extends Ground>(ground: T): T {
    this.terrain = ground;
    this.group.add(...ground.build());
    return ground;
  }

  /** Jarak terkecil dari sebuah titik ke tepi yang diminta, di seluruh lintasan. */
  private gap(x: number, z: number, edgeOf: (s: TrackSample) => number): number {
    const [cx, cz] = [Math.floor(x / BUCKET), Math.floor(z / BUCKET)];
    let best = Infinity;
    for (let ring = 0; ring < 40; ring++) {
      // Petak berikutnya paling dekat berjarak (ring - 1) petak, dikurangi lebar jalan.
      if (best < (ring - 1) * BUCKET - 18) break;
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dz = -ring; dz <= ring; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          for (const s of this.buckets.get(`${cx + dx},${cz + dz}`) ?? []) {
            best = Math.min(best, Math.hypot(s.position.x - x, s.position.z - z) - edgeOf(s));
          }
        }
      }
    }
    return best;
  }

  /** Jarak bebas dari sebuah titik ke pagar terdekat. Negatif berarti di dalam lintasan. */
  clearance(x: number, z: number): number {
    return this.gap(x, z, (s) => s.barrier);
  }

  /** Titik acak di kedua sisi jalan, `min` sampai `max` meter dari pagar. Makin dekat jalan makin rapat. */
  along(count: number, min: number, max: number, small: number, large: number): Placement[] {
    const spots: Placement[] = [];
    for (let tries = 0; spots.length < count && tries < count * 4; tries++) {
      const s = this.track.sample(Math.floor(this.random() * this.track.samples.length));
      const side = this.random() < 0.5 ? -1 : 1;
      const offset = side * (s.barrier + min + this.random() ** 1.6 * (max - min));
      const x = s.position.x + s.right.x * offset;
      const z = s.position.z + s.right.z * offset;
      if (!this.allowed(x, z) || this.clearance(x, z) < min * 0.95) continue;
      spots.push(this.spot(x, z, small, large));
    }
    return spots;
  }

  /** Menaruh satu benda di atas tanah, dengan ukuran dan putaran acak. */
  spot(x: number, z: number, small: number, large: number): Placement {
    return { position: new Vector3(x, this.terrain.height(x, z), z), scale: this.between(small, large), spin: this.random() * Math.PI * 2 };
  }

  /** Untuk benda lebar di tanah miring: turunkan sampai seluruh alasnya menyentuh tanah. */
  settle(spots: Placement[], radius: number): Placement[] {
    for (const { position, scale } of spots) {
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const reach = radius * scale;
        position.y = Math.min(position.y, this.terrain.height(position.x + Math.cos(angle) * reach, position.z + Math.sin(angle) * reach));
      }
    }
    return spots;
  }

  /** Titik di bahu jalan. Benda yang dekat dan lewat cepat inilah yang memberi rasa kencang. */
  shoulder(perSample: number, small = 0.6, large = 1.4): Placement[] {
    const spots: Placement[] = [];
    for (let i = 0; i < this.track.samples.length * perSample; i++) {
      const s = this.track.sample(Math.floor(this.random() * this.track.samples.length));
      const room = s.barrier - s.halfWidth;
      const offset = (this.random() < 0.5 ? -1 : 1) * (s.halfWidth + 1.2 + this.random() * (room + 6));
      const { x, z } = s.position.clone().addScaledVector(s.right, offset);
      const scale = this.between(small, large);
      if (s.onBridge || room < 3 || !this.allowed(x, z) || this.gap(x, z, (near) => near.halfWidth) < 0.8) continue;
      const y = Math.abs(offset) < s.barrier ? s.position.y - 0.08 : this.terrain.height(x, z);
      spots.push({ position: new Vector3(x, y, z), scale, spin: this.random() * 6 });
    }
    return spots;
  }

  /** Titik melingkari map di kejauhan, untuk bukit dan gunung. */
  horizon(count: number, gap: number, small: number, large: number): Placement[] {
    return Array.from({ length: count }, (_, i): Placement => {
      const angle = (i / count) * Math.PI * 2 + this.random() * 0.15;
      const distance = this.reach + gap + this.random() * 120;
      return {
        position: new Vector3(this.center.x + Math.cos(angle) * distance, -5, this.center.z + Math.sin(angle) * distance),
        scale: this.between(small, large),
        spin: this.random() * 6,
      };
    }).filter(({ position }) => this.allowed(position.x, position.z));
  }

  /** Membagi titik ke beberapa bentuk secara acak, supaya pohon dan batunya tidak kembar semua. */
  variety(shapes: BufferGeometry[], spots: Placement[], options: ScatterOptions = {}): void {
    shapes.forEach((shape, k) => this.scatter(shape, 0xffffff, spots.filter((_, i) => i % shapes.length === k), options));
  }

  /** Seperti `variety`, untuk tanaman berdaun. */
  plants(leaf: LeafKind, designs: ((plant: PlantBuilder) => void)[], spots: Placement[], options: ScatterOptions = {}): void {
    let material = this.leaves.get(leaf);
    if (!material) this.leaves.set(leaf, (material = plantMaterial(leaf)));
    const shapes = designs.map((design, i) => {
      const plant = new PlantBuilder();
      for (let skip = 0; skip < i * 7; skip++) plant.random();
      design(plant);
      return plant.build();
    });
    this.variety(shapes, spots, { variation: 0.3, ...options, material });
  }

  /**
   * Menggambar satu bentuk di banyak tempat sekaligus (instancing).
   * Bentuk dari bakeParts sudah membawa warnanya sendiri; beri `color` putih untuknya.
   */
  scatter(geometry: BufferGeometry, color: number, spots: Placement[], options: ScatterOptions = {}): void {
    if (spots.length === 0) return;
    const vertexColors = geometry.hasAttribute('color');
    const material = options.material ?? (options.glow ? new MeshBasicMaterial({ vertexColors }) : new MeshLambertMaterial({ vertexColors }));
    const cells = new Map<string, Placement[]>();
    const { cell: size = CELL } = options;
    for (const spot of spots) {
      const key = `${Math.floor(spot.position.x / size)},${Math.floor(spot.position.z / size)}`;
      const cell = cells.get(key);
      if (cell) cell.push(spot);
      else cells.set(key, [spot]);
    }

    const matrix = new Matrix4();
    const rotation = new Quaternion();
    const tint = new Color();
    for (const cell of cells.values()) {
      const mesh = new InstancedMesh(geometry, material, cell.length);
      cell.forEach((spot, i) => {
        rotation.setFromAxisAngle(UP, spot.spin);
        matrix.compose(spot.position, rotation, new Vector3().setScalar(spot.scale));
        mesh.setMatrixAt(i, matrix);
        const shade = 1 + (((i * 7919) % 100) / 100 - 0.5) * (options.variation ?? 0);
        mesh.setColorAt(i, tint.setHex(color).multiplyScalar(shade));
      });
      mesh.castShadow = options.castShadow ?? false;
      mesh.receiveShadow = !options.glow && !options.detail;
      mesh.userData.detail = options.detail ?? false;
      this.group.add(mesh);
    }
  }
}

let sharedGlowMap: DataTexture | undefined;

/** Bahan cahaya lembut yang menambah terang apa pun di belakangnya. */
export function glowMaterial(color: number, opacity: number): MeshBasicMaterial {
  if (!sharedGlowMap) {
    const size = 64;
    const data = new Uint8Array(size * size * 4);
    const half = (size - 1) / 2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const r = Math.min(1, Math.hypot(x - half, y - half) / half);
        const alpha = (1 - r) ** 2.2;
        const i = (y * size + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 255;
        data[i + 3] = Math.round(alpha * 255);
      }
    }
    sharedGlowMap = new DataTexture(data, size, size, RGBAFormat);
    sharedGlowMap.magFilter = LinearFilter;
    sharedGlowMap.minFilter = LinearFilter;
    sharedGlowMap.needsUpdate = true;
  }
  return new MeshBasicMaterial({ map: sharedGlowMap, color, opacity, transparent: true, blending: AdditiveBlending, depthWrite: false });
}
