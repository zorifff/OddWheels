import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { redrawable } from '../core/worldText';
import { text } from '../i18n';
import { noise } from '../core/noise';
import { seededRandom } from '../core/random';
import { tube } from '../core/smooth';
import { groundTexture, type GroundKind } from '../core/textures';
import type { SurfaceName } from '../vehicle/config';
import type { BridgeSway } from './BridgeSway';
import { groundMaterial } from './groundMaterial';
import { RibbonBatch, type RibbonPoint } from './RibbonBatch';
import { rock } from './scenery/rocks';
import { buildSuspensionBridge } from './suspensionBridge';
import { THEMES, type Theme } from './themes';
import type { BuiltShortcut, Patch, Track, TrackSample } from './Track';

/** Bahan rintangan di atas jalan. Yang basah dan licin memantulkan langit. */
const PATCHES: Partial<Record<SurfaceName, { color: number; kind: GroundKind; roughness: number; bump: number; lift: number; alpha: number }>> = {
  wetSand: { color: 0x9a7443, kind: 'sand', roughness: 0.38, bump: 0.8, lift: 0.05, alpha: 1 },
  drift: { color: 0xc06f36, kind: 'sand', roughness: 1, bump: 1, lift: 0.2, alpha: 1 },
  pebbles: { color: 0x8e7257, kind: 'gravel', roughness: 0.94, bump: 1.25, lift: 0.065, alpha: 0.96 },
  mud: { color: 0x35251a, kind: 'soil', roughness: 0.24, bump: 1.1, lift: 0.05, alpha: 0.97 },
  ice: { color: 0xa9d8ee, kind: 'snow', roughness: 0.07, bump: 0.25, lift: 0.035, alpha: 0.88 },
};
const PLANKS = [0x9a7148, 0x8a633e, 0xa57d54, 0x7f5a37];

/** Tikungan dengan radius di bawah ini diberi curb. */
const CURB_RADIUS = 90;
/** Tikungan setajam ini butuh rem, jadi diberi papan panah. */
const SIGN_RADIUS = 62;
/** Jalan dipotong per sekian sampel (~2 m), supaya bagian di belakang kamera tidak ikut digambar. */
const CHUNK = 56;
/** Aspal berganti kerikil sejauh ini sebelum dan sesudah batasnya. */
const GRAVEL_FADE = 7;
const GRAVEL = 0x9c8f7c;

const UP = new Vector3(0, 1, 0);
const color = (hex: number) => new Color(hex);

/** Titik di samping garis tengah, pada ketinggian `lift` di atas jalan. */
function edge(track: Track, index: number, offset: number, lift: number): Vector3 {
  const s = track.sample(index);
  return s.position.clone().addScaledVector(s.right, offset).setY(s.position.y + lift);
}

/** Seberapa penuh kerikil menutupi jalan di sebuah sampel: 1 = kerikil, 0 = aspal. Ujungnya menipis, kecuali yang bertemu jembatan. */
function gravelAt(track: Track, index: number): number {
  const at = index * track.spacing;
  let cover = 0;
  for (const { from, to, surface } of track.definition.stretches ?? []) {
    if (surface !== 'gravel') continue;
    const start = MathUtils.smoothstep(at, from - GRAVEL_FADE, from + GRAVEL_FADE);
    const end = track.sample(Math.round((to + 4) / track.spacing)).onBridge ? (at <= to + 4 ? 1 : 0) : 1 - MathUtils.smoothstep(at, to - GRAVEL_FADE, to + GRAVEL_FADE);
    cover = Math.max(cover, start * end);
  }
  return cover;
}

function makeTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  draw(c);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  redrawable(() => draw(c), texture);
  return texture;
}

function texturedMaterial(kind: GroundKind, bump: number, options: ConstructorParameters<typeof MeshStandardMaterial>[0]): MeshStandardMaterial {
  const { map, normalMap, gain } = groundTexture(kind);
  const material = new MeshStandardMaterial({ map, normalMap, normalScale: new Vector2(bump, bump), vertexColors: true, ...options });
  material.color.setScalar(gain);
  return material;
}

/** Arah tegak lurus permukaan jalan, supaya tanjakan menerima cahaya dengan benar. */
function roadNormal(track: Track, index: number): Vector3 {
  const { grade, tangent } = track.sample(index);
  if (grade === 0) return UP;
  const flat = Math.hypot(tangent.x, tangent.z);
  return new Vector3((-grade * tangent.x) / flat, 1, (-grade * tangent.z) / flat).normalize();
}

