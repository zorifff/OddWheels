import { describe, expect, it } from 'vitest';
import { resolveBarrier } from '../src/track/collision';
import { practiceTrack } from '../src/track/maps/practice';
import { Track } from '../src/track/Track';
import { SURFACES, VEHICLE } from '../src/vehicle/config';
import {
  createVehicleState,
  forwardSpeed,
  stepVehicle,
  type DriveInput,
} from '../src/vehicle/VehiclePhysics';

const DT = 1 / 60;
const GAS: DriveInput = { throttle: 1, brake: 0, steer: 0 };

function drive(input: DriveInput, seconds: number, state = createVehicleState(0, 0, 0, 0)) {
  for (let t = 0; t < seconds; t += DT) stepVehicle(state, input, SURFACES.asphalt, DT);
  return state;
}

describe('fisika kendaraan', () => {
  it('mencapai kecepatan maksimal tanpa melewatinya', () => {
    const speed = forwardSpeed(drive(GAS, 15));
    expect(speed).toBeCloseTo(VEHICLE.maxSpeed, 1);
    expect(speed).toBeLessThanOrEqual(VEHICLE.maxSpeed + 1e-6);
  });

  it('D belok kanan dan A belok kiri', () => {
    // Menghadap +Z, sisi kanan adalah -X.
    expect(drive({ ...GAS, steer: 1 }, 1).x).toBeLessThan(0);
    expect(drive({ ...GAS, steer: -1 }, 1).x).toBeGreaterThan(0);
  });

  it('rem menghentikan kendaraan, lalu mundur', () => {
    const s = drive(GAS, 5);
    drive({ throttle: 0, brake: 1, steer: 0 }, 6, s);
    expect(forwardSpeed(s)).toBeCloseTo(-VEHICLE.maxReverseSpeed, 1);
  });

  it('tidak berputar saat diam', () => {
    expect(drive({ throttle: 0, brake: 0, steer: 1 }, 1).heading).toBe(0);
  });

  it('responsif saat ngebut: bergeser 4 meter dalam 0,65 detik', () => {
    const s = createVehicleState(0, 0, 0, 0);
    s.vz = VEHICLE.maxSpeed;
    expect(drive({ ...GAS, steer: 1 }, 0.65, s).x).toBeLessThan(-4);
  });

  it('rumput memperlambat kendaraan', () => {
    const s = drive(GAS, 10);
    for (let t = 0; t < 3; t += DT) stepVehicle(s, GAS, SURFACES.grass, DT);
    expect(forwardSpeed(s)).toBeCloseTo(VEHICLE.maxSpeed * SURFACES.grass.speed, 1);
  });
});

describe('pagar', () => {
  // 90 derajat = tegak lurus menghadap pagar.
  it.each([30, 90, 120])('tidak tembus dan tidak macet saat ditabrak dengan sudut %i derajat', (degrees) => {
    const track = new Track(practiceTrack);
    const { position } = track.samples[10];
    for (const side of [-1, 1]) {
      const s = createVehicleState(position.x, 0, position.z, (side * degrees * Math.PI) / 180);
      let at = track.project(s.x, s.z);
      for (let t = 0; t < 4; t += DT) {
        stepVehicle(s, GAS, track.surfaceAt(at.distance, at.lateral), DT);
        at = track.project(s.x, s.z, at.index);
        resolveBarrier(s, at, DT);
        expect(Math.abs(track.project(s.x, s.z, at.index).lateral)).toBeLessThan(at.barrier - 1);
      }
      expect(Math.abs(forwardSpeed(s))).toBeGreaterThan(8);
    }
  });
});
