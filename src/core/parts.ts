import { Float32BufferAttribute, Mesh, MeshStandardMaterial, type BufferGeometry, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Warna beserta kilapnya. Angka biasa berarti permukaan setengah doff. */
export interface Finish {
  color: number;
  roughness: number;
  metalness: number;
}
export type Paint = number | Finish;

export const metal = (color: number, roughness = 0.28): Finish => ({ color, roughness, metalness: 0.9 });
export const gloss = (color: number, roughness = 0.22): Finish => ({ color, roughness, metalness: 0.1 });
export const matte = (color: number): Finish => ({ color, roughness: 0.95, metalness: 0 });

const DEFAULT_ROUGHNESS = 0.62;

/**
 * Satu material untuk semua kendaraan. Warna, kekasaran, dan sifat logam dibaca dari
 * setiap titik model, jadi krom dan karet bisa berada di dalam satu perintah gambar.
 */
const sharedMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
sharedMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * vFinish.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * vFinish.y;');
};

/** Satu bagian berwarna dari sebuah model. */
export function part(geometry: BufferGeometry, paint: Paint, x = 0, y = 0, z = 0): Mesh {
  const finish = typeof paint === 'number' ? { color: paint, roughness: DEFAULT_ROUGHNESS, metalness: 0 } : paint;
  const mesh = new Mesh(geometry, new MeshStandardMaterial(finish));
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * Menggabungkan semua bagian di dalam `source` menjadi satu bentuk.
 * Satu burger terdiri dari puluhan bagian; tanpa ini, enam kendaraan
 * berarti ratusan perintah gambar ke GPU di setiap frame.
 */
export function bakeParts(source: Object3D, withFinish = false): BufferGeometry {
  source.updateMatrixWorld(true);
  const pieces: BufferGeometry[] = [];
  source.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const geometry = (mesh.geometry as BufferGeometry).clone();
    const { count } = geometry.attributes.position;
    // Semua potongan harus punya indeks supaya bisa digabung tanpa menggandakan titik.
    if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    geometry.clearGroups();
    geometry.applyMatrix4(mesh.matrixWorld);
    geometry.deleteAttribute('uv');
    // Warna material dipindahkan ke setiap titik, supaya cukup satu material untuk semuanya.
    const { color, roughness, metalness } = mesh.material as MeshStandardMaterial;
    if (!geometry.hasAttribute('color')) {
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
      geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    }
    if (withFinish && !geometry.hasAttribute('finish')) {
      const finish = new Float32Array(count * 2);
      for (let i = 0; i < count; i++) finish.set([roughness, metalness], i * 2);
      geometry.setAttribute('finish', new Float32BufferAttribute(finish, 2));
    }
    pieces.push(geometry);
  });
  return mergeGeometries(pieces);
}

export function mergeParts(source: Object3D): Mesh {
  const merged = new Mesh(bakeParts(source, true), sharedMaterial);
  merged.castShadow = true;
  merged.receiveShadow = true;
  return merged;
}