type CrossSection = [offset: number, lift: number, color: Color, alpha?: number][];

/** Membangun seluruh jalan dari data lintasan: permukaan, garis, curb, rintangan, pagar, panah, dan gerbang. */
export function buildTrackMesh(track: Track, sway?: BridgeSway): Group {
  const group = new Group();
  const theme: Theme = THEMES[track.definition.theme];
  const { definition } = track;
  const roadKind = groundTexture(theme.roadKind);
  const patchKinds = [...new Set((definition.patches ?? []).map((patch) => patch.surface))];

  const sandyRoad = theme.roadKind === 'sand';
  const materials = {
    road: texturedMaterial(theme.roadKind, sandyRoad ? 0.85 : 0.55, { roughness: theme.roadKind === 'soil' || sandyRoad ? 0.96 : 0.86 }),
    shoulder: groundMaterial(theme.groundKind),
    wood: texturedMaterial('wood', 0.8, { roughness: 0.85 }),
    hanging: sway?.apply(texturedMaterial('wood', 0.8, { roughness: 0.85 })),
    rail: theme.railKind === 'wood'
      ? texturedMaterial('wood', 0.8, { roughness: 0.9, side: DoubleSide })
      : new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.35, side: DoubleSide }),
  };
  const gravel = definition.stretches && {
    solid: texturedMaterial('gravel', 1, { roughness: 1 }),
    // Kerikil tipis yang berserakan di atas aspal.
    scatter: texturedMaterial('gravel', 1, { roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  };
  const patchMaterials = new Map<SurfaceName, Material>(
    patchKinds.map((name) => {
      const { kind, roughness, bump } = PATCHES[name]!;
      return [name, texturedMaterial(kind, bump, { roughness, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })];
    }),
  );

  const sectionPoints = (index: number, section: CrossSection): RibbonPoint[] => {
    const normal = roadNormal(track, index);
    return section.map(([offset, lift, tint, alpha]) => ({ position: edge(track, index, offset, lift), normal, color: tint, alpha }));
  };
  const hilly = track.samples.some(({ position }) => position.y !== 0);
  const shoulderColor = color(theme.shoulder);
  const roadColor = color(theme.road);
  /** Debu dari bahu jalan yang terbawa ke tepi aspal. */
  const dusty = roadColor.clone().lerp(shoulderColor, 0.4);
  const verge = shoulderColor.clone().lerp(roadColor, 0.38);
  const lineColor = color(theme.line);
  const curbs = theme.curb.map(color);

  /** Aspal atau jalan pasir: padat dan lebih gelap di dua jalur ban, berdebu atau bergunduk halus di tepinya. */
  const roadSection = (i: number): CrossSection => {
    const { halfWidth: half, position } = track.sample(i);
    if (sandyRoad) {
      const ripple = 0.91 + noise(position.x / 11 + 50, position.z / 11 + 50) * 0.18;
      const base = roadColor.clone().multiplyScalar(ripple);
      const rut = base.clone().multiplyScalar(0.84);
      const crest = base.clone().lerp(shoulderColor, 0.48).multiplyScalar(1.05);
      const cells: [number, number, Color][] = [
        [-1, 0.015, verge], [-0.9, 0.055, crest], [-0.64, -0.02, rut], [-0.36, -0.02, rut], [-0.1, 0.03, crest],
        [0.1, 0.03, crest], [0.36, -0.02, rut], [0.64, -0.02, rut], [0.9, 0.055, crest], [1, 0.015, verge],
      ];
      return cells.map(([t, lift, tint]) => [t * half, lift, tint]);
    }
    const patchy = 0.93 + noise(position.x / 9 + 90, position.z / 9 + 90) * 0.14;
    const base = roadColor.clone().multiplyScalar(patchy);
    const worn = base.clone().multiplyScalar(0.84);
    const cells: [number, Color][] = [[-1, dusty], [-0.86, base], [-0.6, worn], [-0.4, worn], [-0.18, base], [0.18, base], [0.4, worn], [0.6, worn], [0.86, base], [1, dusty]];
    return cells.map(([t, tint]) => [t * half, 0, tint]);
  };
  /** Kerikil: padat dan terang di jalur ban, menumpuk di tengah dan di tepi. */
  const gravelSection = (i: number, cover: number): CrossSection => {
    const { halfWidth: half, position } = track.sample(i);
    const base = color(GRAVEL).multiplyScalar(0.9 + noise(position.x / 11 + 30, position.z / 11 + 30) * 0.2);
    const packed = base.clone().lerp(shoulderColor, 0.25).multiplyScalar(1.1);
    const loose = base.clone().multiplyScalar(0.84);
    const cells: [number, number, Color][] = [
      [-1, 0.01, verge], [-0.88, 0.05, loose], [-0.66, 0, packed], [-0.36, 0, packed], [-0.1, 0.04, loose],
      [0.1, 0.04, loose], [0.36, 0, packed], [0.66, 0, packed], [0.88, 0.05, loose], [1, 0.01, verge],
    ];
    return cells.map(([t, lift, tint], k) => {
      const alpha = cover === 1 ? 1 : MathUtils.clamp(cover * 1.7 - noise(i / 1.7 + 12, k * 1.9 + 4) * 0.7, 0, 1);
      return [t * half, 0.015 + lift * cover, tint, alpha];
    });
  };
  const shoulderSection = (i: number, side: number): CrossSection => {
    const { halfWidth: half, barrier } = track.sample(i);
    const cells: CrossSection = [
      [side * (half - 0.05), -0.015, verge],
      [side * Math.min(half + 1.3, barrier), -0.03, shoulderColor],
      [side * (barrier + 0.8), -0.1, shoulderColor],
    ];
    // Di map berbukit bahunya diteruskan ke bawah, menjadi bibir jurang yang masuk ke dalam tanah.
    if (hilly) cells.push([side * (barrier + 1.7), -1, shoulderColor], [side * (barrier + 2.7), -6.5, shoulderColor]);
    return side < 0 ? cells.reverse() : cells;
  };

  const rail = theme.railKind === 'wood' ? LOG : W_BEAM;
  const railColors = theme.rail.map(color);
  const plankRail = color(PLANKS[1]);
  const railSection = (i: number, side: number, tint: Color): RibbonPoint[] => {
    const { barrier, right } = track.sample(i);
    const points = rail.map(({ out, y, normalOut, normalY }) => ({
      position: edge(track, i, side * (barrier + out), y),
      normal: right.clone().multiplyScalar(side * normalOut).setY(normalY).normalize(),
      color: tint,
    }));
    // Urutannya menentukan sisi mana yang dianggap depan: selalu yang menghadap jalan.
    return side < 0 ? points.reverse() : points;
  };

  const total = track.samples.length;
  for (let from = 0; from < total; from += CHUNK) {
    const road = new RibbonBatch(roadKind.meters);
    const shoulder = new RibbonBatch(groundTexture(theme.groundKind).meters);
    const stones = new RibbonBatch(gravel ? groundTexture('gravel').meters : 1);
    const scatter = new RibbonBatch(gravel ? groundTexture('gravel').meters : 1);
    const wood = new RibbonBatch(groundTexture('wood').meters);
    const hanging = new RibbonBatch(groundTexture('wood').meters);
    const rails = new RibbonBatch(groundTexture('wood').meters);
    const patches = new Map(patchKinds.map((name) => [name, new RibbonBatch(groundTexture(PATCHES[name]!.kind).meters)]));

    for (let i = from; i < Math.min(from + CHUNK, total); i++) {
      const s = track.sample(i);
      const next = track.sample(i + 1);
      const band = (batch: RibbonBatch, at: (half: number) => [number, number], lift: [number, number], tint: Color) =>
        batch.bridge(
          sectionPoints(i, at(s.halfWidth).map((offset, k) => [offset, lift[k], tint])),
          sectionPoints(i + 1, at(next.halfWidth).map((offset, k) => [offset, lift[k], tint])),
        );

      if (s.onBridge) {
        addPlanks(track, i, track.isSuspended(i) ? hanging : wood);
      } else {
        const [cover, ahead] = [gravelAt(track, i), gravelAt(track, i + 1)];
        const solid = cover === 1 && ahead === 1;
        if (cover > 0 || ahead > 0) (solid ? stones : scatter).bridge(sectionPoints(i, gravelSection(i, cover)), sectionPoints(i + 1, gravelSection(i + 1, ahead)));
        if (!solid) road.bridge(sectionPoints(i, roadSection(i)), sectionPoints(i + 1, roadSection(i + 1)));
        for (const side of [-1, 1]) {
          shoulder.bridge(sectionPoints(i, shoulderSection(i, side)), sectionPoints(i + 1, shoulderSection(i + 1, side)));
        }
        // Jalan kerikil dan jalan pasir murni tidak punya garis cat maupun curb aspal.
        const painted = cover <= 0.3 && !sandyRoad;
        if (painted && Math.abs(s.curvature) > 1 / CURB_RADIUS) {
          band(road, (half) => [-half - 0.5, -half + 0.4], [0.07, 0.02], curbs[i % 2]);
          band(road, (half) => [half - 0.4, half + 0.5], [0.02, 0.07], curbs[i % 2]);
        } else if (painted) {
          band(road, (half) => [-half + 0.35, -half + 0.6], [0.02, 0.02], lineColor);
          band(road, (half) => [half - 0.6, half - 0.35], [0.02, 0.02], lineColor);
        }
        if (painted && i % 5 < 2) band(road, () => [-0.12, 0.12], [0.02, 0.02], lineColor);
      }

      for (const patch of definition.patches ?? []) {
        const [start, end] = [i, i + 1].map((k) => patchSection(track, patch, k));
        if (start && end) patches.get(patch.surface)!.bridge(sectionPoints(i, start), sectionPoints(i + 1, end));
      }

      // Jembatan gantung punya pagar tali sendiri.
      if (track.isSuspended(i)) continue;
      for (const side of [-1, 1]) {
        const midA = edge(track, i, side * s.barrier, 0);
        const midB = edge(track, i + 1, side * next.barrier, 0);
        if (track.insideShortcut((midA.x + midB.x) / 2, (midA.z + midB.z) / 2, -0.12)) continue;
        const tint = s.onBridge ? plankRail : railColors[i % 6 < 3 ? 0 : 1];
        rails.bridge(railSection(i, side, tint), railSection(i + 1, side, tint));
      }
    }

    const add = (batch: RibbonBatch, material: Material, castShadow = false) => {
      if (batch.empty) return;
      const mesh = batch.build(material);
      mesh.receiveShadow = true;
      mesh.castShadow = castShadow;
      group.add(mesh);
    };
    add(shoulder, materials.shoulder);
    add(road, materials.road);
    if (gravel) {
      add(stones, gravel.solid);
      add(scatter, gravel.scatter);
    }
    add(wood, materials.wood, true);
    // Tidak membuat bayangan: bayangannya akan jatuh ke papannya sendiri saat bergoyang.
    if (materials.hanging) add(hanging, materials.hanging);
    add(rails, materials.rail, true);
    for (const [name, batch] of patches) add(batch, patchMaterials.get(name)!);
  }

  if (sway) for (const bridge of definition.bridges ?? []) if (bridge.suspended) group.add(buildSuspensionBridge(track, bridge, sway));
  for (const sc of track.shortcuts) group.add(buildShortcutMesh(track, sc, theme, materials, hilly));
  group.add(...buildPebbleClusters(track), buildPosts(track, theme), ...buildCornerSigns(track), buildStartGate(track));
  return group;
}

const SHORTCUT_KIND: Partial<Record<SurfaceName, { kind: GroundKind; color: number }>> = {
  gravel: { kind: 'gravel', color: GRAVEL },
  dirt: { kind: 'soil', color: 0x7d6549 },
  sandRoad: { kind: 'sand', color: 0xd49a56 },
  wetSand: { kind: 'sand', color: 0x9a7443 },
  sidewalk: { kind: 'pavement', color: 0x7b7888 },
  ice: { kind: 'snow', color: 0xb6dfee },
};

/** Membangun permukaan, bahu, pagar, dan patok penanda untuk satu jalur pintas bercabang. */
function buildShortcutMesh(
  track: Track,
  shortcut: BuiltShortcut,
  theme: Theme,
  materials: { shoulder: Material; wood: Material; rail: Material },
  hilly: boolean,
): Group {
  const group = new Group();
  const { samples, definition: sc } = shortcut;
  const shoulderColor = color(theme.shoulder);
  const rail = theme.railKind === 'wood' ? LOG : W_BEAM;
  const railColors = theme.rail.map(color);
  const plankRail = color(PLANKS[1]);

  const sampleEdge = (s: TrackSample, offset: number, lift: number) =>
    s.position.clone().addScaledVector(s.right, offset).setY(s.position.y + lift);
  const sampleNormal = ({ grade, tangent }: TrackSample) => {
    if (grade === 0) return UP;
    const flat = Math.hypot(tangent.x, tangent.z);
    return new Vector3((-grade * tangent.x) / flat, 1, (-grade * tangent.z) / flat).normalize();
  };
  const pointsAt = (s: TrackSample, section: CrossSection): RibbonPoint[] => {
    const normal = sampleNormal(s);
    return section.map(([offset, lift, tint, alpha]) => ({ position: sampleEdge(s, offset, lift), normal, color: tint, alpha }));
  };

  const isWood = sc.surface === 'wood';
  const surfaceRecipe = SHORTCUT_KIND[sc.surface] ?? { kind: theme.roadKind, color: theme.road };
  const roadMaterial = isWood ? materials.wood : texturedMaterial(surfaceRecipe.kind, 0.9, { roughness: 0.94 });
  const baseColor = color(surfaceRecipe.color);
  const verge = shoulderColor.clone().lerp(baseColor, 0.42);

  const road = new RibbonBatch(groundTexture(isWood ? 'wood' : surfaceRecipe.kind).meters);
  const shoulder = new RibbonBatch(groundTexture(theme.groundKind).meters);
  const rails = new RibbonBatch(groundTexture('wood').meters);

  const scRoadSection = (s: TrackSample): CrossSection => {
    const half = s.halfWidth;
    const tone = baseColor.clone().multiplyScalar(0.9 + noise(s.position.x / 9 + 25, s.position.z / 9 + 25) * 0.2);
    const rut = tone.clone().multiplyScalar(0.85);
    return [
      [-half, 0.02, verge],
      [-half * 0.55, 0.025, rut],
      [0, 0.035, tone],
      [half * 0.55, 0.025, rut],
      [half, 0.02, verge],
    ];
  };
  const scShoulderSection = (s: TrackSample, side: number): CrossSection => {
    const cells: CrossSection = [
      [side * (s.halfWidth - 0.05), 0.01, verge],
      [side * s.barrier, -0.04, shoulderColor],
      [side * (s.barrier + 0.75), -0.12, shoulderColor],
    ];
    if (hilly) cells.push([side * (s.barrier + 1.6), -1, shoulderColor], [side * (s.barrier + 2.6), -6.5, shoulderColor]);
    return side < 0 ? cells.reverse() : cells;
  };
  const scRailSection = (s: TrackSample, side: number, tint: Color): RibbonPoint[] => {
    const points = rail.map(({ out, y, normalOut, normalY }) => ({
      position: sampleEdge(s, side * (s.barrier + out), y),
      normal: s.right.clone().multiplyScalar(side * normalOut).setY(normalY).normalize(),
      color: tint,
    }));
    return side < 0 ? points.reverse() : points;
  };

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    if (isWood) {
      const boards = 4;
      for (let k = 0; k < boards; k++) {
        const n = i * boards + k;
        const tint = color(PLANKS[(n * 7) % PLANKS.length]).multiplyScalar(0.88 + ((n * 37) % 10) / 40);
        const lift = 0.02 + ((n * 13) % 5) * 0.005;
        const [from, to] = [(k + 0.05) / boards, (k + 0.93) / boards].map((t) =>
          [-1, 1].map((side): RibbonPoint => ({
            position: sampleEdge(a, side * (a.barrier + 0.25), lift).lerp(sampleEdge(b, side * (b.barrier + 0.25), lift), t),
            normal: UP,
            color: tint,
          })),
        );
        road.bridge(from, to);
      }
    } else {
      road.bridge(pointsAt(a, scRoadSection(a)), pointsAt(b, scRoadSection(b)));
      for (const side of [-1, 1]) shoulder.bridge(pointsAt(a, scShoulderSection(a, side)), pointsAt(b, scShoulderSection(b, side)));
    }

    for (const side of [-1, 1]) {
      const mid = sampleEdge(a, side * a.barrier, 0).lerp(sampleEdge(b, side * b.barrier, 0), 0.5);
      if (track.insideMain(mid.x, mid.z, -0.12)) continue;
      const tint = isWood ? plankRail : railColors[i % 6 < 3 ? 0 : 1];
      rails.bridge(scRailSection(a, side, tint), scRailSection(b, side, tint));
    }
  }

  for (const [batch, material, shadow] of [
    [shoulder, materials.shoulder, false],
    [road, roadMaterial, isWood],
    [rails, materials.rail, true],
  ] as const) {
    if (batch.empty) continue;
    const mesh = batch.build(material);
    mesh.receiveShadow = true;
    mesh.castShadow = shadow;
    group.add(mesh);
  }

  // Patok kuning-oranye di mulut masuk jalur pintas sebagai isyarat visual bagi pemain yang jeli.
  const entry = samples[Math.min(3, samples.length - 1)];
  const markerMat = new MeshStandardMaterial({ color: 0xffb830, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const pos = sampleEdge(entry, side * (entry.halfWidth + 0.45), 0.65);
    if (track.insideMain(pos.x, pos.z, -1.5)) continue;
    const bollard = new Mesh(new CylinderGeometry(0.13, 0.15, 1.3, 10), markerMat);
    bollard.position.copy(pos);
    bollard.castShadow = true;
    group.add(bollard);
  }
  return group;
}

/** Batu dan kerikil besar 3D yang tertanam menonjol di area jalan berkerikil besar. */
function buildPebbleClusters(track: Track): InstancedMesh[] {
  const patches = (track.definition.patches ?? []).filter(({ surface }) => surface === 'pebbles');
  if (patches.length === 0) return [];

  const shapes = [
    rock(0x9b8066, 11, { squash: 0.54, detail: 2 }),
    rock(0x7d654e, 17, { squash: 0.48, detail: 2 }),
    rock(0xb29577, 23, { squash: 0.6, detail: 2 }),
  ];
  const material = new MeshLambertMaterial({ vertexColors: true });
  const random = seededRandom(41);
  const cellSize = 240;
  const buckets = new Map<string, Matrix4[]>();
  const rotation = new Quaternion();
  const scale = new Vector3();
  const position = new Vector3();
  const right = new Vector3();

  let count = 0;
  for (const patch of patches) {
    const step = 1.45;
    for (let along = -patch.length * 0.44; along <= patch.length * 0.44; along += step) {
      const distance = (patch.at + along + track.length) % track.length;
      const halfSpan = track.patchHalfWidth(patch, distance) - 0.38;
      if (halfSpan <= 0.25) continue;

      const exact = distance / track.spacing;
      const idx = Math.floor(exact);
      const frac = exact - idx;
      const a = track.sample(idx);
      const b = track.sample(idx + 1);
      const halfRoad = MathUtils.lerp(a.halfWidth, b.halfWidth, frac) - 0.55;

      const stonesHere = Math.max(2, Math.round(halfSpan * 1.15));
      for (let s = 0; s < stonesHere; s++) {
        const lane = ((s + 0.18 + random() * 0.64) / stonesHere) * 2 - 1;
        const lateral = MathUtils.clamp(patch.lateral + lane * halfSpan, -halfRoad, halfRoad);
        const jitterAlong = (random() - 0.5) * step * 0.8;
        const d2 = (distance + jitterAlong + track.length) % track.length;
        const inside = track.patchHalfWidth(patch, d2);
        if (Math.abs(lateral - patch.lateral) >= inside - 0.2) continue;

        const e2 = d2 / track.spacing;
        const i2 = Math.floor(e2);
        const f2 = e2 - i2;
        const s0 = track.sample(i2);
        const s1 = track.sample(i2 + 1);
        position.copy(s0.position).lerp(s1.position, f2);
        right.copy(s0.right).lerp(s1.right, f2).normalize();
        position.addScaledVector(right, lateral);

        // Batu lebih besar di tengah hamparan, mengecil di tepinya.
        const fullness = 1 - Math.min(1, Math.abs(lateral - patch.lateral) / Math.max(0.5, inside));
        const width = (0.24 + random() * 0.34) * (0.72 + fullness * 0.45);
        const height = width * (0.36 + random() * 0.22);
        position.y += 0.03 + fullness * 0.03;

        rotation.setFromAxisAngle(UP, random() * Math.PI * 2);
        scale.set(width, height, width * (0.78 + random() * 0.42));
        const matrix = new Matrix4().compose(position, rotation, scale);
        const kind = count++ % shapes.length;
        const key = `${kind}:${Math.floor(position.x / cellSize)},${Math.floor(position.z / cellSize)}`;
        const list = buckets.get(key);
        if (list) list.push(matrix);
        else buckets.set(key, [matrix]);
      }
    }
  }

  const meshes: InstancedMesh[] = [];
  for (const [key, matrices] of buckets) {
    const kind = Number(key.split(':')[0]);
    const mesh = new InstancedMesh(shapes[kind], material, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);
  }
  return meshes;
}

interface RailPoint {
  out: number;
  y: number;
  normalOut: number;
  normalY: number;
}

/** Penampang pagar baja jalan raya: dua gelombang yang menonjol ke arah jalan. */
const W_BEAM: RailPoint[] = Array.from({ length: 13 }, (_, i) => {
  const t = i / 12;
  const slope = Math.sin(t * Math.PI * 4) * 0.9;
  return { out: -0.04 + Math.cos(t * Math.PI * 4) * 0.04, y: 0.42 + t * 0.44, normalOut: -1, normalY: -slope };
});

/** Batang kayu bundar. */
const LOG: RailPoint[] = Array.from({ length: 9 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2;
  return { out: -Math.cos(angle) * 0.13, y: 0.66 + Math.sin(angle) * 0.13, normalOut: -Math.cos(angle), normalY: Math.sin(angle) };
});

/** Lima papan per sampel, masing-masing dengan warna dan tinggi yang sedikit berbeda. */
function addPlanks(track: Track, i: number, wood: RibbonBatch): void {
  const [a, b] = [track.sample(i), track.sample(i + 1)];
  const boards = 5;
  for (let k = 0; k < boards; k++) {
    const n = i * boards + k;
    const tint = color(PLANKS[(n * 7) % PLANKS.length]).multiplyScalar(0.88 + ((n * 37) % 10) / 40);
    const lift = ((n * 13) % 5) * 0.006;
    const [from, to] = [(k + 0.04) / boards, (k + 0.94) / boards].map((t) =>
      [-1, 1].map((side): RibbonPoint => ({
        position: edge(track, i, side * (a.barrier + 0.35), lift).lerp(edge(track, i + 1, side * (b.barrier + 0.35), lift), t),
        normal: UP,
        color: tint,
      })),
    );
    wood.bridge(from, to);
  }
}

/** Penampang rintangan: pekat di tengah, memudar di tepi. Batas fisikanya tepat di tengah pudaran. */
function patchSection(track: Track, patch: Patch, i: number): CrossSection | null {
  const distance = i * track.spacing;
  // Diperpanjang satu sampel di kedua ujung supaya tidak berakhir mendadak.
  const inside = Math.max(track.patchHalfWidth(patch, distance), 0);
  const near = Math.max(track.patchHalfWidth(patch, distance - track.spacing), track.patchHalfWidth(patch, distance + track.spacing));
  if (inside === 0 && near === 0) return null;
  const { color: hex, lift, alpha } = PATCHES[patch.surface]!;
  const { halfWidth: half } = track.sample(i);
  const tint = color(hex);
  const rim = tint.clone().multiplyScalar(1.12);
  const fade = 0.7;
  return [-1, -0.55, 0, 0.55, 1].flatMap((t): CrossSection => {
    const wobble = (noise(i / 2.5 + 40, t * 9 + patch.at) - 0.5) * 0.7;
    const clip = (offset: number) => MathUtils.clamp(patch.lateral + offset, -half, half);
    if (Math.abs(t) < 1) return [[clip(t * inside), 0.03 + lift * (1 - t * t) * Math.min(1, inside), tint, inside > 0 ? alpha : 0]];
    const outer: CrossSection[number] = [clip(t * (inside + fade + wobble)), 0.025, rim, 0];
    const inner: CrossSection[number] = [clip(t * Math.max(0, inside - fade)), 0.03, tint, inside > 0 ? alpha : 0];
    return t < 0 ? [outer, inner] : [inner, outer];
  });
}

function buildPosts(track: Track, theme: Theme): InstancedMesh {
  const every = 3;
  const positions: Vector3[] = [];
  for (let index = 0; index < track.samples.length; index += every) {
    if (track.isSuspended(index)) continue;
    const { barrier } = track.sample(index);
    for (const side of [-1, 1]) {
      const p = edge(track, index, side * (barrier + 0.14), 0.4);
      if (!track.insideShortcut(p.x, p.z, -0.1)) positions.push(p);
    }
  }
  for (const { samples } of track.shortcuts) {
    for (let i = 1; i < samples.length - 1; i += every) {
      const s = samples[i];
      for (const side of [-1, 1]) {
        const p = s.position.clone().addScaledVector(s.right, side * (s.barrier + 0.14)).setY(s.position.y + 0.4);
        if (!track.insideMain(p.x, p.z, -0.1)) positions.push(p);
      }
    }
  }
  const posts = new InstancedMesh(
    new CylinderGeometry(0.085, 0.095, 1, 10),
    theme.railKind === 'wood'
      ? new MeshStandardMaterial({ color: 0x6b5238, roughness: 0.95 })
      : new MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.45, metalness: 0.7 }),
    positions.length,
  );
  const matrix = new Matrix4();
  positions.forEach((p, i) => posts.setMatrixAt(i, matrix.setPosition(p)));
  posts.castShadow = true;
  return posts;
}

