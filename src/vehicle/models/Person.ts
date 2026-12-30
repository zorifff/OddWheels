import { ConeGeometry, Group, Vector3, type Object3D } from 'three';
import { gloss, mergeParts, part } from '../../core/parts';
import { ball, box, ring, tube } from '../../core/smooth';

export interface PersonStyle {
  skin: number;
  shirt: number;
  pants: number;
  shoes: number;
  headwear: 'hair' | 'helmet' | 'topHat' | 'cap' | 'cowboy' | 'headband' | 'showerCap';
  accent: number;
}

/** Lengan atau kaki dengan dua ruas. Menggantung lurus ke bawah saat semua rotasi nol. */
export interface Limb {
  upper: Group;
  lower: Group;
  length: number;
}

const LEG = 0.44;
const ARM = 0.29;
export const HIP_HEIGHT = LEG * 2 + 0.07;

function limb(parent: Object3D, x: number, y: number, length: number, thickness: number, colors: [number, number, number], foot: boolean): Limb {
  const segment = (color: number, taper: number, end?: Object3D) => {
    const shape = new Group();
    shape.add(part(tube(thickness * taper, thickness * taper * 0.85, length), color, 0, -length / 2));
    shape.add(part(ball(thickness * taper), color));
    if (end) shape.add(end);
    return mergeParts(shape);
  };
  const tip = foot
    ? part(box(0.13, 0.11, 0.3, 0.85), colors[2], 0, -length - 0.02, 0.06)
    : part(ball(thickness * 1.15), colors[2], 0, -length);

  const upper = new Group();
  upper.position.set(x, y, 0);
  const lower = new Group();
  lower.position.y = -length;
  upper.add(segment(colors[0], 1), lower);
  lower.add(segment(colors[1], 0.85, tip));
  parent.add(upper);
  return { upper, lower, length };
}

function headShape({ skin, headwear, accent }: PersonStyle) {
  const head = new Group();
  head.add(part(tube(0.06, 0.07, 0.12), skin, 0, 0.03));
  head.add(part(ball(0.17), skin, 0, 0.21));
  if (headwear !== 'helmet') {
    for (const side of [-1, 1]) head.add(part(ball(0.026), 0x22252b, side * 0.065, 0.23, 0.155));
    head.add(part(new ConeGeometry(0.025, 0.06, 5).rotateX(Math.PI / 2), skin, 0, 0.19, 0.18));
  }
  const dome = (radius: number, y: number, color: number) =>
    part(ball(radius, 0, Math.PI * 2, 0, Math.PI / 2), color, 0, y, -0.01);
  switch (headwear) {
    case 'hair':
      head.add(dome(0.19, 0.24, accent), part(ball(0.12), accent, 0, 0.24, -0.12));
      break;
    case 'helmet':
      head.add(part(ball(0.215), gloss(accent, 0.15), 0, 0.21), part(box(0.31, 0.13, 0.14, 0.9), gloss(0x18222c, 0.06), 0, 0.23, 0.145));
      break;
    case 'topHat':
      head.add(part(tube(0.27, 0.27, 0.025), accent, 0, 0.33), part(tube(0.17, 0.16, 0.28), accent, 0, 0.47));
      head.add(part(tube(0.175, 0.175, 0.05), 0xb33a32, 0, 0.36), part(box(0.16, 0.03, 0.04), 0x5b4331, 0, 0.145, 0.165));
      break;
    case 'cap':
      head.add(dome(0.185, 0.26, accent), part(box(0.22, 0.025, 0.18), accent, 0, 0.275, 0.22));
      break;
    case 'cowboy':
      head.add(part(tube(0.32, 0.32, 0.03), accent, 0, 0.32), part(tube(0.13, 0.17, 0.18), accent, 0, 0.42));
      break;
    case 'showerCap':
      head.add(dome(0.225, 0.26, accent), part(ring(0.19, 0.035).rotateX(Math.PI / 2 - 0.12), accent, 0, 0.27, -0.01));
      for (let i = 0; i < 9; i++) head.add(part(ball(0.03), 0xffffff, Math.sin(i * 2.4) * 0.17, 0.35 + (i % 3) * 0.04, Math.cos(i * 2.4) * 0.17 - 0.01));
      break;
    case 'headband':
      head.add(dome(0.185, 0.27, 0x2b211c), part(ring(0.168, 0.026).rotateX(Math.PI / 2), accent, 0, 0.28));
      break;
  }
  return mergeParts(head);
}

/**
 * Orang dengan sendi yang bisa digerakkan. Tinggi sekitar 1,8 dan menghadap +Z.
 * Rotasi X negatif mengayun lengan atau kaki ke depan.
 * Indeks 0 = kiri, 1 = kanan.
 */
export class Person {
  readonly root = new Group();
  readonly pelvis = new Group();
  readonly torso = new Group();
  readonly head = new Group();
  readonly legs: [Limb, Limb];
  readonly arms: [Limb, Limb];

  constructor(style: PersonStyle) {
    this.pelvis.position.y = HIP_HEIGHT;
    this.root.add(this.pelvis);

    const chest = new Group();
    chest.add(part(box(0.42, 0.36, 0.25, 0.95), style.shirt, 0, 0.36));
    chest.add(part(box(0.36, 0.32, 0.22, 0.9), style.shirt, 0, 0.12));
    chest.add(part(box(0.37, 0.18, 0.24, 0.9), style.pants, 0, -0.02));
    this.torso.add(mergeParts(chest), this.head);
    this.head.position.y = 0.55;
    this.head.add(headShape(style));
    this.pelvis.add(this.torso);

    const leg = (side: number) => limb(this.pelvis, side * 0.11, 0, LEG, 0.09, [style.pants, style.pants, style.shoes], true);
    const arm = (side: number) => limb(this.torso, side * 0.26, 0.48, ARM, 0.065, [style.shirt, style.skin, style.skin], false);
    this.legs = [leg(1), leg(-1)];
    this.arms = [arm(1), arm(-1)];
  }

  /** Mengarahkan ujung lengan ke sebuah titik (koordinat `root`), misalnya setang. */
  holdWithArms(target: Vector3): void {
    this.root.updateMatrixWorld(true);
    for (const arm of this.arms) {
      const local = this.torso.worldToLocal(this.root.localToWorld(target.clone()));
      reach(arm, local.y - arm.upper.position.y, local.z - arm.upper.position.z, -1);
    }
  }
}

/**
 * Menekuk dua ruas supaya ujungnya tepat di (dy, dz) dari pangkalnya (inverse kinematics).
 * `bend` 1 = lutut menekuk ke depan, -1 = siku menekuk ke belakang.
 */
export function reach({ upper, lower, length }: Limb, dy: number, dz: number, bend: 1 | -1): void {
  const distance = Math.min(Math.hypot(dy, dz), length * 1.998);
  const direction = Math.atan2(-dz, -dy);
  const open = Math.acos(distance / (2 * length));
  upper.rotation.x = direction - bend * open;
  lower.rotation.x = bend * 2 * open;
}
