import { Color, Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { groundTexture } from '../core/textures';
import { gameTime } from '../core/time';

interface MistOptions {
  color: number;
  /** Tinggi setiap lapis kabut. */
  layers: number[];
  opacity: number;
  x: number;
  z: number;
  size: number;
  /** Kabut hanya ada di z yang lebih besar dari `from`, dan penuh mulai `full`. */
  from: number;
  full: number;
}

/** Lapisan kabut tipis yang hanyut di dasar jurang. */
export function createMist({ color, layers, opacity, x, z, size, from, full }: MistOptions): Group {
  const group = new Group();
  layers.forEach((height, i) => {
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        gameTime,
        clouds: { value: groundTexture('water').normalMap },
        color: { value: new Color(color) },
        opacity: { value: opacity },
        range: { value: [from, full] },
        shift: { value: i * 0.37 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPoint;
        void main() {
          vPoint = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(vPoint, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float gameTime, opacity, shift;
        uniform vec2 range;
        uniform vec3 color;
        uniform sampler2D clouds;
        varying vec3 vPoint;
        void main() {
          vec2 at = vPoint.xz / 260.0 + shift;
          float puff = texture2D(clouds, at + gameTime * vec2(0.0035, 0.0012)).x + texture2D(clouds, at * 2.3 - gameTime * vec2(0.002, 0.004)).y;
          float alpha = smoothstep(0.82, 1.25, puff) * smoothstep(range.x, range.y, vPoint.z);
          // Dari dekat lapisannya menghilang, supaya kamera tidak pernah melihat irisannya.
          alpha *= smoothstep(4.0, 34.0, length(vPoint - cameraPosition));
          gl_FragColor = vec4(color, alpha * opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const plane = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), material);
    plane.position.set(x, height, z);
    plane.renderOrder = 2 + i;
    group.add(plane);
  });
  return group;
}
