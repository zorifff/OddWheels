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
  uniform float clouds, stars;

  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 hash3(vec3 p) {
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453);
  }
  float starLayer(vec3 dir, float scale, float densityLimit, float radius) {
    vec3 cell = floor(dir * scale);
    vec3 rnd = hash3(cell);
    if (rnd.x < densityLimit) return 0.0;
    vec3 center = normalize(cell + 0.2 + rnd * 0.6);
    float dist = length(dir - center) * scale;
    return (1.0 - smoothstep(0.0, radius, dist)) * (0.45 + rnd.z * 0.85);
  }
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
    // Cahaya menyebar di sekitar matahari atau bulan, lalu piringannya.
    float discBoost = mix(14.0, 5.5, step(0.6, stars));
    color += sunColor * (pow(toSun, 6.0) * 0.12 + pow(toSun, 60.0) * 0.25) * smoothstep(0.0, 0.25, up);
    color += sunColor * smoothstep(0.9991, 0.9997, toSun) * discBoost * (1.0 - clouds * 0.8);

    float cloudDensity = 0.0;
    if (d.y > 0.02) {
      vec2 p = d.xz / (d.y + 0.16) * 1.5;
      cloudDensity = cover(p);
      // Sisi awan yang menghadap matahari/bulan lebih terang.
      float shade = cloudDensity - cover(p + sunDirection.xz * 0.16);
      vec3 lit = cloudColor * (0.86 + shade * 0.55) + sunColor * pow(toSun, 10.0) * 0.35;
      color = mix(color, lit, cloudDensity * smoothstep(0.03, 0.24, d.y) * 0.92);
    }
    if (stars > 0.0 && d.y > 0.03) {
      float bright = starLayer(d, 56.0, 0.72, 0.11);
      float fine = starLayer(d, 118.0, 0.62, 0.13) * 0.65;
      vec3 starTint = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.93, 0.8), fract(d.x * 37.0 + d.z * 53.0));
      float visible = stars * (1.0 - cloudDensity * 0.92) * smoothstep(0.03, 0.3, d.y);
      color += starTint * (bright * 1.7 + fine) * visible;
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
      stars: { value: 0 },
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
    uniforms.stars.value = theme.stars ?? 0;
    this.camera.update(this.renderer, this.scene);
    this.environment?.dispose();
    this.environment = this.pmrem.fromCubemap(this.target.texture);
    return { background: this.target.texture, environment: this.environment.texture };
  }
}
