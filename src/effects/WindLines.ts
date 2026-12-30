import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, type Object3D } from 'three';
import { seededRandom } from '../core/random';

const COUNT = 30;
/** Garis bergerak dari depan kendaraan ke belakangnya (meter). */
const FRONT = 7;
const BACK = -7;
/** Kecepatan garis melewati kendaraan (m/s). */
const FLOW = 38;
const MAX_OPACITY = 0.5;

/** Garis-garis angin di sekeliling kendaraan pemain saat ia terkena tarikan angin. Hanya hiasan. */
export class WindLines {
  readonly mesh: InstancedMesh;
  private material = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  private lines: { x: number; y: number; at: number; length: number }[];
  private time = 0;
  private matrix = new Matrix4();
  private position = new Vector3();
  private scale = new Vector3();
  private straight = new Quaternion();

  constructor() {
    const random = seededRandom(77);
    this.lines = Array.from({ length: COUNT }, () => {
      // Setengah lingkaran di atas jalan, dengan ruang kosong di tengah supaya kendaraannya tetap terlihat.
      const angle = random() * Math.PI;
      const radius = 1.9 + random() * 1.3;
      return { x: Math.cos(angle) * radius, y: 0.3 + Math.sin(angle) * radius, at: random(), length: 1.4 + random() * 2 };
    });
    this.mesh = new InstancedMesh(new BoxGeometry(0.028, 0.028, 1), this.material, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  /** `strength` 0..1 adalah besar tarikan anginnya. */
  update(vehicle: Object3D, strength: number, dt: number): void {
    this.mesh.visible = strength > 0.02;
    if (!this.mesh.visible) return;
    this.time += dt;
    this.material.opacity = strength * MAX_OPACITY;
    this.mesh.position.copy(vehicle.position);
    this.mesh.rotation.copy(vehicle.rotation);
    this.lines.forEach(({ x, y, at, length }, i) => {
      const along = (at + (this.time * FLOW) / (FRONT - BACK)) % 1;
      // Memendek di kedua ujung, supaya tidak muncul dan hilang mendadak.
      const size = Math.max(0.001, length * Math.sin(along * Math.PI));
      this.matrix.compose(this.position.set(x, y, FRONT + (BACK - FRONT) * along), this.straight, this.scale.set(1, 1, size));
      this.mesh.setMatrixAt(i, this.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }
}
