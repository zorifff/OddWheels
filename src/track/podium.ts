import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';
import { box, tube } from '../core/smooth';
import type { Track } from './Track';

export interface PodiumStage {
  readonly group: Group;
  /** Titik berdiri juara 1, 2, dan 3 dalam ruang dunia, beserta arah hadapnya. */
  placeOnTrack(track: Track): { positions: [Vector3, Vector3, Vector3]; heading: number };
  /** Memutar piala emas perlahan setiap frame. */
  update(dt: number): void;
}

function numberPlaque(label: string, accent: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#162432';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = accent;
  c.lineWidth = 18;
  c.strokeRect(14, 14, 228, 228);
  c.fillStyle = accent;
  c.font = '900 164px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(label, 128, 138);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function buildGoldenTrophy(): Group {
  const trophy = new Group();
  const gold = new MeshStandardMaterial({ color: 0xffcf40, roughness: 0.2, metalness: 0.85 });
  const darkWood = new MeshStandardMaterial({ color: 0x3b2316, roughness: 0.65 });

  // Alas kayu piala dan cincin emasnya.
  const base = new Mesh(new CylinderGeometry(0.42, 0.5, 0.34, 24), darkWood);
  base.position.y = 0.17;
  const collar = new Mesh(new CylinderGeometry(0.36, 0.4, 0.1, 24), gold);
  collar.position.y = 0.38;

  // Batang dan cawan piala emas.
  const stem = new Mesh(tube(0.12, 0.2, 0.52), gold);
  stem.position.y = 0.66;
  const bowlBottom = new Mesh(new CylinderGeometry(0.52, 0.16, 0.55, 28), gold);
  bowlBottom.position.y = 1.16;
  const bowlTop = new Mesh(new CylinderGeometry(0.64, 0.52, 0.52, 28, 1, true), gold);
  bowlTop.position.y = 1.68;
  const rim = new Mesh(new TorusGeometry(0.64, 0.045, 12, 28).rotateX(Math.PI / 2), gold);
  rim.position.y = 1.94;

  // Dua telinga piala melengkung di kiri dan kanan.
  for (const side of [-1, 1]) {
    const handle = new Mesh(new TorusGeometry(0.28, 0.045, 12, 20, Math.PI * 1.15), gold);
    handle.position.set(side * 0.56, 1.56, 0);
    handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    handle.castShadow = true;
    trophy.add(handle);
  }

  for (const part of [base, collar, stem, bowlBottom, bowlTop, rim]) {
    part.castShadow = true;
    trophy.add(part);
  }
  return trophy;
}

/** Membangun panggung podium juara 1, 2, dan 3 beserta trofi emas berputar. */
export function createPodiumStage(): PodiumStage {
  const group = new Group();

  // Karpet merah perayaan di bawah ketiga panggung.
  const carpet = new Mesh(box(14.8, 0.14, 7.2, 0.15), new MeshStandardMaterial({ color: 0xb8292f, roughness: 0.85 }));
  carpet.position.y = 0.07;
  carpet.receiveShadow = true;
  group.add(carpet);

  const tiers: { x: number; z: number; height: number; radius: number; body: number; rim: number; accent: string; rank: string }[] = [
    { x: 0, z: 0.1, height: 1.35, radius: 2.35, body: 0xf6f1e4, rim: 0xffcf40, accent: '#ffd84d', rank: '1' },
    { x: -4.55, z: -0.25, height: 0.95, radius: 2.15, body: 0xe6ebf0, rim: 0xbac6d4, accent: '#dfe8f2', rank: '2' },
    { x: 4.55, z: -0.25, height: 0.65, radius: 2.15, body: 0xeadfd5, rim: 0xd18447, accent: '#e79b5e', rank: '3' },
  ];

  for (const tier of tiers) {
    const body = new Mesh(
      new CylinderGeometry(tier.radius, tier.radius * 1.04, tier.height, 32),
      new MeshStandardMaterial({ color: tier.body, roughness: 0.6 }),
    );
    body.position.set(tier.x, tier.height / 2 + 0.08, tier.z);
    body.castShadow = true;
    body.receiveShadow = true;

    const crown = new Mesh(
      new CylinderGeometry(tier.radius + 0.08, tier.radius + 0.08, 0.12, 32),
      new MeshStandardMaterial({ color: tier.rim, roughness: 0.32, metalness: 0.45 }),
    );
    crown.position.set(tier.x, tier.height + 0.08, tier.z);
    crown.receiveShadow = true;

    const plaqueSize = Math.min(0.85, tier.height * 0.72);
    const plaque = new Mesh(new PlaneGeometry(plaqueSize, plaqueSize), new MeshLambertMaterial({ map: numberPlaque(tier.rank, tier.accent) }));
    plaque.position.set(tier.x, tier.height * 0.54 + 0.08, tier.z + tier.radius + 0.06);

    group.add(body, crown, plaque);
  }

  // Pilar kecil di depan panggung juara 1 tempat piala emas berputar.
  const plinth = new Mesh(
    new CylinderGeometry(0.56, 0.64, 0.85, 24),
    new MeshStandardMaterial({ color: 0x1d2b38, roughness: 0.5 }),
  );
  plinth.position.set(2.35, 0.5, 2.25);
  plinth.castShadow = true;
  const trophy = buildGoldenTrophy();
  trophy.position.set(2.35, 0.92, 2.25);
  group.add(plinth, trophy);

  const localSlots = tiers.map((t) => new Vector3(t.x, t.height + 0.14, t.z)) as [Vector3, Vector3, Vector3];

  return {
    group,
    placeOnTrack(track) {
      // Ditaruh 30 meter di depan gerbang start agar latar lintasan tetap megah.
      const anchor = track.sample(Math.min(15, track.samples.length - 1));
      const heading = Math.atan2(anchor.tangent.x, anchor.tangent.z);
      group.position.copy(anchor.position);
      group.rotation.set(0, heading, 0);
      group.updateMatrixWorld(true);
      const positions = localSlots.map((slot) => slot.clone().applyMatrix4(group.matrixWorld)) as [Vector3, Vector3, Vector3];
      return { positions, heading };
    },
    update(dt) {
      trophy.rotation.y += dt * 1.1;
    },
  };
}
