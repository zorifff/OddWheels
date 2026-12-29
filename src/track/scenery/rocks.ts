import { BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, MathUtils, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, noise } from '../../core/noise';

const mix = (a: Color, b: Color, t: number) => a.clone().lerp(b, MathUtils.clamp(t, 0, 1));

/** Batu dengan lekukan alami. Bagian atas terang, celah dan bagian bawah gelap. */
export function rock(color: number, seed: number, options: { squash?: number; top?: number; detail?: number } = {}): BufferGeometry {
  const { squash = 0.72, top, detail = 3 } = options;
  const sphere = new IcosahedronGeometry(1, detail);
  sphere.deleteAttribute('uv');
  sphere.deleteAttribute('normal');
  const geometry = mergeVertices(sphere, 1e-4);
  const { position } = geometry.attributes;
  const colors: number[] = [];
  const [base, cap] = [new Color(color), new Color(top ?? color)];
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    // Dua irisan noise mendekati noise tiga dimensi, dan cukup untuk batu.
    const bumps = fbm(p.x * 1.7 + seed * 9 + 20, p.y * 1.7 + p.z + 20, 4) + fbm(p.z * 1.7 + 40, p.y * 1.4 - p.x + seed * 5 + 40, 4) - 1;
    const facet = Math.max(0, 0.75 - Math.abs(p.dot(new Vector3(0.6, 0.3, 0.74)))) * 0.12;
    p.multiplyScalar(1 + bumps * 0.95 + facet);
    p.y = p.y * squash + 0.15;
    position.setXYZ(i, p.x, p.y, p.z);
    const light = 0.68 + MathUtils.smoothstep(p.y, -0.5, 0.8) * 0.36 + bumps * 0.8;
    const tint = mix(base, cap, top === undefined ? 0 : MathUtils.smoothstep(p.y, 0.32, 0.5)).multiplyScalar(MathUtils.clamp(light, 0.45, 1.25));
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Permukaan bundar dari cincin demi cincin. `shape` memberi jarak dari pusat, tinggi, dan warnanya. */
function rings(around: number, steps: number, shape: (angle: number, t: number) => { radius: number; y: number; color: Color }): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let step = 0; step <= steps; step++) {
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2;
      const { radius, y, color } = shape(angle, step / steps);
      positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      colors.push(color.r, color.g, color.b);
      if (step === steps) continue;
      const [a, b] = [step * around + i, step * around + ((i + 1) % around)];
      indices.push(a, a + around, b, b, a + around, b + around);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Noise melingkar: sambungan di sudut 0 dan 360 derajat tidak terlihat. */
const around = (angle: number, scale: number, seed: number, y: number, octaves = 4) =>
  fbm(Math.cos(angle) * scale + 60 + seed * 7, Math.sin(angle) * scale + 60 + y, octaves);

interface Peak {
  radius: number;
  height: number;
  base: number;
  rock: number;
  cap: number;
  /** Tinggi mulai tertutup salju atau rumput puncak, 0..1. */
  capFrom: number;
  /** 0 = bukit bundar, 1 = gunung berbatu tajam. */
  rugged: number;
  seed: number;
}

/** Gunung atau bukit dengan punggungan dan lembah. */
export function peak({ radius, height, base, rock: stone, cap, capFrom, rugged, seed }: Peak): BufferGeometry {
  const [low, middle, high] = [base, stone, cap].map((hex) => new Color(hex));
  return rings(72, 22, (angle, t) => {
    const ridge = 1 - Math.abs(around(angle, 1.5 + t * 0.6, seed, t * 1.2) * 2 - 1) * 1.5;
    const spread = 1 - t;
    const outline = 0.85 + (around(angle, 1.1, seed + 3, 0, 3) - 0.5) * 0.7;
    const profile = MathUtils.lerp(Math.cos(spread * Math.PI) * 0.5 + 0.5, t ** 1.25, rugged * 0.75);
    const y = height * (profile + (ridge - 0.5) * 0.24 * rugged * Math.sin(t * Math.PI) + (ridge - 0.5) * 0.1 * Math.sin(t * Math.PI));
    const line = capFrom + (around(angle, 3, seed + 8, t * 3) - 0.5) * 0.35;
    const bare = mix(low, middle, MathUtils.smoothstep(t, 0.12, 0.45) * rugged);
    const color = mix(bare, high, MathUtils.smoothstep(t, line - 0.05, line + 0.07)).multiplyScalar(0.82 + ridge * 0.28);
    return { radius: radius * spread * outline + 0.01, y, color };
  });
}

const STRATA = [0xa8502c, 0xc77443, 0xb35a33, 0xd99762, 0x9c4627, 0xcb7f4c, 0xb86138];

/** Bukit batu berlapis dengan puncak rata, terkikis angin dan air. */
export function mesa(seed: number): BufferGeometry {
  const height = 36;
  const layers = STRATA.map((hex) => new Color(hex));
  const top = new Color(0xd39a66);
  return rings(80, 40, (angle, t) => {
    // Sebagian besar langkah dipakai dinding; beberapa yang terakhir menutup puncaknya.
    const wall = Math.min(1, t / 0.86);
    const roof = Math.max(0, (t - 0.86) / 0.14);
    const y = wall * height;
    const gully = Math.abs(around(angle, 3.2, seed, 0) * 2 - 1);
    const outline = 0.82 + around(angle, 0.9, seed + 2, 0, 3) * 0.42;
    const scree = Math.max(0, 0.26 - wall) * 44;
    const ledge = (noise(wall * 11 + seed * 3, 7.5) - 0.5) * 3.2;
    const radius = (22 * outline + scree + ledge + gully * 5 - wall * 2.5) * (1 - roof) + 0.01;
    const band = wall * STRATA.length * 1.6 + around(angle, 1.4, seed + 5, 0, 2) * 0.9;
    const layer = layers[Math.floor(band) % layers.length];
    const color = mix(mix(layer, layers[(Math.floor(band) + 1) % layers.length], (band % 1) * 1.4 - 0.4), top, roof * 3);
    return { radius, y: y + Math.sin(roof * Math.PI) * 0.8, color: color.multiplyScalar(0.72 + gully * 0.4) };
  });
}
