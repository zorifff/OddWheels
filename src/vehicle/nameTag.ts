import { CanvasTexture, MathUtils, Sprite, SpriteMaterial, SRGBColorSpace, Vector3, type Camera } from 'three';
import { redrawable } from '../core/worldText';

const worldPosition = new Vector3();

/** Papan nama kecil yang melayang di atas kendaraan dan selalu menghadap kamera. */
export function createNameTag(name: () => string): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const c = canvas.getContext('2d')!;
  const draw = () => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.font = '700 52px system-ui, sans-serif';
    const width = c.measureText(name()).width + 56;
    c.fillStyle = 'rgba(18, 32, 44, 0.72)';
    c.beginPath();
    c.roundRect((512 - width) / 2, 8, width, 80, 24);
    c.fill();
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(name(), 256, 50);
  };
  draw();
  const map = new CanvasTexture(canvas);
  redrawable(draw, map);
  map.colorSpace = SRGBColorSpace;
  const tag = new Sprite(new SpriteMaterial({ map, fog: false, toneMapped: false, depthWrite: false, sizeAttenuation: false }));
  tag.scale.set(0.27, 0.05, 1);
  tag.position.y = 3.2;
  return tag;
}

/** Memudarkan papan nama yang terlalu dekat atau terlalu jauh, supaya layar tidak penuh tulisan. */
export function fadeNameTag(tag: Sprite, camera: Camera): void {
  const distance = tag.getWorldPosition(worldPosition).distanceTo(camera.position);
  const near = MathUtils.smoothstep(distance, 6, 10);
  const far = 1 - MathUtils.smoothstep(distance, 45, 65);
  tag.material.opacity = near * far;
  tag.visible = tag.material.opacity > 0.02;
}
