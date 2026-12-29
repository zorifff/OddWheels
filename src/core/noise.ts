import { seededRandom } from './random';

const SIZE = 256;
const random = seededRandom(2024);
const TABLE = Float32Array.from({ length: SIZE * SIZE }, () => random());
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Noise halus 0..1. Dengan `wrap`, polanya berulang setiap `wrap` satuan, jadi bisa dipakai sebagai ubin. */
export function noise(x: number, y: number, wrap = SIZE): number {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [tx, ty] = [smooth(x - x0), smooth(y - y0)];
  const at = (cx: number, cy: number) => TABLE[(((cx % wrap) + wrap) % wrap) + (((cy % wrap) + wrap) % wrap) * SIZE];
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
  const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
  return top + (bottom - top) * ty;
}

/** Beberapa lapis noise: bentuk besar ditambah rincian yang makin kecil. Hasilnya 0..1. */
export function fbm(x: number, y: number, octaves: number, wrap = SIZE): number {
  let [sum, weight, total] = [0, 1, 0];
  for (let i = 0; i < octaves; i++) {
    const scale = 2 ** i;
    // Digeser per lapis supaya sudut-sudutnya tidak bertumpuk di titik yang sama.
    sum += noise(x * scale + i * 17, y * scale + i * 31, Math.min(SIZE, wrap * scale)) * weight;
    total += weight;
    weight *= 0.5;
  }
  return sum / total;
}
