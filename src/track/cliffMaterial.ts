import { Color, type MeshLambertMaterial } from 'three';
import { groundTexture } from '../core/textures';
import { groundMaterial } from './groundMaterial';
import type { Theme } from './themes';

export interface RockStyle {
  light: number;
  dark: number;
  /** Lumut atau endapan di sela batu (0..1). */
  moss?: number;
  key?: string;
}

const DEFAULT_ROCK: Required<RockStyle> = {
  light: 0xa08c72,
  dark: 0x63554a,
  moss: 0.6,
  key: 'cliff',
};

/**
 * Tanah datar memakai tekstur dasar tema (rumput atau pasir), dinding curam menjadi batu berlapis.
 * Tekstur batunya ditempel dari tiga arah, jadi tidak melar di dinding yang tegak.
 */
export function cliffMaterial(theme: Theme, style: Partial<RockStyle> = {}): MeshLambertMaterial {
  const { light, dark, moss, key } = { ...DEFAULT_ROCK, ...style };
  const material = groundMaterial(theme.groundKind);
  const rock = groundTexture('rock');
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      rockMap: { value: rock.map },
      rockNormal: { value: rock.normalMap },
      rockLight: { value: new Color(light).multiplyScalar(rock.gain) },
      rockDark: { value: new Color(dark).multiplyScalar(rock.gain) },
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLand;\nvarying vec3 vLandNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLand = position;\nvLandNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLand, vLandNormal;
        uniform sampler2D rockMap, rockNormal;
        uniform vec3 rockLight, rockDark;
        float rockAt(vec3 at, vec3 facing) {
          return texture2D(rockMap, at.zy).r * facing.x + texture2D(rockMap, at.xz).r * facing.y + texture2D(rockMap, at.xy).r * facing.z;
        }
        vec3 bumpAt(vec3 at, vec3 facing) {
          vec2 x = texture2D(rockNormal, at.zy).xy * 2.0 - 1.0;
          vec2 y = texture2D(rockNormal, at.xz).xy * 2.0 - 1.0;
          vec2 z = texture2D(rockNormal, at.xy).xy * 2.0 - 1.0;
          return vec3(0.0, x.y, x.x) * facing.x + vec3(y.x, 0.0, y.y) * facing.y + vec3(z.x, z.y, 0.0) * facing.z;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 land = vLand / ${rock.meters.toFixed(1)};
        vec3 slant = normalize(vLandNormal);
        vec3 facing = pow(abs(slant), vec3(4.0));
        facing /= facing.x + facing.y + facing.z;
        float stony = 0.0, fine = 0.0;
        // Tanah datar tidak pernah berbatu, jadi tekstur batunya tidak perlu dibaca.
        if (slant.y < 0.95) {
        // Butiran halus hanya terlihat dari dekat.
        fine = smoothstep(110.0, 60.0, length(vViewPosition));
        float grain = rockAt(land, facing);
        if (fine > 0.0) grain = mix(grain, rockAt(land * 3.7, facing), 0.4 * fine);
        // Tanah/rumput bertahan di celah yang landai, jadi batasnya tidak lurus.
        stony = smoothstep(0.76, 0.6, slant.y - (grain - 0.5) * 0.35);
        // Lapisan batu dengan tebal yang tidak beraturan, sedikit miring seperti di alam.
        float depth = vLand.y + vLand.x * 0.06 + sin(vLand.z * 0.021) * 3.0;
        float band = 0.5 + sin(depth * 0.9 + sin(depth * 0.31) * 2.6) * 0.3 + sin(depth * 0.17) * 0.2;
        float cover = texture2D(rockMap, vec2(vLand.x + vLand.z, vLand.y * 1.7) / 71.0).r + texture2D(rockMap, vec2(vLand.x - vLand.z, vLand.y) / 29.0).r * 0.5;
        stony *= 1.0 - smoothstep(0.86, 1.04, cover) * ${moss.toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(rockDark, rockLight, band * 0.55 + grain * 0.45) * (0.05 + grain * 1.5), stony);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (stony > 0.0) {
        vec3 rough = slant + bumpAt(land, facing) * 0.9;
        if (fine > 0.0) rough += bumpAt(land * 3.7, facing) * 0.6 * fine;
        normal = normalize(mix(normal, (viewMatrix * vec4(normalize(rough), 0.0)).xyz, stony));
        }`,
      );
  };
  material.customProgramCacheKey = () => key;
  return material;
}
