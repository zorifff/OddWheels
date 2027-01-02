import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, Vector3 } from 'three';
import { fbm, noise } from '../core/noise';
import { groundTexture } from '../core/textures';
import { cliffMaterial, type RockStyle } from './cliffMaterial';
import { groundMaterial } from './groundMaterial';
import type { Ground } from './Terrain';
import type { Theme } from './themes';
import type { Track, TrackSample } from './Track';

/** Petak kasar untuk tempat yang jauh. Di dekat jalan setiap petak dibagi FINE kali, supaya dinding jurangnya tajam. */
const CELL = 9;
const FINE = 4;
/** Tanah dipotong per CHUNK petak, jadi bagian di luar pandangan kamera tidak ikut digambar. */
const CHUNK = 8;
const CHUNK_SIZE = CELL * CHUNK;
/** Potongan kasar digabung per sekian potong ke setiap arah. */
const FAR_BLOCK = 5;
const FINE_REACH = 60;
const ANCHOR_REACH = 200;
const COARSE_ANCHOR_REACH = 440;
const MARGIN = 350;
/** Tanah di bawah jalan. Bahu jalan menutup selisihnya. */
const SINK = 0.46;
/** Jurang mulai jatuh sedekat ini dari pagar, sedangkan tebing mulai naik sedikit lebih jauh. */
const DROP_START = 1.4;
const RISE_START = 3.2;
/** Turun atau naik sekian meter untuk setiap meter ke samping. */
const STEEPNESS = 2;
const MIN_RUN = 12;

interface Chunk {
  x: number;
  z: number;
  /** Jumlah petak di satu sisi, dan ukurannya. */
  cells: number;
  step: number;
  /** Tinggi setiap titik, dengan satu baris tambahan di sekelilingnya untuk menghitung arah cahaya. */
  heights: Float32Array;
}

/**
 * Tanah untuk map berbukit dan berngarai. Di sepanjang jalan tingginya mengikuti jalan,
 * lalu naik atau jatuh dengan curam menuju pemandangan yang ditentukan oleh `land`.
 * Murni pemandangan: fisika tidak memakainya.
 */
export class CliffTerrain implements Ground {
  private chunks: Chunk[] = [];
  private cols: number;
  private rows: number;
  private x0: number;
  private z0: number;
  private road: TrackSample[];
  private mainCount: number;
  private shortcutRanges: [start: number, end: number][];
  /** Empat angka per titik jalan: x, y, z, dan nomor sampelnya. Larik datar, karena dibaca puluhan juta kali. */
  private anchors: Float64Array;
  private farAnchors: Float64Array;

