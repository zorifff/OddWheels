import { CanvasTexture, Color, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';
import { redrawable } from '../../core/worldText';
import { text } from '../../i18n';
import { seededRandom, type Random } from '../../core/random';

/** Satu ubin dinding memuat 8 x 8 jendela. */
export const WINDOWS = 8;
const CELL = 128;

export type FacadeStyle = 'brick' | 'concrete' | 'glass';

const WARM = ['#ffd890', '#ffc56a', '#ffe9bd', '#f6b85c', '#cfe4ff'];

function canvasPair(width: number, height: number) {
  return [0, 1].map(() => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext('2d')!;
  });
}

function toTexture(c: CanvasRenderingContext2D): CanvasTexture {
  const texture = new CanvasTexture(c.canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

const css = (hex: number, light = 1) => `#${new Color(hex).multiplyScalar(light).getHexString()}`;

function drawWall(c: CanvasRenderingContext2D, style: FacadeStyle, color: number, random: Random): void {
  const size = CELL * WINDOWS;
  c.fillStyle = css(color, style === 'brick' ? 0.62 : 1);
  c.fillRect(0, 0, size, size);
  if (style === 'brick') {
    for (let row = 0; row < size / 8; row++) {
      for (let x = row % 2 ? -10 : 0; x < size; x += 20) {
        c.fillStyle = css(color, 0.82 + random() * 0.4);
        c.fillRect(x + 1, row * 8 + 1, 18, 6);
      }
    }
  } else {
    // Bercak dan lelehan air hujan pada beton.
    for (let i = 0; i < 260; i++) {
      c.fillStyle = random() < 0.5 ? 'rgb(0 0 0 / 0.04)' : 'rgb(255 255 255 / 0.04)';
      c.fillRect(random() * size, random() * size, 4 + random() * 26, 30 + random() * 160);
    }
  }
}

function drawWindow(wall: CanvasRenderingContext2D, light: CanvasRenderingContext2D, x: number, y: number, style: FacadeStyle, random: Random): void {
  const [w, h] = style === 'glass' ? [116, 104] : [66, 82];
  const [left, top] = [x + (CELL - w) / 2, y + (CELL - h) / 2 - 2];
  if (style !== 'glass') {
    wall.fillStyle = 'rgb(0 0 0 / 0.35)';
    wall.fillRect(left - 7, top - 5, w + 14, h + 14);
    wall.fillStyle = '#d9d2c6';
    wall.fillRect(left - 6, top - 6, w + 12, h + 10);
    wall.fillStyle = '#eee8dc';
    wall.fillRect(left - 11, top + h + 3, w + 22, 8);
  }
  // Kaca memantulkan langit senja: terang di atas, gelap di bawah.
  const glass = wall.createLinearGradient(0, top, 0, top + h);
  glass.addColorStop(0, '#8d86ab');
  glass.addColorStop(0.5, '#4b5478');
  glass.addColorStop(1, '#2b3352');
  wall.fillStyle = glass;
  wall.fillRect(left, top, w, h);

  if (random() < (style === 'glass' ? 0.42 : 0.5)) {
    const warm = WARM[Math.floor(random() * WARM.length)];
    const brightness = 0.55 + random() * 0.45;
    for (const c of [wall, light]) {
      c.globalAlpha = brightness;
      c.fillStyle = warm;
      c.fillRect(left, top, w, h);
      // Bagian atas dekat lampu lebih terang, bagian bawah tertutup perabot.
      const depth = c.createLinearGradient(0, top, 0, top + h);
      depth.addColorStop(0, 'rgb(0 0 0 / 0)');
      depth.addColorStop(1, 'rgb(20 10 30 / 0.6)');
      c.fillStyle = depth;
      c.fillRect(left, top, w, h);
      if (random() < 0.45) {
        c.fillStyle = 'rgb(60 30 30 / 0.55)';
        c.fillRect(left, top, w * 0.24, h);
        c.fillRect(left + w * 0.76, top, w * 0.24, h);
      }
      c.globalAlpha = 1;
    }
  }
  // Kusen.
  for (const [c, tone] of [[wall, style === 'glass' ? '#3a4058' : '#e6dfd2'], [light, '#000']] as const) {
    c.fillStyle = tone;
    c.fillRect(left + w / 2 - 2, top, 4, h);
    c.fillRect(left, top + h * 0.42, w, 4);
  }
}

/** Dinding gedung lengkap dengan bata, kusen, dan jendela yang sebagian menyala. */
export function facadeMaterial(style: FacadeStyle, color: number, seed: number): MeshStandardMaterial {
  const random = seededRandom(seed);
  const size = CELL * WINDOWS;
  const [wall, light] = canvasPair(size, size);
  light.fillStyle = '#000';
  light.fillRect(0, 0, size, size);
  drawWall(wall, style, color, random);
  for (let row = 0; row < WINDOWS; row++) {
    for (let column = 0; column < WINDOWS; column++) drawWindow(wall, light, column * CELL, row * CELL, style, random);
    if (style === 'concrete') {
      wall.fillStyle = 'rgb(255 255 255 / 0.13)';
      wall.fillRect(0, row * CELL, size, 7);
      wall.fillStyle = 'rgb(0 0 0 / 0.2)';
      wall.fillRect(0, row * CELL + 7, size, 4);
    }
  }
  return new MeshStandardMaterial({
    map: toTexture(wall),
    emissiveMap: toTexture(light),
    emissive: 0xffffff,
    emissiveIntensity: 0.85,
    roughness: style === 'glass' ? 0.25 : 0.88,
    metalness: style === 'glass' ? 0.35 : 0,
  });
}

/** Warna papan setiap toko. Namanya ada di kamus, urutannya sama. */
const SHOP_COLORS = ['#7a3b2e', '#2f6b5e', '#33447a', '#a8552c', '#54407a', '#a83a3a', '#2c5f86', '#b0567f'];
export const SHOP_COUNT = SHOP_COLORS.length;
const SHOP_UNIT = 256;

/** Deretan toko di lantai dasar: kaca terang, papan nama, dan tenda. */
export function shopMaterial(): MeshStandardMaterial {
  const [wall, light] = canvasPair(SHOP_UNIT * SHOP_COUNT, SHOP_UNIT);
  const draw = () => drawShops(wall, light);
  draw();
  const [map, emissiveMap] = [toTexture(wall), toTexture(light)];
  redrawable(draw, map, emissiveMap);
  return new MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.7 });
}

