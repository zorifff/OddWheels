import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  IcosahedronGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  MeshLambertMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { seededRandom, type Random } from '../../core/random';
import { tube } from '../../core/smooth';
import { gameTime } from '../../core/time';

export type LeafKind = 'broad' | 'needle' | 'frond' | 'grass';

/*
 * Tanaman tersusun dari "kartu": persegi tembus pandang bergambar segerombol daun.
 * Puluhan kartu di sekeliling inti yang gelap terlihat seperti dedaunan sungguhan,
 * padahal segitiganya lebih sedikit daripada sebuah bola halus.
 */

const TEXTURE = 512;
/** Pojok tekstur yang putih pekat, untuk batang dan bagian padat lainnya. */
const SOLID_UV = 0.02;

type Draw = (c: CanvasRenderingContext2D, random: Random) => void;
const gray = (value: number, alpha = 1) => `rgb(${value} ${value} ${value} / ${alpha})`;

function leaf(c: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, width: number, shade: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = gray(shade);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(length * 0.45, -width, length, 0);
  c.quadraticCurveTo(length * 0.45, width, 0, 0);
  c.fill();
  // Tulang daun yang sedikit lebih terang.
  c.strokeStyle = gray(Math.min(255, shade + 28), 0.7);
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(length * 0.9, 0);
  c.stroke();
  c.restore();
}

const DRAWINGS: Record<LeafKind, Draw> = {
  broad: (c, random) => {
    for (let i = 0; i < 150; i++) {
      const distance = Math.sqrt(random()) * 185;
      const angle = random() * Math.PI * 2;
      const shade = 120 + (i / 150) * 95 + random() * 40;
      leaf(c, 256 + Math.cos(angle) * distance, 256 + Math.sin(angle) * distance, angle + (random() - 0.5) * 1.8, 44 + random() * 26, 14 + random() * 7, shade);
    }
  },
  // Dahan cemara: rusuk dari kiri (batang) ke kanan (ujung), jarum di kedua sisi.
  needle: (c, random) => {
    for (let twig = 0; twig < 10; twig++) {
      const t = twig / 10;
      for (const side of [-1, 1]) {
        const reach = (1 - t) * 190 + 40;
        const [x0, y0] = [20 + t * 440, 256];
        const [x1, y1] = [Math.min(500, x0 + reach * 0.75), y0 + side * reach];
        for (let i = 0; i < 26; i++) {
          const k = i / 26;
          const [x, y] = [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
          for (const lean of [-0.75, 0.75]) {
            const angle = Math.atan2(y1 - y0, x1 - x0) + lean + (random() - 0.5) * 0.4;
            c.strokeStyle = gray(110 + k * 90 + random() * 45);
            c.lineWidth = 4;
            c.beginPath();
            c.moveTo(x, y);
            c.lineTo(x + Math.cos(angle) * 24 * (1.15 - k * 0.5), y + Math.sin(angle) * 24 * (1.15 - k * 0.5));
            c.stroke();
          }
        }
      }
    }
  },
  // Pelepah palem: anak daun panjang yang condong ke ujung.
  frond: (c, random) => {
    for (let i = 0; i < 46; i++) {
      const t = i / 46;
      const length = Math.sin(Math.min(1, t * 1.25 + 0.16) * Math.PI) * 190 + 50;
      for (const side of [-1, 1]) leaf(c, 14 + t * 440, 256, side * (1.05 - t * 0.55), length, 11, 135 + random() * 90);
    }
    c.fillStyle = gray(225);
    c.fillRect(0, 250, 480, 12);
  },
  grass: (c, random) => {
    for (let i = 0; i < 95; i++) {
      const x = 40 + random() * 432;
      const height = 190 + random() * 300 * (1 - Math.abs(x - 256) / 380);
      const bend = (random() - 0.5) * 150;
      c.fillStyle = gray(120 + random() * 120);
      c.beginPath();
      c.moveTo(x - 7, 512);
      c.quadraticCurveTo(x + bend * 0.2, 512 - height * 0.6, x + bend, 512 - height);
      c.quadraticCurveTo(x + bend * 0.25 + 9, 512 - height * 0.55, x + 7, 512);
      c.fill();
    }
  },
};

function drawTexture(kind: LeafKind): DataTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TEXTURE;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  DRAWINGS[kind](c, seededRandom(5));
  c.fillStyle = '#fff';
  c.fillRect(0, TEXTURE - 24, 24, 24);

  const { data } = c.getImageData(0, 0, TEXTURE, TEXTURE);
  const pixels = new Uint8Array(data.length);
  for (let y = 0; y < TEXTURE; y++) {
    for (let x = 0; x < TEXTURE; x++) {
      const from = (y * TEXTURE + x) * 4;
      const to = ((TEXTURE - 1 - y) * TEXTURE + x) * 4;
      // Piksel kosong diberi warna daun, bukan hitam, supaya tepi daun tidak bergaris gelap dari jauh.
      for (let k = 0; k < 3; k++) pixels[to + k] = data[from + 3] < 8 ? 165 : data[from + k];
      pixels[to + 3] = data[from + 3];
    }
  }
  const texture = new DataTexture(pixels, TEXTURE, TEXTURE);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const textures = new Map<LeafKind, DataTexture>();

/** Bahan daun: tepi halus, tembus pandang di sela-sela, dan bergoyang ditiup angin. */
export function plantMaterial(kind: LeafKind): MeshLambertMaterial {
  if (!textures.has(kind)) textures.set(kind, drawTexture(kind));
  const material = new MeshLambertMaterial({
    map: textures.get(kind),
    vertexColors: true,
    side: DoubleSide,
    alphaTest: 0.42,
    alphaToCoverage: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gameTime = gameTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float gameTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float gust = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.17;
          transformed.x += (sin(gameTime * 1.6 + gust) + sin(gameTime * 4.1 + gust * 3.0 + position.z * 2.0) * 0.35) * sway;
          transformed.z += cos(gameTime * 1.3 + gust * 1.4) * sway * 0.7;
        #endif`,
      );
    // Daun diterangi mengikuti bentuk tajuknya, bukan arah setiap kartu.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
    );
  };
  material.customProgramCacheKey = () => 'plant';
  return material;
}

