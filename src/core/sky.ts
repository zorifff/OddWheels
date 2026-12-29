import {
  BackSide,
  Color,
  CubeCamera,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  WebGLCubeRenderTarget,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { Theme } from '../track/themes';

const FRAGMENT = /* glsl */ `
  varying vec3 vDirection;
  uniform vec3 zenith, horizon, ground, sunColor, sunDirection, cloudColor;
  uniform float clouds;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, weight = 0.5;
    for (int i = 0; i < 6; i++) { sum += noise(p) * weight; p = mat2(1.6, 1.2, -1.2, 1.6) * p; weight *= 0.5; }
    return sum;
  }
  float cover(vec2 p) {
    float shape = fbm(p + fbm(p * 1.7) * 0.6);
    return smoothstep(0.72 - clouds * 0.42, 0.95 - clouds * 0.25, shape);
  }

  void main() {
    vec3 d = normalize(vDirection);
    float up = max(d.y, 0.0);
    vec3 color = mix(horizon, zenith, pow(smoothstep(0.03, 0.8, up), 0.65));
    float toSun = max(dot(d, sunDirection), 0.0);
    // Cahaya menyebar di sekitar matahari, lalu piringan mataharinya.
    color += sunColor * (pow(toSun, 6.0) * 0.12 + pow(toSun, 60.0) * 0.25) * smoothstep(0.0, 0.25, up);
    color += sunColor * smoothstep(0.9992, 0.9997, toSun) * 14.0 * (1.0 - clouds * 0.8);

    if (d.y > 0.02) {
      vec2 p = d.xz / (d.y + 0.16) * 1.5;
      float density = cover(p);
      // Sisi awan yang menghadap matahari lebih terang.
      float shade = density - cover(p + sunDirection.xz * 0.16);
      vec3 lit = cloudColor * (0.86 + shade * 0.55) + sunColor * pow(toSun, 10.0) * 0.35;
      color = mix(color, lit, density * smoothstep(0.03, 0.24, d.y) * 0.92);
    }
    color = mix(color, ground, smoothstep(0.0, -0.35, d.y));
    gl_FragColor = vec4(color, 1.0);
  }
`;

/**
 * Melukis langit sekali saja ke sebuah kubus gambar saat map dimuat.
 * Setelah itu menggambarnya nyaris gratis, dan kubus yang sama menjadi sumber pantulan
 * di cat mobil, air, lumpur, dan es.
 */
export class SkyPainter {
  private target = new WebGLCubeRenderTarget(1024, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter });
  private camera = new CubeCamera(0.1, 10, this.target);
  private scene = new Scene();
  private pmrem: PMREMGenerator;
  private environment?: WebGLRenderTarget;
  private material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new Color() },
      horizon: { value: new Color() },
      ground: { value: new Color() },
      sunColor: { value: new Color() },
      sunDirection: { value: new Vector3() },
      cloudColor: { value: new Color() },
      clouds: { value: 0 },
    },
    vertexShader: 'varying vec3 vDirection; void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: FRAGMENT,
  });

  constructor(private renderer: WebGLRenderer) {
    this.pmrem = new PMREMGenerator(renderer);
    this.scene.add(new Mesh(new SphereGeometry(5, 32, 16), this.material));
  }

  paint(theme: Theme): { background: Texture; environment: Texture } {
    const { uniforms } = this.material;
    uniforms.zenith.value.setHex(theme.zenith);
    uniforms.horizon.value.setHex(theme.sky);
    uniforms.ground.value.setHex(theme.ground).multiplyScalar(0.6);
    uniforms.sunColor.value.setHex(theme.sun.color);
    uniforms.sunDirection.value.set(...theme.sun.direction).normalize();
    uniforms.cloudColor.value.setHex(theme.cloudColor);
    uniforms.clouds.value = theme.clouds;
    this.camera.update(this.renderer, this.scene);
    this.environment?.dispose();
    this.environment = this.pmrem.fromCubemap(this.target.texture);
    return { background: this.target.texture, environment: this.environment.texture };
  }
}
