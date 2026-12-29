import { Color, DirectionalLight, Fog, HemisphereLight, Scene, Vector3, type WebGLRenderer } from 'three';
import type { Theme } from '../track/themes';
import { SkyPainter } from './sky';

const SHADOW_RANGE = 62;
const SUN_DISTANCE = 140;

export interface World {
  scene: Scene;
  /** Mengganti langit, kabut, dan warna cahaya. */
  applyTheme(theme: Theme): void;
  /** Bayangan hanya dihitung di sekitar pemain, jadi tetap tajam dan ringan. */
  followSun(target: Vector3): void;
  setShadowSize(pixels: number): void;
}

export function createWorld(renderer: WebGLRenderer): World {
  const scene = new Scene();
  const painter = new SkyPainter(renderer);
  const fog = new Fog(new Color());
  const ambient = new HemisphereLight();
  const sun = new DirectionalLight();
  const toSun = new Vector3();
  scene.fog = fog;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 1.6;
  const view = sun.shadow.camera;
  view.left = view.bottom = -SHADOW_RANGE;
  view.right = view.top = SHADOW_RANGE;
  view.near = 1;
  view.far = 300;
  scene.add(ambient, sun, sun.target);

  return {
    scene,
    applyTheme(theme) {
      const { background, environment } = painter.paint(theme);
      scene.background = background;
      scene.environment = environment;
      scene.environmentIntensity = 0.55;
      fog.color.setHex(theme.sky);
      [fog.near, fog.far] = theme.fog;
      ambient.color.setHex(theme.ambient.sky);
      ambient.groundColor.setHex(theme.ambient.ground);
      ambient.intensity = theme.ambient.intensity;
      sun.color.setHex(theme.sun.color);
      sun.intensity = theme.sun.intensity;
      toSun.set(...theme.sun.direction).normalize().multiplyScalar(SUN_DISTANCE);
    },
    followSun(target) {
      // Digeser per 4 meter supaya tepi bayangan tidak bergetar setiap frame.
      const x = Math.round(target.x / 4) * 4;
      const z = Math.round(target.z / 4) * 4;
      sun.target.position.set(x, target.y, z);
      sun.position.copy(sun.target.position).add(toSun);
    },
    setShadowSize(pixels) {
      if (sun.shadow.mapSize.x === pixels) return;
      sun.shadow.mapSize.set(pixels, pixels);
      // Peta bayangan lama dibuang; Three.js membuat yang baru di frame berikutnya.
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
  };
}
