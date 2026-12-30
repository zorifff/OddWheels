import type { Material, Vector2 } from 'three';
import { Vector2 as Point } from 'three';
import { gameTime } from '../core/time';
import type { Bridge, Track } from './Track';

/** Besar goyangan (meter) saat jembatan kosong, tambahan per kendaraan yang melaju, dan batasnya. */
const CALM = 0.05;
const PER_VEHICLE = 0.055;
const MOST = 0.3;
const FULL_SPEED = 43;

/**
 * Goyangan jembatan gantung. Hanya tampilan: fisika memakai jembatan yang diam,
 * jadi setir tidak pernah tertarik dan semua peserta tetap setara.
 * Rumusnya ditulis dua kali, untuk kendaraan di sini dan untuk papan jembatannya di GPU. Keduanya harus sama.
 */
export class BridgeSway {
  readonly length: number;
  /** Yang lebih jauh ke samping dari ini tidak berada di jembatan. */
  private reach: number;
  private start: Vector2;
  private along: Vector2;
  private energy = { value: CALM };

  constructor(track: Track, bridge: Bridge) {
    const [from, to] = [bridge.from, bridge.to].map((at) => track.sample(Math.round(at / track.spacing)).position);
    this.reach = bridge.halfWidth + 4;
    this.start = new Point(from.x, from.z);
    this.along = new Point(to.x - from.x, to.z - from.z);
    this.length = this.along.length();
    this.along.normalize();
  }

  /**
   * Letak sebuah titik pada jembatan: 0..1 menyusurinya, dan jarak ke kanan dari garis tengahnya.
   * Null kalau tidak di atas jembatan. Jarak ke samping harus ikut diperiksa, karena lembah di selatan sejajar dengan jembatan.
   */
  private locate(x: number, z: number): [part: number, side: number] | null {
    const [dx, dz] = [x - this.start.x, z - this.start.y];
    const part = (dx * this.along.x + dz * this.along.y) / this.length;
    const side = dz * this.along.x - dx * this.along.y;
    return part > 0 && part < 1 && Math.abs(side) < this.reach ? [part, side] : null;
  }

  /** Naik turunnya lantai di sebuah titik (meter). Nol di luar jembatan. */
  lift(x: number, z: number): number {
    const place = this.locate(x, z);
    if (!place) return 0;
    const [part, side] = place;
    const time = gameTime.value;
    const wave = Math.sin(time * 1.9 - part * 9.4) * 0.6 + Math.sin(time * 2.7 + part * 14) * 0.4;
    const roll = Math.sin(time * 1.5 + part * 6) * 0.1;
    return this.energy.value * Math.sin(part * Math.PI) * (wave + roll * side);
  }

  /** Geseran ke samping di sebuah titik. */
  drift(x: number, z: number): { x: number; z: number } {
    const place = this.locate(x, z);
    if (!place) return { x: 0, z: 0 };
    const [part] = place;
    const shift = this.energy.value * Math.sin(part * Math.PI) * Math.sin(gameTime.value * 1.1 + part * 3) * 0.5;
    return { x: -this.along.y * shift, z: this.along.x * shift };
  }

  /** Makin banyak dan makin kencang kendaraan yang lewat, makin besar goyangannya. */
  update(vehicles: { x: number; z: number; speed: number }[], dt: number): void {
    let wanted = CALM;
    for (const { x, z, speed } of vehicles) {
      if (this.locate(x, z)) wanted += PER_VEHICLE * Math.min(1, speed / FULL_SPEED);
    }
    this.energy.value += (Math.min(MOST, wanted) - this.energy.value) * (1 - Math.exp(-1.4 * dt));
  }

  /** Membuat bahan ikut bergoyang. Bentuknya harus sudah dalam koordinat dunia. */
  apply<T extends Material>(material: T): T {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        gameTime,
        swayEnergy: this.energy,
        swayStart: { value: this.start },
        swayAlong: { value: this.along },
        swayLength: { value: this.length },
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float gameTime, swayEnergy, swayLength;
          uniform vec2 swayStart, swayAlong;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec2 swayFrom = position.xz - swayStart;
          float swayPart = clamp(dot(swayFrom, swayAlong) / swayLength, 0.0, 1.0);
          float swaySide = swayFrom.y * swayAlong.x - swayFrom.x * swayAlong.y;
          float swaySize = swayEnergy * sin(swayPart * PI);
          float swayWave = sin(gameTime * 1.9 - swayPart * 9.4) * 0.6 + sin(gameTime * 2.7 + swayPart * 14.0) * 0.4;
          transformed.y += swaySize * (swayWave + sin(gameTime * 1.5 + swayPart * 6.0) * 0.1 * swaySide);
          transformed.xz += vec2(-swayAlong.y, swayAlong.x) * swaySize * sin(gameTime * 1.1 + swayPart * 3.0) * 0.5;`,
        );
    };
    material.customProgramCacheKey = () => 'sway';
    return material;
  }
}

/** Goyangan untuk map yang punya jembatan gantung. */
export function createSway(track: Track): BridgeSway | undefined {
  const bridge = track.definition.bridges?.find(({ suspended }) => suspended);
  return bridge && new BridgeSway(track, bridge);
}
