import { MeshLambertMaterial, Vector2 } from 'three';
import { groundTexture, type GroundKind } from '../core/textures';

/** Bahan untuk tanah dan bahu jalan: warna dari setiap titik, rincian dari tekstur. */
export function groundMaterial(kind: GroundKind): MeshLambertMaterial {
  const { map, normalMap, gain } = groundTexture(kind);
  const material = new MeshLambertMaterial({ map, normalMap, normalScale: new Vector2(0.8, 0.8), vertexColors: true });
  material.color.setScalar(gain);
  return material;
}
