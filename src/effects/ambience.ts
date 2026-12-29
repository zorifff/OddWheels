import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector3,
} from 'three';
import { seededRandom } from '../core/random';
import { gameTime } from '../core/time';

interface Drift {
  count: number;
  color: number;
  /** Ukuran butir dalam meter. */
  size: number;
  opacity: number;
  /** Arah dan kecepatan hanyut (meter per detik). */
  wind: [x: number, y: number, z: number];
  /** Lebar ayunan ke samping (meter). */
  wander: number;
  /** Menyala dan berkedip, seperti kunang-kunang. */
  glow?: boolean;
}

export const DRIFTS = {
  snow: { count: 1700, color: 0xffffff, size: 0.075, opacity: 0.9, wind: [1.6, -2.4, 0.6], wander: 0.5 },
  pollen: { count: 260, color: 0xfff6cf, size: 0.05, opacity: 0.7, wind: [0.5, 0.05, 0.3], wander: 1 },
  fireflies: { count: 240, color: 0xd9ff8a, size: 0.12, opacity: 0.95, wind: [0.15, 0.05, 0.1], wander: 2.4, glow: true },
  dust: { count: 520, color: 0xf0c890, size: 0.06, opacity: 0.55, wind: [6.5, 0.15, 2], wander: 0.7 },
} satisfies Record<string, Drift>;

const BOX = new Vector3(56, 22, 56);

/**
 * Butiran di udara. Hanya ada satu kotak butiran yang selalu mengelilingi kamera:
 * yang keluar dari satu sisi muncul lagi di sisi seberangnya. Semuanya dihitung GPU.
 */
export function createDrift({ count, color, size, opacity, wind, wander, glow = false }: Drift): Points {
  const random = seededRandom(21);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(Array.from({ length: count }, () => [random() * BOX.x, random() * BOX.y, random() * BOX.z]).flat(), 3));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: glow ? AdditiveBlending : NormalBlending,
    uniforms: {
      gameTime,
      box: { value: BOX },
      wind: { value: new Vector3(...wind) },
      color: { value: new Color(color) },
      settings: { value: new Vector3(size, opacity, wander) },
      glow: { value: glow ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      uniform float gameTime, glow;
      uniform vec3 box, wind, settings;
      varying float vAlpha;
      void main() {
        float own = fract(position.x * 7.13 + position.z * 3.71);
        vec3 p = position + wind * gameTime * (0.7 + own * 0.6);
        p += vec3(sin(gameTime * 0.9 + own * 40.0), sin(gameTime * 0.7 + own * 90.0) * 0.5, cos(gameTime * 0.8 + own * 60.0)) * settings.z;
        p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5;
        vec4 view = viewMatrix * vec4(p + cameraPosition, 1.0);
        float distance = length(p);
        vAlpha = settings.y * smoothstep(box.x * 0.5, box.x * 0.3, distance) * smoothstep(0.8, 2.5, distance);
        vAlpha *= mix(1.0, pow(sin(gameTime * (0.8 + own) + own * 50.0) * 0.5 + 0.5, 2.0), glow);
        gl_Position = projectionMatrix * view;
        gl_PointSize = max(1.5, settings.x * (0.6 + own * 0.8) * projectionMatrix[1][1] * VIEW_HEIGHT / -view.z);
      }`.replace('VIEW_HEIGHT', '600.0'),
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      varying float vAlpha;
      void main() {
        float edge = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(color, edge * vAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/** Kawanan burung yang berputar pelan sambil mengepakkan sayap. */
export function createBirds(center: Vector3, count: number, color: number, radius: number, height: number): InstancedMesh {
  const random = seededRandom(33);
  const geometry = new BufferGeometry();
  // Dua sayap; titik ujungnya (|x| besar) naik turun di shader.
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, 0.34, 0, 0, -0.3, 0.7, 0, 0.02, 1.35, 0, -0.26, 0, 0, 0.34, 0, 0, -0.3, -0.7, 0, 0.02, -1.35, 0, -0.26], 3),
  );
  geometry.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6]);
  geometry.computeVertexNormals();
  const material = new MeshLambertMaterial({ color, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gameTime = gameTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float gameTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float own = instanceMatrix[3].x + instanceMatrix[3].y * 3.0;
      float flap = sin(gameTime * 7.0 + own) * smoothstep(-0.4, 0.5, sin(gameTime * 0.4 + own));
      transformed.y += abs(position.x) * (0.25 + flap * 0.55);
      // Setiap burung mengitari pusat kawanannya sendiri, sambil menghadap arah terbang.
      float turn = gameTime * (0.11 + fract(own) * 0.05) + own;
      float around = 14.0 + fract(own * 0.37) * 34.0;
      transformed = vec3(cos(turn) * transformed.x + sin(turn) * transformed.z, transformed.y, -sin(turn) * transformed.x + cos(turn) * transformed.z);
      transformed += vec3(-cos(turn) * around, sin(gameTime * 0.3 + own) * 2.0, sin(turn) * around);`,
    );
  };
  const birds = new InstancedMesh(geometry, material, count);
  const matrix = new Matrix4();
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random()) * radius;
    birds.setMatrixAt(i, matrix.makeTranslation(center.x + Math.cos(angle) * distance, height + random() * 16, center.z + Math.sin(angle) * distance));
  }
  birds.frustumCulled = false;
  return birds;
}
