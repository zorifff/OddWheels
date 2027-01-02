import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { VEHICLE } from '../vehicle/config';

/** Radian per piksel gerakan mouse, pada sensitivitas 1. */
const BASE_SENSITIVITY = 0.0022;
const BASE_FOV = 62;
const DEFAULT_PITCH = 0.3;
/** Paling rendah: dekat tanah, melihat ke atas. */
const MIN_PITCH = -0.34;
/** Paling tinggi: hampir tegak lurus dari atas. */
const MAX_PITCH = 1.4;
const SHOWCASE_DISTANCE = 8.2;
const SHOWCASE_SIDE = 0.54;
const DISTANCE = 8.5;
const LOOK_HEIGHT = 1.9;
const MIN_HEIGHT = 0.5;
/** Bagian kemiringan jalan yang diikuti kamera. Kalau diikuti penuh, tanjakan malah terlihat seperti jalan datar. */
const SLOPE_FOLLOW = 0.35;
/** Lama mouse diam sebelum kamera berputar kembali ke belakang kendaraan. */
const RECENTER_DELAY = 2;

/** Kamera orang ketiga: mengikuti dari belakang, dan bisa diputar dengan mouse. */
export class FollowCamera {
  readonly camera = new PerspectiveCamera(BASE_FOV, 1, 0.5, 1500);
  sensitivity = 1;
  /** Arah kendaraan yang diikuti dengan sedikit jeda, supaya belokan terasa. */
  private followYaw = 0;
  /** Sudut yang diminta mouse, dan sudut halus yang benar-benar dipakai. */
  private targetYaw = 0;
  private targetPitch = DEFAULT_PITCH;
  private yaw = 0;
  private pitch = DEFAULT_PITCH;
  private idle = 0;
  /** Kemiringan jalan yang sudah dihaluskan. Positif = menanjak. */
  private slope = 0;
  private lookAt = new Vector3();
  private width = 1;
  private height = 1;

  /**
   * Menyorot kendaraan dari depan samping untuk menu.
   * Gambarnya digeser ke kanan supaya tidak tertutup panel menu di kiri.
   */
  showcase(target: Vector3, heading: number, side = SHOWCASE_SIDE): void {
    const { camera } = this;
    const yaw = heading + side;
    camera.position.set(target.x + Math.sin(yaw) * SHOWCASE_DISTANCE, target.y + 2.7, target.z + Math.cos(yaw) * SHOWCASE_DISTANCE);
    camera.lookAt(target.x, target.y + 1.55, target.z);
    camera.fov = 40;
    const shift = this.width > 900 ? -this.width * 0.2 : 0;
    camera.setViewOffset(this.width, this.height, shift, 0, this.width, this.height);
  }

  /** Untuk layar hasil: seperti showcase, tapi kendaraannya melaju dan kamera berayun pelan di depannya. */
  orbitFront(target: Vector3, heading: number, dt: number): void {
    this.followHeading(heading, 2.5, dt);
    this.idle += dt;
    this.showcase(target, this.followYaw, SHOWCASE_SIDE * Math.cos(this.idle * 0.3));
  }

  /** Menyorot panggung podium tiga besar dari depan sambil berayun lembut. */
  podium(stageCenter: Vector3, heading: number, dt: number): void {
    this.idle += dt;
    const { camera } = this;
    const yaw = heading + Math.sin(this.idle * 0.38) * 0.28;
    const distance = 13.8;
    camera.position.set(stageCenter.x + Math.sin(yaw) * distance, stageCenter.y + 4.2, stageCenter.z + Math.cos(yaw) * distance);
    camera.lookAt(stageCenter.x, stageCenter.y + 1.85, stageCenter.z);
    camera.fov = 42;
    const shift = this.width > 900 ? -this.width * 0.19 : 0;
    camera.setViewOffset(this.width, this.height, shift, 0, this.width, this.height);
    camera.updateProjectionMatrix();
  }

  private followHeading(heading: number, rate: number, dt: number): void {
    const turn = Math.atan2(Math.sin(heading - this.followYaw), Math.cos(heading - this.followYaw));
    this.followYaw += turn * (1 - Math.exp(-rate * dt));
  }

  /** Langsung ke belakang kendaraan tanpa transisi. */
  snapTo(heading: number, slope = 0): void {
    this.followYaw = heading;
    this.slope = slope;
    this.targetYaw = this.yaw = this.idle = 0;
    this.targetPitch = this.pitch = DEFAULT_PITCH;
    this.camera.fov = BASE_FOV;
    this.camera.clearViewOffset();
  }

  update(target: Vector3, heading: number, speed: number, mouse: { x: number; y: number }, dt: number, slope = 0): void {
    if (mouse.x !== 0 || mouse.y !== 0) {
      this.idle = 0;
      const scale = BASE_SENSITIVITY * this.sensitivity;
      this.targetYaw -= mouse.x * scale;
      this.targetPitch = MathUtils.clamp(this.targetPitch + mouse.y * scale, MIN_PITCH, MAX_PITCH);
    } else {
      this.idle += dt;
      if (this.idle > RECENTER_DELAY && Math.abs(speed) > 3) {
        // Kembali lewat arah terdekat. Ketinggian pilihan pemain sengaja dipertahankan.
        const behind = Math.round(this.targetYaw / (Math.PI * 2)) * Math.PI * 2;
        this.targetYaw = MathUtils.damp(this.targetYaw, behind, 2.5, dt);
      }
    }
    this.yaw = MathUtils.damp(this.yaw, this.targetYaw, 22, dt);
    this.pitch = MathUtils.damp(this.pitch, this.targetPitch, 22, dt);

    this.followHeading(heading, 6, dt);
    this.slope = MathUtils.damp(this.slope, slope, 5, dt);

    const rush = MathUtils.clamp(speed / VEHICLE.maxSpeed, 0, 1);
    let distance = DISTANCE + rush * 1.2;
    // Saat melihat dari bawah, kamera mendekat supaya tidak menembus tanah.
    if (this.pitch < 0) distance = Math.min(distance, (LOOK_HEIGHT - MIN_HEIGHT) / Math.sin(-this.pitch));

    const yaw = this.followYaw + this.yaw;
    const flat = Math.cos(this.pitch) * distance;
    this.lookAt.copy(target).setY(target.y + LOOK_HEIGHT);
    this.camera.position.set(
      this.lookAt.x - Math.sin(yaw) * flat,
      // Di turunan jalan di belakang lebih tinggi, jadi kamera ikut naik supaya tidak menyentuhnya.
      this.lookAt.y + Math.sin(this.pitch) * distance - this.slope * SLOPE_FOLLOW * flat * Math.cos(this.yaw),
      this.lookAt.z - Math.cos(yaw) * flat,
    );
    this.camera.lookAt(this.lookAt);

    // Sudut pandang melebar saat kencang, untuk menambah rasa cepat.
    const fov = BASE_FOV + rush * rush * 20;
    if (Math.abs(fov - this.camera.fov) > 0.05) {
      this.camera.fov = MathUtils.damp(this.camera.fov, fov, 5, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  /** Yang lebih jauh dari batas kabut toh tidak terlihat, jadi tidak perlu digambar. */
  setViewDistance(meters: number): void {
    this.camera.far = meters;
    this.camera.updateProjectionMatrix();
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
}
