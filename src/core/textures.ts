import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat } from 'three';
import { fbm, noise } from './noise';
import { seededRandom } from './random';

export type GroundKind = 'asphalt' | 'grass' | 'sand' | 'snow' | 'soil' | 'pavement' | 'wood' | 'water' | 'rock' | 'gravel';

export interface GroundTexture {
  /** Terang-gelap permukaan. Warnanya sendiri berasal dari tema map. */
  map: DataTexture;
  normalMap: DataTexture;
  /** Pengali supaya rata-rata teksturnya 1, jadi warna tema tidak ikut menggelap. */
  gain: number;
  /** Lebar satu ubin di dunia (meter). */
  meters: number;
}

const SIZE = 512;

interface Recipe {
  meters: number;
  /** Seberapa menonjol tekstur ini saat terkena cahaya. */
  relief: number;
  /** Mengembalikan [terang, tinggi] di titik u,v (0..1). */
  at: (u: number, v: number, grain: number) => [number, number];
}

const RECIPES: Record<GroundKind, Recipe> = {
  asphalt: {
    meters: 6,
    relief: 1.3,
    at: (u, v, grain) => {
      const stones = noise(u * 170, v * 170, 170);
      const wear = fbm(u * 4, v * 4, 4, 4);
      const crackMask = Math.max(0, fbm(u * 3 + 5, v * 3, 2, 3) - 0.6) * 9;
      const crack = Math.max(0, 1 - Math.abs(fbm(u * 5, v * 5 + 9, 4, 5) - 0.5) * 80) * Math.min(1, crackMask);
      const chip = grain > 0.94 ? 0.22 : 0;
      return [0.52 + stones * 0.16 + (grain - 0.5) * 0.14 + (wear - 0.5) * 0.24 + chip - crack * 0.16, stones * 0.5 + grain * 0.25 - crack * 0.6];
    },
  },
  grass: {
    meters: 7,
    relief: 2.2,
    at: (u, v, grain) => {
      const clumps = fbm(u * 9, v * 9, 4, 9);
      const blades = noise(u * 210, v * 70, 70) * 0.5 + noise(u * 64, v * 200, 64) * 0.5;
      return [0.32 + clumps * 0.4 + (blades - 0.5) * 0.42 + (grain - 0.5) * 0.1, clumps * 0.6 + blades * 0.6];
    },
  },
  sand: {
    meters: 8,
    relief: 1.5,
    at: (u, v, grain) => {
      const warp = fbm(u * 4, v * 4, 3, 4);
      const ripple = Math.sin((v * 22 + warp * 5) * Math.PI * 2) * 0.5 + 0.5;
      const strength = fbm(u * 3 + 7, v * 3, 2, 3);
      return [0.6 + ripple * strength * 0.12 + (warp - 0.5) * 0.12 + (grain - 0.5) * 0.12, ripple * strength * 0.9 + grain * 0.1];
    },
  },
  snow: {
    meters: 11,
    relief: 1.6,
    at: (u, v, grain) => {
      const drift = fbm(u * 5, v * 5, 5, 5);
      return [0.8 + (drift - 0.5) * 0.14 + (grain > 0.985 ? 0.14 : 0), drift * 1.6 + grain * 0.05];
    },
  },
  soil: {
    meters: 6,
    relief: 2.4,
    at: (u, v, grain) => {
      const lumps = fbm(u * 8, v * 8, 5, 8);
      const pebble = Math.max(0, noise(u * 60, v * 60, 60) - 0.72) * 2.4;
      return [0.42 + lumps * 0.4 + pebble * 0.18 + (grain - 0.5) * 0.14, lumps + pebble * 0.5];
    },
  },
  gravel: {
    meters: 4,
    relief: 2.1,
    at: (u, v, grain) => {
      // Batu pecah dua ukuran di atas tanah padat.
      const large = Math.max(0, noise(u * 120, v * 120, 120) - 0.55) * 2;
      const small = Math.max(0, noise(u * 230, v * 230, 230) - 0.4) * 1.6;
      const bed = fbm(u * 6, v * 6, 4, 6);
      return [0.34 + bed * 0.24 + large * 0.3 + small * 0.2 + (grain - 0.5) * 0.2, large * 0.8 + small * 0.6 + bed * 0.5];
    },
  },
  pavement: {
    meters: 4,
    relief: 1.6,
    at: (u, v, grain) => {
      const row = Math.floor(v * 8);
      const across = u * 4 + (row % 2) * 0.5;
      const edge = Math.min((across % 1) * 1, 1 - (across % 1), (v * 8) % 1 / 2, (1 - ((v * 8) % 1)) / 2);
      const joint = edge < 0.022 ? 1 : 0;
      const tone = noise(Math.floor(across % 4) * 3.7, row * 5.3);
      return [0.6 + (tone - 0.5) * 0.2 + (fbm(u * 6, v * 6, 4, 6) - 0.5) * 0.22 + (grain - 0.5) * 0.1 - joint * 0.26, 1 - joint + grain * 0.12];
    },
  },
  wood: {
    meters: 3,
    relief: 1.4,
    at: (u, v, grain) => {
      const fibre = noise(u * 6, v * 120, 6) * 0.6 + noise(u * 14, v * 220, 14) * 0.4;
      return [0.45 + fibre * 0.4 + (grain - 0.5) * 0.08, fibre];
    },
  },
  rock: {
    meters: 13,
    relief: 3.4,
    at: (u, v, grain) => {
      // Lapisan mendatar yang bergelombang, dipotong retakan tegak.
      const warp = fbm(u * 4, v * 4, 4, 4);
      const layers = noise(u * 3, v * 26 + warp * 5, 26) * 0.6 + noise(u * 7, v * 60 + warp * 9, 60) * 0.4;
      const crack = Math.max(0, 1 - Math.abs(fbm(u * 6 + 3, v * 2, 4, 6) - 0.5) * 34);
      const lumps = fbm(u * 10, v * 10, 4, 10);
      return [0.34 + layers * 0.28 + lumps * 0.3 + (grain - 0.5) * 0.1 - crack * 0.24, layers * 0.9 + lumps * 1.1 - crack * 0.9];
    },
  },
  water: {
    meters: 14,
    relief: 5,
    at: (u, v) => {
      const waves = fbm(u * 7, v * 7, 4, 7);
      return [0.8, waves];
    },
  },
};