function drawShops(wall: CanvasRenderingContext2D, light: CanvasRenderingContext2D): void {
  const random = seededRandom(9);
  const unit = SHOP_UNIT;
  light.fillStyle = '#000';
  light.fillRect(0, 0, unit * SHOP_COUNT, unit);
  SHOP_COLORS.forEach((color, i) => {
    const x = i * unit;
    wall.fillStyle = '#3b3742';
    wall.fillRect(x, 0, unit, unit);
    for (const c of [wall, light]) {
      const glow = c.createLinearGradient(0, 86, 0, 246);
      glow.addColorStop(0, '#ffe2a6');
      glow.addColorStop(1, '#b57a45');
      c.fillStyle = glow;
      c.fillRect(x + 14, 92, 142, 146);
      c.fillRect(x + 172, 92, 68, 164);
      // Siluet barang di etalase.
      c.fillStyle = 'rgb(50 28 30 / 0.6)';
      for (let k = 0; k < 7; k++) {
        const height = 16 + random() * 46;
        c.fillRect(x + 20 + k * 19, 238 - height, 14, height);
      }
    }
    wall.fillStyle = '#2a2730';
    for (const [left, width] of [[14, 5], [84, 4], [151, 5], [172, 5], [235, 5]]) wall.fillRect(x + left, 92, width, 164);
    for (const c of [wall, light]) {
      c.fillStyle = c === wall ? color : '#000';
      c.fillRect(x + 8, 10, unit - 16, 44);
      c.fillStyle = '#fff3d8';
      c.font = '700 28px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text.world.shops[i], x + unit / 2, 33);
    }
    light.fillStyle = '#000';
    light.fillRect(x, 58, unit, 34);
    for (let k = 0; k < 12; k++) {
      wall.fillStyle = k % 2 ? '#f2eadb' : color;
      wall.beginPath();
      wall.moveTo(x + 6 + k * 20.3, 58);
      wall.lineTo(x + 26.3 + k * 20.3, 58);
      wall.lineTo(x + 26.3 + k * 20.3, 88);
      wall.arc(x + 16.2 + k * 20.3, 88, 10.1, 0, Math.PI);
      wall.fill();
    }
  });
}
