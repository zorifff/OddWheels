import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FollowCamera } from '../src/core/FollowCamera';
import { withHeights } from '../src/track/elevation';
import { ALL_MAPS } from '../src/track/maps';
import { cliffTrack } from '../src/track/maps/cliff';
import { desertTrack } from '../src/track/maps/desert';
import { slopeAt, Track } from '../src/track/Track';
import { SURFACES, VEHICLE } from '../src/vehicle/config';
import { createVehicleState, forwardSpeed, stepVehicle, type DriveInput } from '../src/vehicle/VehiclePhysics';

const DT = 1 / 60;
const GAS: DriveInput = { throttle: 1, brake: 0, steer: 0 };
const NOTHING: DriveInput = { throttle: 0, brake: 0, steer: 0 };
const BRAKE: DriveInput = { throttle: 0, brake: 1, steer: 0 };

function drive(input: DriveInput, seconds: number, slope: number, from = 0) {
  const state = createVehicleState(0, 0, 0, 0);
  state.vz = from;
  for (let t = 0; t < seconds; t += DT) stepVehicle(state, input, SURFACES.asphalt, DT, 0, slope);
  return state;
}

describe('fisika di jalan miring', () => {
  it('tanjakan melambatkan dan turunan melajukan, tapi hanya sedikit', () => {
    const [up, flat, down] = [0.07, 0, -0.07].map((slope) => forwardSpeed(drive(GAS, 15, slope)));
    expect(flat).toBeCloseTo(VEHICLE.maxSpeed, 1);
    expect(up / flat).toBeGreaterThan(0.88);
    expect(up / flat).toBeLessThan(0.95);
    expect(down / flat).toBeGreaterThan(1.05);
    expect(down / flat).toBeLessThan(1.12);
  });

  it('jarak rem lebih panjang di turunan', () => {
    const [up, flat, down] = [0.07, 0, -0.07].map((slope) => drive(BRAKE, 0.8, slope, 40).z);
    expect(up).toBeLessThan(flat);
    expect(down).toBeGreaterThan(flat);
  });

  it('kendaraan yang diam tidak menggelinding', () => {
    for (const slope of [-0.09, 0.09]) expect(drive(NOTHING, 5, slope).z).toBe(0);
  });

  it('kemiringan dirasakan sesuai arah hadap', () => {
    const at = { ...new Track(cliffTrack).project(0, 0), grade: 0.07, tangentX: 0, tangentZ: 1 };
    expect(slopeAt(at, 0).ahead).toBeCloseTo(0.07);
    expect(slopeAt(at, Math.PI).ahead).toBeCloseTo(-0.07);
    // Menghadap ke kiri jalan: tanjakannya ada di sisi kanan, jadi sisi kirinya lebih rendah.
    expect(slopeAt(at, Math.PI / 2).ahead).toBeCloseTo(0);
    expect(slopeAt(at, Math.PI / 2).left).toBeCloseTo(-0.07);
  });

  it('kamera tidak pernah menembus jalan yang miring, dari arah dan ketinggian mana pun', () => {
    for (const slope of [-0.08, 0, 0.08]) {
      for (const x of [0, 700, 1400]) {
        for (const y of [-5000, -150, 0, 5000]) {
          const follow = new FollowCamera();
          follow.snapTo(0, slope);
          follow.update(new Vector3(), 0, 0, { x, y }, DT, slope);
          for (let i = 0; i < 60; i++) follow.update(new Vector3(), 0, 0, { x: 0, y: 0 }, DT, slope);
          const { position } = follow.camera;
          expect(position.y - position.z * slope).toBeGreaterThan(0.2);
        }
      }
    }
  });
});

describe('ketinggian jalan', () => {
  it('peralihannya halus dan kembali ke tinggi semula', () => {
    const square: [number, number, number][] = [];
    const corners = [[0, 0], [0, 500], [500, 500], [500, 0]];
    corners.forEach(([x, z], i) => {
      const [nextX, nextZ] = corners[(i + 1) % 4];
      for (let t = 0; t < 1; t += 0.02) square.push([x + (nextX - x) * t, 0, z + (nextZ - z) * t]);
    });
    const heights = withHeights(square, [[0, 0], [400, 0], [800, 24], [1200, 24], [1600, 0]]).map(([, y]) => y);
    expect(Math.max(...heights)).toBeCloseTo(24, 5);
    expect(heights[0]).toBe(0);
    const steps = heights.map((y, i) => heights[(i + 1) % heights.length] - y);
    expect(Math.max(...steps.map(Math.abs))).toBeLessThanOrEqual(0.6 + 1e-9);
    expect(Math.max(...steps.map((step, i) => Math.abs(step - steps[(i + 1) % steps.length])))).toBeLessThan(0.1);
  });

  it('Bukit Jurang naik sekitar 45 meter dengan kemiringan paling curam 8%', () => {
    const { samples, length } = new Track(cliffTrack);
    expect(length).toBeGreaterThan(3200);
    expect(length).toBeLessThan(3700);
    const heights = samples.map(({ position }) => position.y);
    expect(Math.max(...heights) - Math.min(...heights)).toBeCloseTo(45, 0);
    for (const { grade } of samples) expect(Math.abs(grade)).toBeLessThan(0.08);
    // Garis start dan sekitarnya harus datar.
    for (const { grade } of [...samples.slice(0, 40), ...samples.slice(-40)]) expect(Math.abs(grade)).toBeLessThan(1e-6);
  });

  it('map selain Bukit Jurang dan Gurun Pasir tetap datar', () => {
    for (const map of ALL_MAPS) {
      if (map === cliffTrack || map === desertTrack) continue;
      for (const { grade, position } of new Track(map).samples) expect([Math.abs(grade), position.y]).toEqual([0, 0]);
    }
  });
});
