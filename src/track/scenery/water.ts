import { Color, MeshStandardMaterial } from 'three';
import { groundTexture } from '../../core/textures';
import { gameTime } from '../../core/time';

interface WaterOptions {
  shallow: number;
  deep: number;
  /** Tinggi riak: kolam tenang jauh lebih kecil dari laut. */
  waves: number;
  opacity: number;
  /** Seberapa terang pantulan langitnya. Air rawa yang keruh memantulkan lebih sedikit. */
  reflection?: number;
  /** Garis pantai pada sumbu x. Laut berada di x yang lebih kecil. Tanpa ini tidak ada ombak dan buih. */
  shore?: number;
}

/** Air yang memantulkan langit, dengan riak berjalan dan (untuk laut) ombak yang naik turun di pasir. */
export function waterMaterial({ shallow, deep, waves, opacity, reflection = 1, shore }: WaterOptions): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, transparent: true, opacity, depthWrite: false });
  material.defines = { ...material.defines, ...(shore === undefined ? {} : { SHORE: shore.toFixed(1) }) };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      gameTime,
      ripples: { value: groundTexture('water').normalMap },
      shallowColor: { value: new Color(shallow) },
      deepColor: { value: new Color(deep) },
      waveStrength: { value: waves },
      reflection: { value: reflection },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWater;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 waterPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          waterPoint = instanceMatrix * waterPoint;
        #endif
        vWater = (modelMatrix * waterPoint).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWater;
        uniform float gameTime, waveStrength, reflection;
        uniform sampler2D ripples;
        uniform vec3 shallowColor, deepColor;
        vec2 ripple(vec2 uv) { return texture2D(ripples, uv).xy * 2.0 - 1.0; }`,
      )
      .replace(
        '#include <color_fragment>',
        `vec2 chop = ripple(vWater.xz / 17.0 + gameTime * vec2(0.018, 0.011)) + ripple(vWater.xz / 7.3 - gameTime * vec2(0.013, 0.021));
        #ifdef SHORE
          float bend = ripple(vec2(vWater.z / 90.0, 0.3)).x * 3.0 + chop.x * 0.5;
          float lap = sin(gameTime * 0.55 + vWater.z * 0.03) * 1.3;
          float out_ = SHORE - vWater.x + bend + lap;
          diffuseColor.rgb = mix(shallowColor, deepColor, smoothstep(2.0, 75.0, out_));
          float foam = smoothstep(1.7, 0.4, out_ + chop.y * 1.2);
          // Ombak kedua dan ketiga yang bergulung menuju pantai.
          float roll = fract(out_ / 13.0 + gameTime * 0.07);
          foam = max(foam, smoothstep(0.88, 0.97, roll + chop.x * 0.09) * smoothstep(34.0, 8.0, out_) * 0.75);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), foam);
          diffuseColor.a *= smoothstep(-0.1, 0.5, out_) * mix(0.72, 1.0, smoothstep(0.0, 14.0, out_));
        #else
          diffuseColor.rgb = mix(shallowColor, deepColor, 0.6 + chop.x * 0.3);
        #endif`,
      )
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance *= reflection;')
      .replace(
        '#include <normal_fragment_maps>',
        `// Dari jauh riaknya dihaluskan supaya tidak berkelip.
        float calm = waveStrength / (1.0 + length(vViewPosition) * 0.012);
        normal = normalize((viewMatrix * vec4(chop.x * calm, 1.0, chop.y * calm, 0.0)).xyz);`,
      );
  };
  material.customProgramCacheKey = () => `water${shore ?? ''}`;
  return material;
}
