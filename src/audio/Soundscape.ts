import type { Race } from '../race/Race';
import type { Racer } from '../race/Racer';
import { THEMES, type ThemeName } from '../track/themes';
import { surfaceName } from '../vehicle/config';
import { forwardSpeed, sideSpeed } from '../vehicle/VehiclePhysics';
import { AmbienceVoice } from './ambience';
import { jingles } from './jingles';
import { Knob, Mixer, Rack } from './Mixer';
import { warmUp } from './samples';
import { landingsBetween, type Gait } from './steps';
import { SurfaceVoice } from './surfaces';
import { VOICES, type Voice, type VoiceInput } from './voices';

export type SoundMode = 'menu' | 'race' | 'paused' | 'finish';

/** Volume kendaraan dan alam di setiap keadaan. */
const LEVELS: Record<SoundMode, { vehicles: number; nature: number }> = {
  menu: { vehicles: 0, nature: 0.7 },
  race: { vehicles: 0.85, nature: 1 },
  paused: { vehicles: 0, nature: 0.3 },
  finish: { vehicles: 0.45, nature: 0.8 },
};

const SPEED_OF_SOUND = 343;
/** Bot sedikit lebih pelan, supaya kendaraan sendiri tetap paling jelas. */
const BOT_GAIN = 0.55;
const PREVIEW_TIME = 1.7;

export interface SoundFrame {
  race: Race;
  player: Racer;
  /** Irama langkah setiap peserta yang berkaki, sejajar dengan race.racers. */
  gaits: (Gait | undefined)[];
  /** Arah kanan kamera di bidang datar, untuk membagi suara ke kiri dan kanan. */
  right: { x: number; z: number };
  /** Balapan sedang berjalan. */
  running: boolean;
  /** Gas yang ditekan pemain, juga saat hitung mundur. */
  playerThrottle: number;
  dt: number;
}

interface Channel {
  rack: Rack;
  voice: Voice;
  level: Knob;
  pan: Knob;
  phase: number;
  /** Jeda sebelum bunyi benturan boleh terdengar lagi (detik). */
  quiet: number;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Kerasnya kendaraan lain menurut jaraknya dari pemain. */
export const loudnessAt = (distance: number) => (distance > 130 ? 0 : 1 / (1 + (distance / 11) ** 1.7));

/** Pengali nada saat sumber suara menjauh (`speed` positif) atau mendekat (negatif). */
export const dopplerAt = (speed: number) => SPEED_OF_SOUND / (SPEED_OF_SOUND + Math.max(-60, Math.min(60, speed)) * 1.4);

/**
 * Seluruh suara game. Hanya membaca keadaan balapan, tidak pernah mengubah jalannya.
 * Browser melarang suara sebelum halaman diklik, jadi mesinnya baru dinyalakan saat itu.
 */
export class Soundscape {
  private mixer?: Mixer;
  private volume = 0.7;
  private mode: SoundMode = 'menu';
  private theme?: ThemeName;
  private entrants: { racers: Racer[]; skinIds: string[] } = { racers: [], skinIds: [] };
  private channels: Channel[] = [];
  private road?: SurfaceVoice;
  private ambience?: AmbienceVoice;
  private preview = 0;
  private scrape = 0;
  private count = 0;
  private lap = 1;
  private finished = false;

  /** Menunggu sentuhan pertama pemain, lalu menyalakan suara. */
  listen(): void {
    setTimeout(() => warmUp(), 500);
    const gestures = ['pointerdown', 'mousedown', 'keydown', 'click'];
    const begin = () => {
      if (!this.mixer) this.start(new AudioContext({ latencyHint: 'interactive' }));
      const context = this.mixer!.context as AudioContext;
      void context.resume().then(() => {
        if (context.state === 'running') for (const name of gestures) window.removeEventListener(name, begin, true);
      });
    };
    for (const name of gestures) window.addEventListener(name, begin, true);
    document.addEventListener('visibilitychange', () => {
      const context = this.mixer?.context as AudioContext | undefined;
      if (document.hidden) void context?.suspend();
      else void context?.resume();
    });
    document.addEventListener('click', (event) => {
      if (this.mixer && event.target instanceof Element && event.target.closest('button, .choice input, [role=option]')) jingles.click(this.mixer);
    });
  }

