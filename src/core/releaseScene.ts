import { InstancedMesh, Mesh, Points, Texture, type Material, type Object3D } from 'three';

/**
 * Melepas memori GPU milik map yang tidak tampil. Three.js tidak melakukannya sendiri.
 * Bentuk dan teksturnya masih ada di memori biasa, jadi diunggah lagi saat map itu dibuka kembali.
 *
 * Bahannya sengaja tidak dilepas: itu akan membuang program shader-nya, dan membuat ulang
 * belasan program adalah bagian paling lama dari ganti map.
 */
export function releaseScene(root: Object3D): void {
  root.traverse((child) => {
    if (!(child instanceof Mesh || child instanceof Points)) return;
    child.geometry.dispose();
    const materials: Material[] = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
    }
    if (child instanceof InstancedMesh) child.dispose();
  });
}
