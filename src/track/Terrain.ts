import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, PlaneGeometry, Vector3 } from 'three';
import { fbm } from '../core/noise';
import { groundTexture } from '../core/textures';
import { groundMaterial } from './groundMaterial';
import type { Theme } from './themes';
import type { Track } from './Track';

const CELL = 9;
const MARGIN = 340;
/** Tanah berada sedikit di bawah jalan, supaya keduanya tidak berebut tempat. */
const BASE = -0.16;
/** Di map berbukit tanahnya lebih rendah lagi, karena petaknya tidak bisa mengikuti jalan setepat itu. */
const HILLY_SINK = 0.3;
/** Sejauh ini dari pagar, bukit yang dilalui jalan sudah turun kembali ke lembah. */
const SLOPE_START = 5;
const SLOPE_END = 150;

/**
 * Tanah di sekitar lintasan. Setinggi jalan di dalam pagar karena di sanalah kendaraan melaju,
 * lalu bergelombang menjadi bukit di luarnya. Murni pemandangan: fisika tidak memakainya.
 */
export class Terrain {
  private heights: Float32Array;
  private size: number;
  private x0: number;
  private z0: number;
  private clearances: Float32Array;

  constructor(
    track: Track,
    private theme: Theme,
    center: Vector3,
    reach: number,
    /** Bentuk khusus map, misalnya pantai yang menurun ke laut. */
    shape: (x: number, z: number, height: number) => number = (_x, _z, height) => height,
  ) {
    const half = reach + MARGIN;
    this.size = Math.ceil((half * 2) / CELL) + 1;
    this.x0 = center.x - half;
    this.z0 = center.z - half;
    this.heights = new Float32Array(this.size ** 2);
    this.clearances = new Float32Array(this.size ** 2);

    const samples = track.samples.filter((_, i) => i % 4 === 0);
    const hilly = samples.some(({ position }) => position.y !== 0);
    const { hills } = theme;
    for (let row = 0; row < this.size; row++) {
      for (let column = 0; column < this.size; column++) {
        const x = this.x0 + column * CELL;
        const z = this.z0 + row * CELL;
        let nearest = Infinity;
        let weights = 0;
        let roadHeight = 0;
        for (const { position } of samples) {
          const squared = (position.x - x) ** 2 + (position.z - z) ** 2;
          if (squared < nearest) nearest = squared;
          if (!hilly) continue;
          // Rata-rata tinggi jalan, dengan bobot terbesar pada jalan yang terdekat.
          const weight = (squared + 40) ** -3;
          weights += weight;
          roadHeight += weight * position.y;
        }
        const clearance = Math.sqrt(nearest) - samples[0].barrier;
        const edge = Math.min(row, column, this.size - 1 - row, this.size - 1 - column) / 12;
        let bump = fbm(x / hills.scale + 80, z / hills.scale + 80, 4);
        // Punggung tajam seperti bukit pasir yang ditiup angin.
        if (hills.dunes) bump = 1 - Math.abs(bump * 2 - 1) * 1.6;
        const rise = MathUtils.smoothstep(clearance, hills.start, hills.end) * Math.min(1, edge);
        const base = hilly ? BASE - HILLY_SINK + (roadHeight / weights) * (1 - MathUtils.smoothstep(clearance, SLOPE_START, SLOPE_END)) * Math.min(1, edge) : BASE;
        const height = base + Math.max(0, bump - 0.22) * hills.height * 1.35 * rise;
        const i = row * this.size + column;
        this.clearances[i] = clearance;
        this.heights[i] = shape(x, z, height);
      }
    }
  }

  /** Tinggi tanah di sebuah titik, supaya pohon dan batu berdiri tepat di atasnya. */
  height(x: number, z: number): number {
    const column = MathUtils.clamp((x - this.x0) / CELL, 0, this.size - 1.001);
    const row = MathUtils.clamp((z - this.z0) / CELL, 0, this.size - 1.001);
    const [c, r] = [Math.floor(column), Math.floor(row)];
    const [tx, tz] = [column - c, row - r];
    const at = (dc: number, dr: number) => this.heights[(r + dr) * this.size + c + dc];
    // Mengikuti dua segitiga yang sama persis dengan yang digambar.
    return tx + tz <= 1
      ? at(0, 0) + (at(1, 0) - at(0, 0)) * tx + (at(0, 1) - at(0, 0)) * tz
      : at(1, 1) + (at(0, 1) - at(1, 1)) * (1 - tx) + (at(1, 0) - at(1, 1)) * (1 - tz);
  }

  build(): Mesh[] {
    const { theme, size } = this;
    const { meters } = groundTexture(theme.groundKind);
    const count = size * size;
    const positions = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const colors = new Float32Array(count * 3);
    const [main, other, shoulder, color] = [theme.ground, theme.groundAlt, theme.shoulder, 0].map((hex) => new Color(hex));
    for (let i = 0; i < count; i++) {
      const x = this.x0 + (i % size) * CELL;
      const z = this.z0 + Math.floor(i / size) * CELL;
      positions.set([x, this.heights[i], z], i * 3);
      uvs.set([x / meters, z / meters], i * 2);
      const mix = MathUtils.smoothstep(fbm(x / 45 + 60, z / 45 + 60, 3), 0.35, 0.65);
      color.copy(main).lerp(other, mix).lerp(shoulder, 1 - MathUtils.smoothstep(this.clearances[i], 0, 16));
      colors.set([color.r, color.g, color.b], i * 3);
    }
    const indices: number[] = [];
    for (let row = 0; row < size - 1; row++) {
      for (let column = 0; column < size - 1; column++) {
        const a = row * size + column;
        indices.push(a, a + size, a + 1, a + 1, a + size, a + size + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const near = new Mesh(geometry, groundMaterial(theme.groundKind));
    near.receiveShadow = true;

    // Hamparan polos sampai ke kaki langit, sebagian besar tertutup kabut.
    const plane = new PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2);
    const tint = main.clone().lerp(other, 0.5);
    plane.setAttribute('color', new Float32BufferAttribute(Array.from({ length: 4 }, () => tint.toArray()).flat(), 3));
    const uv = plane.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 40);
    const far = new Mesh(plane, groundMaterial(theme.groundKind));
    const middle = (this.size * CELL) / 2;
    // Di bawah titik terendah, supaya tidak menutupi laut.
    far.position.set(this.x0 + middle, this.heights.reduce((low, y) => Math.min(low, y), BASE) - 0.5, this.z0 + middle);
    return [near, far];
  }
}
