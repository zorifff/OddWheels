import { describe, expect, it } from 'vitest';
import { seededRandom } from '../src/core/random';
import { BotDriver } from '../src/race/BotDriver';
import { BOT_SKILLS, COOLDOWN_SKILL } from '../src/race/bots';
import { Race } from '../src/race/Race';
import { Racer } from '../src/race/Racer';
import { buildRacingLine } from '../src/race/racingLine';
import { nextSlipstream, shelterOf, SLIPSTREAM } from '../src/race/slipstream';
import { practiceTrack } from '../src/track/maps/practice';
import { Track } from '../src/track/Track';
import { SURFACES, VEHICLE } from '../src/vehicle/config';
import { createVehicleState, forwardSpeed, stepVehicle } from '../src/vehicle/VehiclePhysics';

const DT = 1 / 60;
const track = new Track(practiceTrack);

/** Kendaraan yang melaju searah lintasan, di jarak dan geseran tertentu (meter). */
function moving(distance: number, lateral = 0, speed = 40): Racer {
  const racer = new Racer('Uji', { drive: () => ({ throttle: 1, brake: 0, steer: 0 }) });
  racer.place(track, Math.round(distance / track.spacing), lateral);
  racer.state.vx = Math.sin(racer.state.heading) * speed;
  racer.state.vz = Math.cos(racer.state.heading) * speed;
  return racer;
}

const shelter = (me: Racer, other: Racer) => shelterOf(me, [me, other], track);

describe('letak tarikan angin', () => {
  it('penuh tepat di belakang lawan dan melemah saat menjauh', () => {
    expect(shelter(moving(30), moving(40))).toBe(1);
    const far = shelter(moving(30), moving(50));
    expect(far).toBeGreaterThan(0);
    expect(far).toBeLessThan(1);
    expect(shelter(moving(30), moving(30 + SLIPSTREAM.reach + 4))).toBe(0);
  });

  it('tidak ada di samping, di depan, atau saat pelan', () => {
    expect(shelter(moving(30), moving(40, 4))).toBe(0);
    expect(shelter(moving(40), moving(30))).toBe(0);
    expect(shelter(moving(30, 0, 8), moving(40, 0, 8))).toBe(0);
    expect(shelter(moving(30), moving(40, 0, 0))).toBe(0);
  });

  it('tetap ada saat lawan sudah melewati garis start', () => {
    expect(shelter(moving(track.length - 5), moving(5))).toBe(1);
  });
});

describe('dorongan tarikan angin', () => {
  it('terkumpul lalu habis pelan-pelan', () => {
    let pull = 0;
    for (let t = 0; t < SLIPSTREAM.build + 0.1; t += DT) pull = nextSlipstream(pull, 1, DT);
    expect(pull).toBe(1);
    for (let t = 0; t < SLIPSTREAM.fade / 2; t += DT) pull = nextSlipstream(pull, 0, DT);
    expect(pull).toBeCloseTo(0.5, 1);
    for (let t = 0; t < SLIPSTREAM.fade; t += DT) pull = nextSlipstream(pull, 0, DT);
    expect(pull).toBe(0);
  });

  it('menambah kecepatan maksimal, lalu kembali normal', () => {
    const state = createVehicleState(0, 0, 0, 0);
    const drive = (seconds: number, pull: number) => {
      for (let t = 0; t < seconds; t += DT) stepVehicle(state, { throttle: 1, brake: 0, steer: 0 }, SURFACES.asphalt, DT, pull);
      return forwardSpeed(state);
    };
    drive(12, 0);
    expect(drive(4, 1)).toBeCloseTo(VEHICLE.maxSpeed * (1 + VEHICLE.slipstreamBoost), 1);
    expect(drive(2, 0)).toBeCloseTo(VEHICLE.maxSpeed, 1);
  });

  it('juga dipakai bot, dan mereka tetap memberi ruang saat menyalip', () => {
    const racers = BOT_SKILLS.map((skill, i) => new Racer(`Bot ${i}`, new BotDriver(skill, seededRandom(i + 1))));
    const race = new Race(track, buildRacingLine(track), racers, () => new BotDriver(COOLDOWN_SKILL));
    let fastest = 0;
    let touching = 0;
    let steps = 0;
    for (; racers.some((racer) => racer.finishTime === null) && race.time < 200; steps++) {
      race.step(DT);
      for (const racer of racers) {
        fastest = Math.max(fastest, forwardSpeed(racer.state));
        if (racer.impact.vehicle > 0.5) touching++;
        racer.impact.vehicle = 0;
      }
    }
    expect(fastest).toBeGreaterThan(VEHICLE.maxSpeed * 1.03);
    expect(touching / (steps * racers.length)).toBeLessThan(0.01);
  });
});