  constructor(
    track: Track,
    private theme: Theme,
    _center: Vector3,
    _reach: number,
    /** Tinggi pemandangan di sebuah titik. `clearance` adalah jaraknya dari pagar terdekat. */
    private land: (x: number, z: number, clearance: number) => number,
    /** Pola warna tanah (misalnya lebatnya hutan atau bayangan punggung bukit pasir), 0..1. */
    private forest: (x: number, z: number) => number,
    private rockStyle?: RockStyle,
  ) {
    let [minX, maxX, minZ, maxZ] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { position: p } of track.samples) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    this.cols = Math.ceil((maxX - minX + MARGIN * 2) / CHUNK_SIZE);
    this.rows = Math.ceil((maxZ - minZ + MARGIN * 2) / CHUNK_SIZE);
    this.x0 = (minX + maxX) / 2 - (this.cols * CHUNK_SIZE) / 2;
    this.z0 = (minZ + maxZ) / 2 - (this.rows * CHUNK_SIZE) / 2;
    // Di bawah jembatan tanahnya bebas, jadi jembatan tidak ikut menarik tanah ke atas.
    this.mainCount = track.samples.length;
    this.shortcutRanges = [];
    const combined = [...track.samples];
    for (const sc of track.shortcuts) {
      const start = combined.length;
      combined.push(...sc.samples);
      this.shortcutRanges.push([start, combined.length - 1]);
    }
    this.road = combined;
    const inShortcutBody = (index: number) =>
      this.shortcutRanges.some(([start, end]) => index >= start + 4 && index <= end - 4);
    this.anchors = Float64Array.from(
      this.road.flatMap(({ position: { x, y, z }, onBridge }, index) => {
        if (onBridge || index % 4 !== 0) return [];
        if (index >= this.mainCount && !inShortcutBody(index)) return [];
        return [x, y, z, index];
      }),
    );
    this.farAnchors = Float64Array.from(
      this.road.flatMap(({ position: { x, y, z }, onBridge }, index) => (index >= this.mainCount || index % 16 || onBridge ? [] : [x, y, z, index])),
    );

    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.cols; column++) {
        const x = this.x0 + column * CHUNK_SIZE;
        const z = this.z0 + row * CHUNK_SIZE;
        const near = this.road.some(({ position: p }) => {
          const [dx, dz] = [p.x - MathUtils.clamp(p.x, x, x + CHUNK_SIZE), p.z - MathUtils.clamp(p.z, z, z + CHUNK_SIZE)];
          return dx * dx + dz * dz < FINE_REACH ** 2;
        });
        const cells = near ? CHUNK * FINE : CHUNK;
        const step = CHUNK_SIZE / cells;
        const size = cells + 3;
        const heights = new Float32Array(size * size);
        // Jalan yang terlalu jauh nyaris tak berbobot, jadi cukup periksa jangkar di sekitarnya.
        const anchors = this.anchorsAround(
          x + CHUNK_SIZE / 2,
          z + CHUNK_SIZE / 2,
          near ? ANCHOR_REACH : COARSE_ANCHOR_REACH,
          near ? this.anchors : this.farAnchors,
        );
        for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) heights[r * size + c] = this.shape(x + (c - 1) * step, z + (r - 1) * step, anchors);
        this.chunks.push({ x, z, cells, step, heights });
      }
    }
    this.stitch();
  }

  private anchorsAround(x: number, z: number, reach: number, fallback: Float64Array): Float64Array {
    const near: number[] = [];
    const limit = reach * reach;
    for (let i = 0; i < this.anchors.length; i += 4) {
      const dx = this.anchors[i] - x;
      const dz = this.anchors[i + 2] - z;
      if (dx * dx + dz * dz < limit) near.push(this.anchors[i], this.anchors[i + 1], this.anchors[i + 2], this.anchors[i + 3]);
    }
    // Di tengah jembatan atau jauh di tepi peta tidak ada jalan yang cukup dekat.
    return near.length ? Float64Array.from(near) : fallback;
  }

  /** Tinggi tanah yang sebenarnya, sebelum dibulatkan ke petak. */
  private shape(x: number, z: number, anchors: Float64Array): number {
    let nearestMain = Infinity;
    let closestMain = 0;
    let weights = 0;
    let roadHeight = 0;
    for (let i = 0; i < anchors.length; i += 4) {
      const dx = anchors[i] - x;
      const dz = anchors[i + 2] - z;
      const squared = dx * dx + dz * dz;
      const idx = anchors[i + 3];
      if (idx < this.mainCount && squared < nearestMain) {
        nearestMain = squared;
        closestMain = idx;
      }
      // Rata-rata tinggi jalan, dengan bobot terbesar pada jalan yang terdekat.
      const far = squared + 40;
      const weight = 1 / (far * far * far);
      weights += weight;
      roadHeight += weight * anchors[i + 1];
    }
    const base = roadHeight / weights - SINK;
    const clearance = this.clearance(x, z, closestMain);

    const wobble = (fbm(x / 13 + 60, z / 13 + 60, 3) - 0.5) * 9 * MathUtils.smoothstep(clearance, 3, 12);
    const wild = this.land(x, z, clearance);
    const rise = wild - base;
    const run = Math.max(MIN_RUN, Math.abs(rise) / STEEPNESS);
    const t = MathUtils.clamp((clearance + wobble - (rise > 0 ? RISE_START : DROP_START)) / run, 0, 1);
    // Curam di dekat jalan, lalu melandai.
    const profile = 1 - (1 - t) ** 1.6;
    // Lapisan batu yang menonjol dan melekuk di sepanjang dinding.
    const wall = MathUtils.smoothstep(Math.abs(rise), 9, 28) * 4 * profile * (1 - profile);
    const layer = (noise((base + rise * profile) / 4.5 + 30, fbm(x / 50, z / 50, 2) * 3) - 0.5) * 5 + (fbm(x / 7 + 90, z / 7 + 90, 2) - 0.5) * 3;
    const height = base + rise * profile + layer * wall;

    // Di tepi peta tanahnya kembali ke hamparan datar di kaki langit.
    const edge = Math.min(x - this.x0, z - this.z0, this.x0 + this.cols * CHUNK_SIZE - x, this.z0 + this.rows * CHUNK_SIZE - z);
    return height * MathUtils.smoothstep(edge, 0, 110);
  }

  /** Jarak ke pagar, dihitung ke garis di antara sampel supaya tepi jurangnya tidak bergerigi. */
  private clearance(x: number, z: number, mainIndex: number): number {
    const n = this.mainCount;
    let best = Infinity;
    for (let k = -6; k <= 6; k++) {
      const { position: a, barrier, onBridge } = this.road[(mainIndex + k + n) % n];
      if (onBridge) continue;
      const b = this.road[(mainIndex + k + 1 + n) % n].position;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.sqrt((a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2) - barrier);
    }
    for (const [start, end] of this.shortcutRanges) {
      for (let i = start; i < end; i++) {
        const { position: a, barrier } = this.road[i];
        const b = this.road[i + 1].position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const t = MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
        best = Math.min(best, Math.sqrt((a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2) - barrier);
      }
    }
    return best;
  }

  /** Titik di tepi petak halus diluruskan ke tetangganya yang kasar, supaya tidak ada celah di antaranya. */
  private stitch(): void {
    const { cols, rows } = this;
    this.chunks.forEach(({ cells, heights }, i) => {
      if (cells === CHUNK) return;
      const [column, row] = [i % cols, Math.floor(i / cols)];
      const size = cells + 3;
      const coarse = (dc: number, dr: number) => {
        const [c, r] = [column + dc, row + dr];
        return c >= 0 && r >= 0 && c < cols && r < rows && this.chunks[r * cols + c].cells === CHUNK;
      };
      const sides: [boolean, (k: number) => number][] = [
        [coarse(-1, 0), (k) => (k + 1) * size + 1],
        [coarse(1, 0), (k) => (k + 1) * size + cells + 1],
        [coarse(0, -1), (k) => size + k + 1],
        [coarse(0, 1), (k) => (cells + 1) * size + k + 1],
      ];
      for (const [needed, at] of sides) {
        if (!needed) continue;
        for (let k = 0; k < cells; k++) {
          const from = k - (k % FINE);
          if (k !== from) heights[at(k)] = MathUtils.lerp(heights[at(from)], heights[at(from + FINE)], (k - from) / FINE);
        }
      }
    });
  }

  /** Tinggi tanah persis seperti yang digambar, supaya pohon dan batu berdiri tepat di atasnya. */
  height(x: number, z: number): number {
    const column = MathUtils.clamp(Math.floor((x - this.x0) / CHUNK_SIZE), 0, this.cols - 1);
    const row = MathUtils.clamp(Math.floor((z - this.z0) / CHUNK_SIZE), 0, this.rows - 1);
    const chunk = this.chunks[row * this.cols + column];
    const { cells, step, heights } = chunk;
    const [u, v] = [(x - chunk.x) / step, (z - chunk.z) / step].map((value) => MathUtils.clamp(value, 0, cells - 0.001));
    const [c, r] = [Math.floor(u), Math.floor(v)];
    const [tx, tz] = [u - c, v - r];
    const at = (dc: number, dr: number) => heights[(r + dr + 1) * (cells + 3) + c + dc + 1];
    return tx + tz <= 1
      ? at(0, 0) + (at(1, 0) - at(0, 0)) * tx + (at(0, 1) - at(0, 0)) * tz
      : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - tx) + (at(1, 0) - at(1, 1)) * (1 - tz);
  }

  /** Curamnya tanah: 0 = datar, 1 = 45 derajat. */
  steepness(x: number, z: number): number {
    const d = 1.5;
    return Math.hypot(this.height(x + d, z) - this.height(x - d, z), this.height(x, z + d) - this.height(x, z - d)) / (d * 2);
  }

  build(): Mesh[] {
    const { theme } = this;
    const material = cliffMaterial(theme, this.rockStyle);
    // Potongan yang jauh digabung, supaya kartu grafis tidak menerima ratusan perintah gambar kecil.
    const blocks = new Map<string, BufferGeometry[]>();
    this.chunks.forEach((chunk, i) => {
      const [column, row] = [i % this.cols, Math.floor(i / this.cols)];
      const size = chunk.cells === CHUNK ? FAR_BLOCK : 2;
      const key = `${size}:${Math.floor(column / size)},${Math.floor(row / size)}`;
      const block = blocks.get(key);
      if (block) block.push(this.chunkGeometry(chunk));
      else blocks.set(key, [this.chunkGeometry(chunk)]);
    });
    const meshes = [...blocks.values()].map((parts) => {
      const mesh = new Mesh(parts.length > 1 ? mergeGeometries(parts) : parts[0], material);
      mesh.receiveShadow = true;
      return mesh;
    });
    return [...meshes, this.horizon()];
  }

  private chunkGeometry({ x: left, z: top, cells, step, heights }: Chunk): BufferGeometry {
    const { theme } = this;
    const { meters } = groundTexture(theme.groundKind);
    const [main, other, shoulder, color] = [theme.ground, theme.groundAlt, theme.shoulder, 0].map((hex) => new Color(hex));
    const size = cells + 3;
    const count = (cells + 1) ** 2;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const colors = new Float32Array(count * 3);
    const indices: number[] = [];
    const normal = new Vector3();
    for (let r = 0; r <= cells; r++) {
      for (let c = 0; c <= cells; c++) {
        const i = r * (cells + 1) + c;
        const here = (r + 1) * size + c + 1;
        const x = left + c * step;
        const z = top + r * step;
        const y = heights[here];
        normal.set(heights[here - 1] - heights[here + 1], step * 2, heights[here - size] - heights[here + size]).normalize();
        // Tepi air berpasir terang.
        color.copy(main).lerp(other, 1 - this.forest(x, z)).lerp(shoulder, 1 - MathUtils.smoothstep(y, -7, -4.6));
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        normal.toArray(normals, i * 3);
        color.toArray(colors, i * 3);
        uvs[i * 2] = x / meters;
        uvs[i * 2 + 1] = z / meters;
        if (r === cells || c === cells) continue;
        const below = i + cells + 1;
        indices.push(i, below, i + 1, i + 1, below, below + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }

  /** Hamparan sampai ke kaki langit, berlubang di tengah supaya tidak menutupi dasar jurang. */
  private horizon(): Mesh {
    const { theme, x0, z0 } = this;
    const [x1, z1] = [x0 + this.cols * CHUNK_SIZE, z0 + this.rows * CHUNK_SIZE];
    const far = 3000;
    const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    const outer = [[x0 - far, z0 - far], [x1 + far, z0 - far], [x1 + far, z1 + far], [x0 - far, z1 + far]];
    const points = [...corners, ...outer];
    const tint = new Color(theme.ground).lerp(new Color(theme.groundAlt), 0.5);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points.flatMap(([x, z]) => [x, 0, z]), 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(points.flatMap(() => [0, 1, 0]), 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(points.flatMap(([x, z]) => [x / 150, z / 150]), 2));
    geometry.setAttribute('color', new Float32BufferAttribute(points.flatMap(() => tint.toArray()), 3));
    geometry.setIndex([0, 1, 2, 3].flatMap((i) => {
      const next = (i + 1) % 4;
      return [i, next, i + 4, next, next + 4, i + 4];
    }));
    return new Mesh(geometry, groundMaterial(theme.groundKind));
  }
}
