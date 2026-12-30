import { seededRandom } from './random';

const SIZE = 256;
const random = seededRandom(2024);
const TABLE = Float32Array.from({ length: SIZE * SIZE }, () => random());
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Noise halus 0..1. Dengan `wrap`, polanya berulang setiap `wrap` satuan, jadi bisa dipakai sebagai ubin. */
export function noise(x: number, y: number, wrap = SIZE): number {
  // Dipanggil jutaan kali saat memuat map, jadi ditulis tanpa larik dan fungsi kecil.
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = smooth(x - x0);
  const ty = smooth(y - y0);
  const left = ((x0 % wrap) + wrap) % wrap;
  const right = (((x0 + 1) % wrap) + wrap) % wrap;
  const near = (((y0 % wrap) + wrap) % wrap) * SIZE;
  const far = ((((y0 + 1) % wrap) + wrap) % wrap) * SIZE;
  const a = TABLE[left + near];
  const b = TABLE[left + far];
  const top = a + (TABLE[right + near] - a) * tx;
  const bottom = b + (TABLE[right + far] - b) * tx;
  return top + (bottom - top) * ty;
}

/** Beberapa lapis noise: bentuk besar ditambah rincian yang makin kecil. Hasilnya 0..1. */
export function fbm(x: number, y: number, octaves: number, wrap = SIZE): number {
  let sum = 0;
  let weight = 1;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    const scale = 2 ** i;
    // Digeser per lapis supaya sudut-sudutnya tidak bertumpuk di titik yang sama.
    sum += noise(x * scale + i * 17, y * scale + i * 31, Math.min(SIZE, wrap * scale)) * weight;
    total += weight;
    weight *= 0.5;
  }
  return sum / total;
}
