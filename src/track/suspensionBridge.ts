import { Color, DoubleSide, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { bakeParts, part, type Paint } from '../core/parts';
import { box, tube } from '../core/smooth';
import type { BridgeSway } from './BridgeSway';
import { RibbonBatch, type RibbonPoint } from './RibbonBatch';
import type { Bridge, Track } from './Track';

const STEEL = 0x33383f;
const PAINT = 0xa8432a;
const ROPE = 0x8a7350;
const TIMBER = 0x5c422c;
/** Tinggi puncak menara dan titik terendah kabel, diukur dari lantai jembatan. */
const TOWER_TOP = 18;
const CABLE_LOW = 2.6;
const TOWER_FOOT = -15;
/** Kabel penahan ditanam sejauh ini di belakang menara. */
const ANCHOR = 34;
/** Letak kabel utama di luar pagar. */
const CABLE_OUT = 0.75;

/** Batang lurus di antara dua titik. */
function rod(from: Vector3, to: Vector3, radius: number, paint: Paint): Mesh {
  const span = to.clone().sub(from);
  const mesh = part(tube(radius, radius, span.length()), paint);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), span.normalize()));
  return mesh;
}

/**
 * Menara, kabel, tali penggantung, dan pagar jembatan gantung. Lantai papannya dibuat bersama jalan.
 * Semuanya dalam koordinat dunia, karena goyangannya dihitung dari letak setiap titik.
 */
export function buildSuspensionBridge(track: Track, bridge: Bridge, sway: BridgeSway): Group {
  const group = new Group();
  const first = Math.round(bridge.from / track.spacing);
  const last = Math.round(bridge.to / track.spacing);
  const beside = (index: number, offset: number, lift: number) => {
    const { position, right } = track.sample(index);
    return position.clone().addScaledVector(right, offset).setY(position.y + lift);
  };
  const out = track.sample(first + 4).barrier;
  const cableLift = (index: number) => {
    const t = ((index - first) / (last - first)) * 2 - 1;
    return CABLE_LOW + (TOWER_TOP - CABLE_LOW - 0.6) * t * t;
  };

  const cables = new RibbonBatch(1);
  const boards = new RibbonBatch(3);
  const loose = new Group();
  for (const side of [-1, 1]) {
    /** Penampang bundar sebuah tali yang menyusuri jembatan. */
    const strand = (index: number, offset: number, lift: number, radius: number, hex: number): RibbonPoint[] => {
      const { right } = track.sample(index);
      const color = new Color(hex);
      return Array.from({ length: 7 }, (_, k) => {
        const angle = (k / 6) * Math.PI * 2;
        const normal = right.clone().multiplyScalar(-Math.cos(angle)).setY(Math.sin(angle));
        return { position: beside(index, side * offset, lift).addScaledVector(normal, radius), normal, color };
      });
    };
    const board = (index: number, offset: number, low: number, high: number): RibbonPoint[] => {
      const normal = track.sample(index).right.clone().multiplyScalar(-side);
      return [low, high].map((lift) => ({ position: beside(index, side * offset, lift), normal, color: new Color(TIMBER) }));
    };
    for (let i = first; i < last; i++) {
      cables.bridge(strand(i, out + CABLE_OUT, cableLift(i), 0.13, STEEL), strand(i + 1, out + CABLE_OUT, cableLift(i + 1), 0.13, STEEL));
      for (const lift of [0.55, 0.88, 1.22]) cables.bridge(strand(i, out + 0.16, lift, 0.04, ROPE), strand(i + 1, out + 0.16, lift, 0.04, ROPE));
      // Papan penahan di kaki pagar, dan balok di bawah tepi lantai.
      boards.bridge(board(i, out + 0.14, 0.02, 0.32), board(i + 1, out + 0.14, 0.02, 0.32));
      boards.bridge(board(i, out + 0.4, -0.5, 0.03), board(i + 1, out + 0.4, -0.5, 0.03));
    }
    for (let i = first + 1; i < last; i += 2) {
      loose.add(rod(beside(i, side * (out + 0.2), -0.4), beside(i, side * (out + 0.2), 1.3), 0.07, TIMBER));
      loose.add(rod(beside(i, side * (out + 0.35), 0), beside(i, side * (out + CABLE_OUT), cableLift(i)), 0.028, STEEL));
    }
  }
  // Balok melintang di bawah papan, terlihat dari samping.
  for (let i = first + 1; i < last; i += 2) loose.add(rod(beside(i, -out - 0.5, -0.3), beside(i, out + 0.5, -0.3), 0.12, TIMBER));

  const steady = new Group();
  for (const [index, outward] of [[first, -1], [last, 1]]) {
    const leg = out + CABLE_OUT;
    const { tangent } = track.sample(index);
    const heading = Math.atan2(tangent.x, tangent.z);
    const beam = (lift: number, height: number) => {
      const mesh = part(box(leg * 2 + 1.2, height, 0.8, 0.2), PAINT);
      mesh.position.copy(beside(index, 0, lift));
      mesh.rotation.y = heading;
      return mesh;
    };
    steady.add(beam(8.6, 0.9), beam(TOWER_TOP - 1, 1.2));
    for (const side of [-1, 1]) {
      const post = part(box(1.15, TOWER_TOP - TOWER_FOOT, 1.15, 0.2), PAINT);
      post.position.copy(beside(index, side * (leg + 0.25), (TOWER_TOP + TOWER_FOOT) / 2));
      post.rotation.y = heading;
      const cap = part(box(1.6, 0.5, 1.6, 0.4), STEEL);
      cap.position.copy(beside(index, side * (leg + 0.25), TOWER_TOP + 0.2));
      cap.rotation.y = heading;
      steady.add(post, cap, rod(beside(index, side * leg, 9), beside(index, -side * leg, TOWER_TOP - 1.4), 0.16, PAINT));

      const far = index + Math.round((outward * ANCHOR) / track.spacing);
      const foot = beside(far, side * (track.sample(far).barrier + 1.1), -0.2);
      const block = part(box(1.8, 1.8, 2.8, 0.2), 0x9b978d);
      block.position.copy(foot);
      block.rotation.y = heading;
      steady.add(block, rod(beside(index, side * leg, TOWER_TOP - 0.6), foot.clone().setY(foot.y + 0.7), 0.13, STEEL));
    }
  }

  const finish = { vertexColors: true, roughness: 0.75 };
  const add = (mesh: Mesh, castShadow = true) => {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  add(cables.build(sway.apply(new MeshStandardMaterial(finish))));
  add(boards.build(sway.apply(new MeshStandardMaterial({ ...finish, side: DoubleSide }))), false);
  add(new Mesh(bakeParts(loose), sway.apply(new MeshStandardMaterial(finish))));
  add(new Mesh(bakeParts(steady), new MeshStandardMaterial({ ...finish, roughness: 0.55 })));
  return group;
}
