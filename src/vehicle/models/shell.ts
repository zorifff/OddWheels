import { BufferGeometry, Float32BufferAttribute } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/** Satu irisan bodi pada jarak `z`: setinggi apa dan selebar apa. */
export type Slice = [z: number, top: number, halfWidth: number];

interface ShellOptions {
  bottom: number;
  /** Bentuk irisan: 2 = lonjong, makin besar makin mengotak. */
  squareness: number;
  /** Lengkungan di atas roda. Bodi di bawahnya terpotong rapi mengikuti lingkaran ini. */
  arches?: { z: number; y: number; radius: number }[];
  /** Tonjolan spatbor: seberapa tinggi di atas roda, dan seberapa jauh dari garis tengah. */
  fenders?: { z: number; x: number; height: number; length: number }[];
}

/**
 * Kulit bodi mobil yang melengkung mulus. Cukup beri beberapa irisan dari belakang ke depan;
 * bentuk di antaranya dihitung sendiri.
 */
export class Shell {
  constructor(
    private slices: Slice[],
    private options: ShellOptions,
  ) {}

  private get ends(): [number, number] {
    return [this.slices[0][0], this.slices[this.slices.length - 1][0]];
  }

  /** Tinggi atau lebar di antara dua irisan, dengan kurva yang tidak pernah melampaui keduanya. */
  private between(z: number, column: 1 | 2): number {
    const { slices } = this;
    let i = 0;
    while (i < slices.length - 2 && z > slices[i + 1][0]) i++;
    const slope = (k: number) => (slices[k + 1][column] - slices[k][column]) / (slices[k + 1][0] - slices[k][0]);
    const tangent = (k: number) => {
      if (k === 0) return slope(0);
      if (k === slices.length - 1) return slope(k - 1);
      const [a, b] = [slope(k - 1), slope(k)];
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    const [a, b] = [slices[i], slices[i + 1]];
    const width = b[0] - a[0];
    const t = Math.max(0, Math.min(1, (z - a[0]) / width));
    const [t2, t3] = [t * t, t * t * t];
    return (
      a[column] * (2 * t3 - 3 * t2 + 1) + tangent(i) * width * (t3 - 2 * t2 + t) + b[column] * (3 * t2 - 2 * t3) + tangent(i + 1) * width * (t3 - t2)
    );
  }

  private bulge(x: number, z: number): number {
    let height = 0;
    for (const f of this.options.fenders ?? []) {
      height += f.height * Math.exp(-(((Math.abs(x) - f.x) / 0.22) ** 2) - ((z - f.z) / f.length) ** 2);
    }
    return height;
  }

  /** Titik di kulit: `angle` 0 = sisi kanan, setengah pi = atap, pi = sisi kiri. */
  private point(angle: number, z: number): [number, number] {
    const { bottom, squareness } = this.options;
    const [top, half] = [this.between(z, 1), this.between(z, 2)];
    const power = 2 / squareness;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const x = half * Math.sign(c) * Math.abs(c) ** power;
    const middle = (top + bottom) / 2;
    let y = middle + (top - middle) * Math.sign(s) * Math.abs(s) ** power;
    if (s > 0) y += this.bulge(x, z) * s ** 0.5;
    return [x, Math.max(y, this.archAt(z))];
  }

  private archAt(z: number): number {
    let height = -Infinity;
    for (const { z: center, y, radius } of this.options.arches ?? []) {
      if (Math.abs(z - center) <= radius) height = Math.max(height, y + Math.sqrt(radius ** 2 - (z - center) ** 2));
    }
    return height;
  }

  /** Tinggi kulit bagian atas di titik mana pun. */
  heightAt(x: number, z: number): number {
    const { bottom, squareness } = this.options;
    const [top, half] = [this.between(z, 1), this.between(z, 2)];
    const middle = (top + bottom) / 2;
    const across = Math.min(1, Math.abs(x) / half);
    const rise = (1 - across ** squareness) ** (1 / squareness);
    return middle + (top - middle) * rise + this.bulge(x, z) * rise ** 0.5;
  }

  /** Setengah lebar kulit di ketinggian mana pun, untuk menempelkan gambar di sisinya. */
  widthAt(y: number, z: number): number {
    const { bottom, squareness } = this.options;
    const middle = (this.between(z, 1) + bottom) / 2;
    const up = Math.min(1, Math.abs(y - middle) / (this.between(z, 1) - middle));
    return this.between(z, 2) * (1 - up ** squareness) ** (1 / squareness);
  }

  body(): BufferGeometry {
    const [from, to] = this.ends;
    const zs = Array.from({ length: 49 }, (_, i) => from + ((to - from) * i) / 48);
    // Tepi lengkungan roda butuh irisan tepat di ujungnya, supaya tidak bergerigi.
    for (const { z, radius } of this.options.arches ?? []) {
      for (let i = 0; i <= 14; i++) zs.push(z - Math.cos((i / 14) * Math.PI) * radius);
      zs.push(z - radius - 0.001, z + radius + 0.001);
    }
    zs.sort((a, b) => a - b);
    const around = 60;
    const rows = zs.map((z) =>
      Array.from({ length: around + 1 }, (_, i) => {
        const [x, y] = this.point((i / around) * Math.PI * 2, z);
        return [x, y, z];
      }),
    );
    const cap = (row: number[][]) => {
      const middle = (this.between(row[0][2], 1) + this.options.bottom) / 2;
      return row.map(([, , z]) => [0, middle, z]);
    };
    return grid([cap(rows[0]), ...rows, cap(rows[rows.length - 1])]);
  }

  /** Lembaran tipis yang menempel mengikuti lekuk bodi: garis balap, atap, lampu, dan lubang angin. */
  decal([x0, x1]: [number, number], [z0, z1]: [number, number], lift = 0.008, skew = 0): BufferGeometry {
    const [columns, rows] = [14, Math.max(6, Math.ceil((z1 - z0) * 22))];
    return grid(
      Array.from({ length: rows + 1 }, (_, row) =>
        Array.from({ length: columns + 1 }, (_, column) => {
          const x = x1 + ((x0 - x1) * column) / columns;
          const z = z0 + ((z1 - z0) * row) / rows + Math.abs(x) * skew;
          return [x, this.heightAt(x, z) + lift, z];
        }),
      ),
    );
  }
}

/** Menyambung baris-baris titik menjadi permukaan. Lipatan tajam tetap tajam, sisanya halus. */
function grid(rows: number[][][]): BufferGeometry {
  const width = rows[0].length;
  const index: number[] = [];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < width - 1; c++) {
      const [a, b] = [r * width + c, (r + 1) * width + c];
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(rows.flat(2), 3));
  geometry.setIndex(index);
  return toCreasedNormals(geometry, 0.7);
}