interface Card {
  center: Vector3;
  /** Setengah sumbu mendatar dan tegak kartu. */
  right: Vector3;
  up: Vector3;
  normalFrom: Vector3;
  shade: [bottom: number, top: number];
  sway: [bottom: number, top: number];
}

/** Menyusun batang padat dan kartu daun menjadi satu bentuk, supaya satu pohon cukup sekali digambar. */
export class PlantBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private colors: number[] = [];
  private sways: number[] = [];
  private indices: number[] = [];
  private tint = new Color();
  readonly random = seededRandom(3);

  private vertex(p: Vector3, n: Vector3, u: number, v: number, shade: number, sway: number): void {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    this.colors.push(this.tint.r * shade, this.tint.g * shade, this.tint.b * shade);
    this.sways.push(sway);
  }

  solid(geometry: BufferGeometry, color: number, transform = new Matrix4(), sway = 0): this {
    this.tint.setHex(color);
    const shape = geometry.clone().applyMatrix4(transform);
    const start = this.positions.length / 3;
    const { position, normal } = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      this.vertex(new Vector3().fromBufferAttribute(position, i), new Vector3().fromBufferAttribute(normal, i), SOLID_UV, SOLID_UV, 1, sway);
    }
    for (let i = 0; i < (shape.index?.count ?? position.count); i++) this.indices.push(start + (shape.index?.getX(i) ?? i));
    return this;
  }

  card({ center, right, up, normalFrom, shade, sway }: Card, color: number): void {
    this.tint.setHex(color);
    const start = this.positions.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const p = center.clone().addScaledVector(right, u * 2 - 1).addScaledVector(up, v * 2 - 1);
      const n = p.clone().sub(normalFrom).normalize();
      this.vertex(p, n, u, v, shade[v], sway[v]);
    }
    this.indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
  }

  trunk(height: number, bottom: number, top: number, color: number): this {
    return this.solid(tube(top, bottom, height).translate(0, height / 2 - 0.3, 0), color);
  }

  /** Segumpal dedaunan bulat. Bagian bawahnya lebih gelap, seperti tertutup bayangannya sendiri. */
  clump(x: number, y: number, z: number, radius: number, color: number, cards = 26, squash = 0.85, round = 2): this {
    this.solid(new IcosahedronGeometry(radius * 0.7, round).scale(1, squash, 1).translate(x, y, z), new Color(color).multiplyScalar(0.34).getHex(), undefined, 0.02);
    return this.crown(x, y, z, radius, color, cards, squash);
  }

  /** Kartu daun di sekeliling sebuah gumpalan, tanpa intinya. */
  crown(x: number, y: number, z: number, radius: number, color: number, cards: number, squash = 0.85): this {
    const center = new Vector3(x, y, z);
    for (let i = 0; i < cards; i++) {
      const height = 1 - ((i + 0.5) / cards) * 1.85;
      const turn = i * 2.4 + this.random() * 0.6;
      const flat = Math.sqrt(1 - height * height);
      const out = new Vector3(Math.cos(turn) * flat, height * squash, Math.sin(turn) * flat);
      const size = radius * (0.5 + this.random() * 0.2);
      const right = new Vector3(-Math.sin(turn), (this.random() - 0.5) * 0.9, Math.cos(turn)).normalize();
      const up = new Vector3().crossVectors(right, out).normalize();
      // Kartu dimiringkan keluar supaya tidak terlihat seperti kulit bola.
      up.addScaledVector(out, 0.55 * (this.random() - 0.2)).normalize();
      const light = 0.52 + (height * 0.5 + 0.5) * 0.55 + this.random() * 0.12;
      this.card({
        center: center.clone().addScaledVector(out, radius * 0.78),
        right: right.multiplyScalar(size),
        up: up.multiplyScalar(size),
        normalFrom: center.clone().addScaledVector(out, -radius * 0.25),
        shade: [light * 0.9, light],
        sway: [0.03, 0.075],
      }, color);
    }
    return this;
  }

  /** Satu tingkat dahan cemara yang menjulur dan merunduk. */
  bough(y: number, radius: number, count: number, color: number, droop = 0.42, shade = 1): this {
    for (let i = 0; i < count; i++) {
      const turn = ((i + this.random() * 0.5) / count) * Math.PI * 2;
      const out = new Vector3(Math.cos(turn), -droop - this.random() * 0.12, Math.sin(turn));
      const half = radius * (0.5 + this.random() * 0.07);
      const across = new Vector3(-Math.sin(turn), 0.12, Math.cos(turn)).multiplyScalar(half * 0.82);
      const light = shade * (0.72 + this.random() * 0.35);
      this.card({
        center: new Vector3(0, y, 0).addScaledVector(out, half),
        right: out.clone().multiplyScalar(half),
        up: across,
        normalFrom: new Vector3(0, y - radius * 1.1, 0),
        shade: [light, light],
        sway: [0.03, 0.03],
      }, color);
    }
    return this;
  }

  /** Rumpun rumput dari beberapa kartu yang bersilangan. */
  tuft(width: number, height: number, color: number, cards = 3, sway = 0.09): this {
    for (let i = 0; i < cards; i++) {
      const turn = (i / cards) * Math.PI + 0.3;
      this.card({
        center: new Vector3(Math.cos(turn * 5) * width * 0.12, height / 2 - 0.04, Math.sin(turn * 5) * width * 0.12),
        right: new Vector3(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(width / 2),
        up: new Vector3(0, height / 2, 0),
        // Menghadap ke atas, jadi terangnya sama dengan tanah di sekitarnya.
        normalFrom: new Vector3(0, -12, 0),
        shade: [0.62, 1.12],
        sway: [0, sway],
      }, color);
    }
    return this;
  }

  /** Pelepah melengkung untuk palem. Dibuat dari beberapa ruas supaya merunduk mulus. */
  frond(x: number, y: number, turn: number, length: number, color: number, lift: number): this {
    this.tint.setHex(color);
    const segments = 6;
    const start = this.positions.length / 3;
    const forward = new Vector3(Math.cos(turn), 0, Math.sin(turn));
    const side = new Vector3(-Math.sin(turn), 0, Math.cos(turn));
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const middle = new Vector3(x, y + lift * Math.sin(t * 2.2) * length * 0.45 - t * t * length * 0.42, 0).addScaledVector(forward, t * length * 0.92);
      for (const v of [0, 0.5, 1]) {
        const p = middle.clone().addScaledVector(side, (v - 0.5) * length * 0.42);
        p.y -= Math.abs(v - 0.5) * length * 0.22;
        const n = new Vector3(0, 1, 0).addScaledVector(side, (v - 0.5) * 1.1).addScaledVector(forward, t * 0.5).normalize();
        this.vertex(p, n, t, v, 0.75 + t * 0.35 + (v === 0.5 ? 0 : 0.08), t * t * 0.22);
      }
    }
    for (let i = 0; i < segments; i++) {
      for (const k of [0, 1]) {
        const a = start + i * 3 + k;
        this.indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    }
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('sway', new Float32BufferAttribute(this.sways, 1));
    geometry.setIndex(this.indices);
    return geometry;
  }
}