  start(context: BaseAudioContext): void {
    this.mixer = new Mixer(context);
    this.mixer.prepare();
    this.mixer.setVolume(this.volume);
    this.applyMode();
    this.buildAmbience();
    this.buildVoices();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.mixer?.setVolume(volume);
  }

  setMode(mode: SoundMode): void {
    this.mode = mode;
    this.preview = 0;
    this.applyMode();
  }

  private applyMode(): void {
    const { vehicles, nature } = LEVELS[this.mode];
    this.mixer?.vehiclesLevel.set(vehicles, 0.06);
    this.mixer?.natureLevel.set(nature, 0.25);
  }

  setMap(theme: ThemeName): void {
    if (theme === this.theme) return;
    this.theme = theme;
    this.buildAmbience();
  }

  setRace(racers: Racer[], skinIds: string[]): void {
    this.entrants = { racers, skinIds };
    this.count = 0;
    this.lap = 1;
    this.finished = false;
    this.scrape = 0;
    this.buildVoices();
  }

  /** Memperdengarkan kendaraan yang baru dipilih di garasi. */
  playPreview(): void {
    this.preview = PREVIEW_TIME;
  }

  /** Musik kemenangan saat naik ke panggung podium kejuaraan. */
  celebrate(): void {
    if (this.mixer) jingles.win(this.mixer);
  }

  private buildAmbience(): void {
    if (!this.mixer || !this.theme) return;
    this.ambience?.stop();
    this.ambience = new AmbienceVoice(this.mixer, this.theme);
  }

  private buildVoices(): void {
    const { mixer } = this;
    if (!mixer || !this.theme) return;
    for (const { rack } of this.channels) rack.stop();
    this.road?.stop();
    this.road = new SurfaceVoice(mixer, THEMES[this.theme].railKind === 'wood');
    this.channels = this.entrants.skinIds.map((id) => {
      const level = mixer.context.createGain();
      const panner = mixer.context.createStereoPanner();
      level.connect(panner).connect(mixer.vehicles);
      const rack = new Rack(mixer, level);
      return {
        rack,
        voice: VOICES[id](rack),
        level: new Knob(mixer.context, level.gain, 0),
        pan: new Knob(mixer.context, panner.pan, 0),
        phase: 0,
        quiet: 0,
      };
    });
  }

  update(frame: SoundFrame): void {
    if (!this.mixer || !this.ambience) return;
    this.ambience.update(frame.player.state.x, frame.dt);
    if (this.mode === 'menu') this.updatePreview(frame);
    else if (frame.running) this.updateRace(frame);
  }

  private updatePreview({ player, gaits, dt }: SoundFrame): void {
    const i = this.entrants.racers.indexOf(player);
    const channel = this.channels[i];
    if (!channel) return;
    this.preview = Math.max(0, this.preview - dt);
    this.mixer!.vehiclesLevel.set(this.preview > 0.35 ? 0.6 : 0, 0.12);
    channel.level.set(1);
    channel.pan.set(0);
    channel.voice.update({
      ...this.stepsOf(channel, gaits[i], dt),
      speed: 9,
      throttle: this.preview > PREVIEW_TIME - 0.6 ? 1 : 0,
      steer: 0,
      surface: 'asphalt',
      parked: true,
      doppler: 1,
    });
  }

