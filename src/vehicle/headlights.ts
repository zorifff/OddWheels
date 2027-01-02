import {
  AdditiveBlending,
  Box3,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SphereGeometry,
  type Object3D,
} from 'three';
import { glowMaterial } from '../track/scenery/SceneryKit';

export interface VehicleLights {
  readonly group: Group;
  /** Mengatur nyala lampu depan (senja/malam) dan lampu rem belakang. */
  update(headlightsOn: boolean, braking: boolean): void;
}

const BULB = new SphereGeometry(0.09, 10, 8);
const TAIL_BULB = new SphereGeometry(0.075, 10, 8);

function createBeamGeometry(): ConeGeometry {
  const length = 11.5;
  const cone = new ConeGeometry(2.1, length, 16, 1, true);
  // Puncak kerucut di titik lampu (0,0,0), melebar ke depan (+Z) dan sedikit turun ke jalan.
  cone.translate(0, -length / 2, 0);
  cone.rotateX(-Math.PI / 2 + 0.08);
  const { position } = cone.attributes;
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i);
    // Terang di dekat lampu, memudar halus sampai habis di ujung sorotan.
    const fade = Math.max(0, 1 - z / length) ** 1.8;
    colors.push(1 * fade, 0.93 * fade, 0.74 * fade);
  }
  cone.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return cone;
}

let sharedBeam: ConeGeometry | undefined;
let sharedBeamMat: MeshBasicMaterial | undefined;
let sharedHeadMat: MeshBasicMaterial | undefined;

/**
 * Memasang lampu depan, sorot kerucut cahaya, genangan terang di jalan, dan lampu rem belakang
 * secara otomatis mengikuti ukuran bodi kendaraan mana pun.
 */
export function attachVehicleLights(root: Object3D, stance: number): VehicleLights {
  const bounds = new Box3().setFromObject(root);
  const frontZ = Math.max(0.45, bounds.max.z - 0.06);
  const rearZ = Math.min(-0.45, bounds.min.z + 0.06);
  const lampY = MathUtils.clamp(bounds.max.y * 0.42, 0.48, 1.15);
  const wide = stance >= 0.6;
  const offsets = wide ? [-Math.min(stance * 0.7, Math.max(0.35, bounds.max.x * 0.65)), Math.min(stance * 0.7, Math.max(0.35, bounds.max.x * 0.65))] : [0];

  sharedBeam ??= createBeamGeometry();
  sharedBeamMat ??= new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.16,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  sharedHeadMat ??= new MeshBasicMaterial({ color: 0xfff6dc });

  const group = new Group();
  const frontGroup = new Group();
  const haloMat = glowMaterial(0xffe7ad, 0.75);
  haloMat.side = DoubleSide;

  for (const x of offsets) {
    const bulb = new Mesh(BULB, sharedHeadMat);
    bulb.position.set(x, lampY, frontZ);
    const halo = new Mesh(new PlaneGeometry(0.75, 0.75), haloMat);
    halo.position.set(x, lampY, frontZ + 0.05);
    const beam = new Mesh(sharedBeam, sharedBeamMat);
    beam.position.set(x, lampY, frontZ + 0.05);
    frontGroup.add(bulb, halo, beam);
  }

  // Genangan cahaya di permukaan jalan tepat di depan kendaraan.
  const pool = new Mesh(new PlaneGeometry(wide ? 7.4 : 5.4, 14).rotateX(-Math.PI / 2), glowMaterial(0xffe3a8, 0.3));
  pool.position.set(0, 0.06, frontZ + 7.2);
  frontGroup.add(pool);

  // Lampu belakang: redup saat malam, menyala merah terang setiap kali mengerem.
  const tailMat = new MeshBasicMaterial({ color: 0xff2b22, transparent: true, opacity: 0.9 });
  const brakeGlowMat = glowMaterial(0xff2b22, 0.75);
  brakeGlowMat.side = DoubleSide;
  const tailGroup = new Group();
  const brakeHalos: Mesh[] = [];
  for (const x of offsets) {
    const tail = new Mesh(TAIL_BULB, tailMat);
    tail.position.set(x, lampY * 0.92, rearZ);
    const flare = new Mesh(new PlaneGeometry(0.72, 0.72), brakeGlowMat);
    flare.position.set(x, lampY * 0.92, rearZ - 0.05);
    brakeHalos.push(flare);
    tailGroup.add(tail, flare);
  }

  group.add(frontGroup, tailGroup);
  frontGroup.visible = false;
  tailGroup.visible = false;
  root.add(group);

  return {
    group,
    update(headlightsOn, braking) {
      frontGroup.visible = headlightsOn;
      tailGroup.visible = headlightsOn || braking;
      tailMat.color.setHex(braking ? 0xff3b2f : 0x991612);
      for (const flare of brakeHalos) flare.visible = braking;
    },
  };
}
