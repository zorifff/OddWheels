import { InstancedMesh, Mesh, Points, Texture, type Material, type Object3D } from 'three';

/** Melepas memori GPU milik map lama. Three.js tidak melakukannya sendiri. */
export function disposeScene(root: Object3D): void {
  root.traverse((child) => {
    if (!(child instanceof Mesh || child instanceof Points)) return;
    child.geometry.dispose();
    const materials: Material[] = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      // Tekstur yang dipakai lagi di map berikutnya akan diunggah ulang dengan sendirinya.
      for (const value of Object.values(material)) if (value instanceof Texture) value.dispose();
      material.dispose();
    }
    if (child instanceof InstancedMesh) child.dispose();
  });
}