const made = new Map<GroundKind, GroundTexture>();

function toTexture(data: Uint8Array): DataTexture {
  const texture = new DataTexture(data, SIZE, SIZE, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  // Jalan dilihat dari sudut sangat landai; tanpa ini teksturnya kabur beberapa meter di depan.
  texture.anisotropy = 8;
  texture.colorSpace = NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Tekstur permukaan yang dihitung oleh kode, jadi tidak ada berkas gambar yang perlu diunduh. */
export function groundTexture(kind: GroundKind): GroundTexture {
  const existing = made.get(kind);
  if (existing) return existing;

  const { at, relief, meters } = RECIPES[kind];
  const random = seededRandom(11);
  const light = new Float32Array(SIZE * SIZE);
  const height = new Float32Array(SIZE * SIZE);
  let sum = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const [l, h] = at(x / SIZE, y / SIZE, random());
      light[i] = Math.max(0.02, Math.min(1, l));
      height[i] = h;
      sum += light[i];
    }
  }

  const colors = new Uint8Array(SIZE * SIZE * 4);
  const normals = new Uint8Array(SIZE * SIZE * 4);
  const wrap = (n: number) => (n + SIZE) % SIZE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      colors.fill(light[i] * 255, i * 4, i * 4 + 3);
      colors[i * 4 + 3] = 255;
      const dx = (height[y * SIZE + wrap(x - 1)] - height[y * SIZE + wrap(x + 1)]) * relief;
      const dy = (height[wrap(y - 1) * SIZE + x] - height[wrap(y + 1) * SIZE + x]) * relief;
      const scale = 127.5 / Math.hypot(dx, dy, 1);
      normals[i * 4] = 127.5 + dx * scale;
      normals[i * 4 + 1] = 127.5 + dy * scale;
      normals[i * 4 + 2] = 127.5 + scale;
      normals[i * 4 + 3] = 255;
    }
  }
  const texture = { map: toTexture(colors), normalMap: toTexture(normals), gain: (SIZE * SIZE) / sum, meters };
  made.set(kind, texture);
  return texture;
}
