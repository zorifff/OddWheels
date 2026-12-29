import {
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  type BufferAttribute,
  type Vector3,
} from 'three';
import { gameTime } from '../core/time';

/** Cara butiran terlihat dan bergerak. Nilainya dipakai langsung oleh shader. */
export const GRAIN = {
  /** Kepulan lembut yang mengembang dan melayang. */
  dust: 0,
  /** Gumpalan padat: tanah, lumpur, salju. */
  clod: 1,
  /** Helai rumput yang berputar. */
  blade: 2,
  /** Tetes air atau butir pasir kecil. */
  drop: 3,
} as const;
export type Grain = keyof typeof GRAIN;

const CAPACITY = 5000;

/**
 * Semua partikel di dalam satu perintah gambar.
 * CPU hanya menulis titik awal dan kecepatannya sekali; jalur terbangnya dihitung GPU
 * dari waktu yang sudah lewat. Karena itu ribuan butiran nyaris tidak membebani permainan.
 */
export class Particles {
  readonly points: Points;
  private start: BufferAttribute;
  private velocity: BufferAttribute;
  private tint: BufferAttribute;
  /** Waktu lahir, umur, ukuran, jenis. */
  private info: BufferAttribute;
  private next = 0;
  private color = new Color();
  private material: ShaderMaterial;

  constructor() {
    const geometry = new BufferGeometry();
    const attribute = (name: string, size: number, fill = 0) => {
      const made = new Float32BufferAttribute(new Float32Array(CAPACITY * size).fill(fill), size);
      made.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, made);
      return made;
    };
    this.start = attribute('position', 3);
    this.velocity = attribute('velocity', 3);
    this.tint = attribute('tint', 3);
    this.info = attribute('info', 4, -1000);

    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      uniforms: UniformsUtils.merge([UniformsLib.fog, { viewHeight: { value: 1 }, light: { value: new Color(1, 1, 1) } }]),
      vertexShader: /* glsl */ `
        attribute vec3 velocity, tint;
        attribute vec4 info;
        uniform float gameTime, viewHeight;
        varying vec3 vTint;
        varying float vAlpha, vKind, vSpin;
        #include <fog_pars_vertex>
        void main() {
          float age = gameTime - info.x;
          float t = age / max(info.y, 0.001);
          float kind = info.w;
          bool dust = kind < 0.5;
          float drag = dust ? 2.6 : kind > 1.5 && kind < 2.5 ? 2.0 : 0.7;
          float weight = dust ? -0.35 : kind > 1.5 && kind < 2.5 ? 6.5 : 13.0;
          vec3 p = position + velocity * (1.0 - exp(-drag * age)) / drag;
          p.y = max(position.y - 0.05, p.y - 0.5 * weight * age * age);
          vec4 mvPosition = viewMatrix * vec4(p, 1.0);
          float own = fract(info.x * 91.7 + position.x * 3.3);
          float size = info.z * (dust ? 0.7 + sqrt(max(age, 0.0)) * 2.4 : 1.0);
          gl_PointSize = min(size * projectionMatrix[1][1] * viewHeight * 0.5 / -mvPosition.z, 420.0);
          // Memudar di dekat kamera, supaya debu tidak pernah menutupi pandangan pemain.
          float near = smoothstep(2.0, 6.5, -mvPosition.z);
          vAlpha = dust ? 0.6 * smoothstep(0.0, 0.08, t) * pow(1.0 - clamp(t, 0.0, 1.0), 1.4) * near : smoothstep(1.0, 0.8, t);
          vKind = kind;
          vSpin = own * 6.28 + age * (own - 0.5) * 22.0;
          vTint = tint * (0.8 + own * 0.4);
          gl_Position = projectionMatrix * mvPosition;
          // Kepulan dianggap sedikit lebih dekat, supaya bagian bawahnya tidak terpotong tanah.
          vec4 front = projectionMatrix * (mvPosition + vec4(0.0, 0.0, dust ? size * 0.7 : 0.05, 0.0));
          gl_Position.z = front.z / front.w * gl_Position.w;
          // Butiran mati dibuang ke luar layar.
          if (t < 0.0 || t >= 1.0) gl_Position = vec4(0.0, 0.0, 2.0, 0.0);
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 light;
        varying vec3 vTint;
        varying float vAlpha, vKind, vSpin;
        #include <common>
        #include <fog_pars_fragment>
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          p = mat2(cos(vSpin), sin(vSpin), -sin(vSpin), cos(vSpin)) * p;
          float r = length(p);
          float shape;
          float shade = 1.0;
          if (vKind < 0.5) {
            float puff = sin(p.x * 13.0 + vSpin) * sin(p.y * 11.0 - vSpin * 2.0) * 0.09;
            shape = smoothstep(0.5, 0.08, r + puff);
          } else if (vKind < 1.5) {
            float lump = 0.38 + 0.05 * sin(atan(p.y, p.x) * 2.0 + vSpin) + 0.02 * sin(atan(p.y, p.x) * 5.0);
            shape = smoothstep(lump, lump - 0.08, r);
            shade = 0.72 - gl_PointCoord.y * 0.5 + 0.45;
          } else if (vKind < 2.5) {
            float width = 0.1 * (1.0 - pow(abs(p.x) * 2.0, 2.0));
            shape = smoothstep(width, width - 0.05, abs(p.y + p.x * p.x * 0.5));
            shade = 0.85 + p.x * 0.5;
          } else {
            shape = smoothstep(0.42, 0.26, r);
            shade = 1.1 - gl_PointCoord.y * 0.35;
          }
          gl_FragColor = vec4(vTint * light * shade, shape * vAlpha);
          if (gl_FragColor.a < 0.01) discard;
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.material.uniforms.gameTime = gameTime;
    this.points = new Points(geometry, this.material);
    this.points.frustumCulled = false;
    // Setelah air dan genangan, yang juga tembus pandang.
    this.points.renderOrder = 5;
  }

  resize(pixels: number): void {
    this.material.uniforms.viewHeight.value = pixels;
  }

  /** Warna cahaya map, supaya debu di rawa tidak seterang debu di gurun. */
  setLight(color: number, strength: number): void {
    // Hanya sebagian mengikuti warna matahari, karena langit juga ikut menerangi.
    this.material.uniforms.light.value.set(1, 1, 1).lerp(this.color.setHex(color), 0.4).multiplyScalar(strength);
  }

  emit(grain: Grain, at: Vector3, velocity: Vector3, color: number, size: number, life: number): void {
    const i = this.next;
    this.next = (i + 1) % CAPACITY;
    this.color.setHex(color);
    this.start.setXYZ(i, at.x, at.y, at.z);
    this.velocity.setXYZ(i, velocity.x, velocity.y, velocity.z);
    this.tint.setXYZ(i, this.color.r, this.color.g, this.color.b);
    this.info.setXYZW(i, gameTime.value, life, size, GRAIN[grain]);
    for (const attribute of [this.start, this.velocity, this.tint, this.info]) {
      attribute.addUpdateRange(i * attribute.itemSize, attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  /** Menghapus semua butiran, misalnya saat balapan baru dimulai. */
  clear(): void {
    this.info.array.fill(-1000);
    this.info.clearUpdateRanges();
    this.info.needsUpdate = true;
  }
}