/** Papan panah di sisi luar tikungan, supaya pemain tahu kapan harus mengerem. */
function buildCornerSigns(track: Track): InstancedMesh[] {
  const geometry = new PlaneGeometry(3, 1.5);
  const material = (toRight: boolean) =>
    new MeshLambertMaterial({
      side: DoubleSide,
      map: makeTexture(512, 256, (c) => {
        c.scale(2, 2);
        c.fillStyle = '#ffcf33';
        c.fillRect(0, 0, 256, 128);
        c.strokeStyle = '#22252b';
        c.lineWidth = 24;
        for (const x of [70, 150]) {
          c.beginPath();
          c.moveTo(toRight ? x : 256 - x, 18);
          c.lineTo(toRight ? x + 42 : 256 - x - 42, 64);
          c.lineTo(toRight ? x : 256 - x, 110);
          c.stroke();
        }
      }),
    });
  const boards: Record<'left' | 'right', Matrix4[]> = { left: [], right: [] };
  const board = new Object3D();
  let lastSign = -Infinity;
  track.samples.forEach((s, i) => {
    if (Math.abs(s.curvature) < 1 / SIGN_RADIUS || (i - lastSign) * track.spacing < 9) return;
    lastSign = i;
    const turnsRight = s.curvature > 0;
    const outside = turnsRight ? -1 : 1;
    board.position.copy(edge(track, i, outside * (s.barrier + 1), 1.7));
    // Menghadap ke mobil yang datang, sedikit ke arah dalam tikungan.
    const facing = s.tangent.clone().negate().addScaledVector(s.right, -outside * 0.8);
    board.rotation.y = Math.atan2(facing.x, facing.z);
    board.updateMatrix();
    boards[turnsRight ? 'right' : 'left'].push(board.matrix.clone());
  });

  return (['left', 'right'] as const).map((direction) => {
    const matrices = boards[direction];
    const mesh = new InstancedMesh(geometry, material(direction === 'right'), matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = true;
    return mesh;
  });
}

function buildStartGate(track: Track): Group {
  const group = new Group();
  const start = track.sample(0);
  const half = start.halfWidth;
  group.position.copy(start.position);
  group.rotation.y = Math.atan2(start.tangent.x, start.tangent.z);

  // Garis start kotak-kotak.
  const checker = makeTexture(448, 64, (c) => {
    for (let x = 0; x < 14; x++) {
      for (let y = 0; y < 2; y++) {
        c.fillStyle = (x + y) % 2 ? '#111318' : '#ffffff';
        c.fillRect(x * 32, y * 32, 32, 32);
      }
    }
  });
  const line = new Mesh(new PlaneGeometry(half * 2, 2), new MeshLambertMaterial({ map: checker }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.03;
  line.receiveShadow = true;

  const pillarMaterial = new MeshStandardMaterial({ color: 0xd8423a, roughness: 0.35 });
  for (const side of [-1, 1]) {
    const pillar = new Mesh(tube(0.36, 0.42, 7), pillarMaterial);
    pillar.position.set(side * (start.barrier + 0.7), 3.5, 0);
    pillar.castShadow = true;
    group.add(pillar);
  }
  const width = start.barrier * 2 + 2.1;
  const banner = makeTexture(2048, 192, (c) => {
    c.fillStyle = '#d8423a';
    c.fillRect(0, 0, 2048, 192);
    c.fillStyle = '#fff';
    c.font = '900 144px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text.world.gate, 1024, 104);
  });
  const beam = new Mesh(new BoxGeometry(width, 2, 0.5), new MeshStandardMaterial({ map: banner, roughness: 0.45 }));
  beam.position.y = 7;
  beam.castShadow = true;
  group.add(line, beam);
  return group;
}
