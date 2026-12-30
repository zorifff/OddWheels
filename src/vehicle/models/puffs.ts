import { InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Sphere, Vector3 } from 'three';
import { seededRandom } from '../../core/random';
import { withDetail, ball } from '../../core/smooth';
import type { VehicleMotion } from '../VehicleModel';

interface PuffStyle {
  count: number;
  /** Jari-jari saat paling besar (meter). */
  size: number;
  /** Setinggi apa naiknya sebelum hilang (meter). */
  rise: number;
  /** Seberapa lebar tempat munculnya (meter). */
  spread: number;
  /** Lama hidup satu bola (detik). */
  life: number;
}

const matrix = new Matrix4();
const position = new Vector3();
const scale = new Vector3();
const upright = new Quaternion();

/**
 * Bola-bola tembus pandang yang naik lalu hilang: gelembung sabun atau uap kuah.
 * Semuanya satu perintah gambar. Makin kencang kendaraannya, makin tertinggal ke belakang.
 */
export class Puffs {
  readonly mesh: InstancedMesh;
  private time = 0;
  private wind = 0;
  private seeds: { start: number; x: number; z: number; size: number }[];

  constructor(
    material: MeshStandardMaterial,
    private style: PuffStyle,
    seed = 1,
  ) {
    const random = seededRandom(seed);
    const { count, spread, rise } = style;
    this.seeds = Array.from({ length: count }, (_, i) => ({ start: i / count, x: (random() - 0.5) * spread, z: (random() - 0.5) * spread, size: 0.6 + random() * 0.4 }));
    this.mesh = new InstancedMesh(withDetail(0.75, () => ball(1)), material, count);
    // Batasnya ditentukan di awal, karena isinya terus bergerak.
    this.mesh.boundingSphere = new Sphere(new Vector3(0, rise / 2, -0.5), rise + spread + 1);
    this.place();
  }

  update({ speed }: VehicleMotion, dt: number): void {
    this.time += dt;
    this.wind += (Math.max(0, Math.min(1, speed / 40)) - this.wind) * (1 - Math.exp(-3 * dt));
    this.place();
  }

  private place(): void {
    const { size, rise, life } = this.style;
    this.seeds.forEach((puff, i) => {
      const age = (this.time / life + puff.start) % 1;
      const drift = Math.sin(this.time * 2 + i * 1.7) * 0.05;
      position.set(puff.x + drift, age * rise * (1 - this.wind * 0.35), puff.z - age * this.wind * 1.1);
      // Membesar perlahan, lalu mengempis di ujung umurnya.
      scale.setScalar(Math.max(0.001, puff.size * size * Math.min(1, age * 3 + 0.2, (1 - age) * 5)));
      this.mesh.setMatrixAt(i, matrix.compose(position, upright, scale));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export const soap = new MeshStandardMaterial({ color: 0xe6f7ff, roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.42, depthWrite: false });
export const steam = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.2, depthWrite: false });