  private updateRace({ race, player, gaits, right, playerThrottle, dt }: SoundFrame): void {
    const parked = race.countdown > 0;
    race.racers.forEach((racer, i) => {
      const channel = this.channels[i];
      const { state } = racer;
      const [dx, dz] = [state.x - player.state.x, state.z - player.state.z];
      const distance = Math.hypot(dx, dz);
      const speed = Math.abs(forwardSpeed(state));
      let doppler = 1;
      if (racer !== player) {
        const near = Math.max(1, distance);
        channel.level.set(loudnessAt(distance) * BOT_GAIN);
        channel.pan.set(((dx * right.x + dz * right.z) / near) * 0.8 * clamp(distance / 4));
        doppler = dopplerAt(((state.vx - player.state.vx) * dx + (state.vz - player.state.vz) * dz) / near);
      } else {
        channel.level.set(1);
      }
      // Bot menggeber mesinnya bergantian sambil menunggu lampu hijau.
      const revving = Math.sin(race.countdown * 5 + i * 2.1) > 0.55 ? 0.8 : 0;
      const throttle = parked ? (racer === player ? playerThrottle : revving) : racer.input.brake > 0 ? 0 : racer.input.throttle;
      channel.voice.update({
        ...this.stepsOf(channel, gaits[i], dt),
        speed,
        throttle,
        steer: state.steer,
        surface: surfaceName(racer.surface),
        parked,
        doppler,
      });
      this.updateImpacts(channel, racer, racer === player, dt);
    });
    this.updateRoad(player, race.track.isSuspended(player.at.index) ? 1 : 0, dt);
    this.updateSignals(race, player);
  }

  private stepsOf(channel: Channel, gait: Gait | undefined, dt: number): Pick<VoiceInput, 'landings' | 'dt'> {
    // Model dipakai ulang antar balapan, jadi fasenya bisa meloncat. Loncatan itu bukan langkah.
    const moved = gait ? gait.phase - channel.phase : 0;
    const landings = gait && moved < 3 ? landingsBetween(channel.phase, gait.phase, gait.landings) : [];
    if (gait) channel.phase = gait.phase;
    return { landings, dt };
  }

  private updateImpacts(channel: Channel, { impact }: Racer, isPlayer: boolean, dt: number): void {
    channel.quiet = Math.max(0, channel.quiet - dt);
    if (isPlayer && impact.rail > 0.02) this.scrape = 1;
    if (channel.quiet === 0 && impact.rail > 1.6) {
      if (isPlayer) this.road!.hitRail(impact.rail);
      else channel.rack.shot('bump', { gain: clamp(impact.rail / 12) });
      channel.quiet = 0.22;
    } else if (channel.quiet === 0 && impact.vehicle > 0.5) {
      channel.rack.shot('bump', { gain: Math.min(0.75, 0.2 + impact.vehicle / 9), rate: 0.95 + Math.random() * 0.3 });
      if (impact.vehicle > 1.2) channel.voice.bumped?.();
      channel.quiet = 0.3;
    }
    impact.rail = 0;
    impact.vehicle = 0;
  }

  private updateRoad(player: Racer, exposure: number, dt: number): void {
    this.scrape *= Math.exp(-dt * 7);
    const { state, input } = player;
    const speed = forwardSpeed(state);
    this.road!.update({
      surface: surfaceName(player.surface),
      speed: Math.abs(speed),
      slide: clamp(Math.abs(sideSpeed(state)) / 4.5),
      // Tombol rem saat mundur berarti gas mundur, bukan mengerem.
      brake: speed > 0 ? input.brake : 0,
      scrape: this.scrape,
      slipstream: player.slipstream,
      exposure,
      tyres: this.channels[this.entrants.racers.indexOf(player)].voice.tyres,
    });
  }

  private updateSignals(race: Race, player: Racer): void {
    const mixer = this.mixer!;
    const count = Math.ceil(race.countdown);
    if (count !== this.count) {
      if (count > 0) jingles.count(mixer);
      else jingles.go(mixer);
      this.count = count;
    }
    const lap = race.lapOf(player);
    if (lap > this.lap && player.finishTime === null) {
      if (lap === race.track.definition.laps) jingles.lastLap(mixer);
      else jingles.lap(mixer);
      this.lap = lap;
    }
    if (!this.finished && player.finishTime !== null) {
      this.finished = true;
      if (race.standings()[0] === player) jingles.win(mixer);
      else jingles.finish(mixer);
    }
  }
}
