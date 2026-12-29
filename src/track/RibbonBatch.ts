import { BufferGeometry, Float32BufferAttribute, Mesh, type Color, type Material, type Vector3 } from 'three';

/** Satu titik pada penampang melintang jalan, pagar, atau genangan. */
export interface RibbonPoint {
  position: Vector3;
  normal: Vector3;
  color: Color;
  alpha?: number;
}

/**
 * Menyusun pita dari penampang demi penampang, misalnya jalan sepanjang lintasan.
 * Titik yang bersebelahan dipakai bersama, jadi permukaannya mulus tanpa patahan.
 */
export class RibbonBatch {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private indices: number[] = [];

  /** `meters` = lebar satu ubin tekstur. Tekstur mengikuti dunia, jadi menyambung antarbagian. */
  constructor(private meters: number) {}

  get empty(): boolean {
    return this.indices.length === 0;
  }

  /** Menyambung dua penampang dengan jumlah titik yang sama. Titik berurutan dari kiri ke kanan. */
  bridge(from: RibbonPoint[], to: RibbonPoint[]): void {
    const start = this.positions.length / 3;
    for (const { position, normal, color, alpha = 1 } of [...from, ...to]) {
      this.positions.push(position.x, position.y, position.z);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colors.push(color.r, color.g, color.b, alpha);
      this.uvs.push((position.x + position.y) / this.meters, position.z / this.meters);
    }
    const n = from.length;
    for (let i = 0; i < n - 1; i++) {
      const [a, b, c, d] = [start + i, start + i + 1, start + n + i, start + n + i + 1];
      this.indices.push(a, b, c, b, d, c);
    }
  }

  build(material: Material): Mesh {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 4));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    return new Mesh(geometry, material);
  }
}
