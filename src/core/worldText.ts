import { Mesh, Sprite, Texture, type Object3D } from 'three';

/** Menandai tekstur bertulisan. `draw` dipanggil lagi setiap kali bahasa diganti. */
export function redrawable(draw: () => void, ...textures: Texture[]): void {
  textures[0].userData.redraw = () => {
    draw();
    for (const texture of textures) texture.needsUpdate = true;
  };
}

/** Menulis ulang semua tulisan di dunia 3D dengan bahasa yang sedang dipakai. */
export function redrawText(root: Object3D): void {
  const found = new Set<Texture>();
  root.traverse((child) => {
    if (!(child instanceof Mesh || child instanceof Sprite)) return;
    for (const material of [child.material].flat()) {
      if (material.map instanceof Texture && material.map.userData.redraw) found.add(material.map);
    }
  });
  for (const texture of found) texture.userData.redraw();
}
