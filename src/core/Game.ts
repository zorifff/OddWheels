import { ACESFilmicToneMapping, Box3, Group, PCFShadowMap, SpotLight, Vector3, WebGLRenderer, type Object3D, type Sprite } from 'three';
import { text } from '../i18n';
import { BotDriver } from '../race/BotDriver';
import { BOT_SKILLS, COOLDOWN_SKILL } from '../race/bots';
import { adjustSkill, DEFAULT_DIFFICULTY, type Difficulty } from '../race/difficulty';
import { createGhostModel, GhostRecorder, ghostPoseAt, loadGhost, type GhostRun, type SplitUpdate } from '../race/ghost';
import { Race } from '../race/Race';
import { Racer } from '../race/Racer';
import type { RacingLine } from '../race/racingLine';
import type { BridgeSway } from '../track/BridgeSway';
import { buildMap, builtMaps, type BuiltMap } from '../track/buildMap';
import { createPodiumStage, type PodiumStage } from '../track/podium';
import { THEMES, type Theme } from '../track/themes';
import { adaptTheme, DEFAULT_TIME, type TimeOfDay } from '../track/timeOfDay';
import { slopeAt, type Track, type TrackDefinition } from '../track/Track';
import type { Hud } from '../ui/Hud';
import { attachVehicleLights, type VehicleLights } from '../vehicle/headlights';
import { createNameTag, fadeNameTag } from '../vehicle/nameTag';
import { drawBotSkins, findSkin, SKINS, type Skin } from '../vehicle/skins';
import type { VehicleModel } from '../vehicle/VehicleModel';
import { SURFACES } from '../vehicle/config';
import { forwardSpeed } from '../vehicle/VehiclePhysics';
import type { Soundscape } from '../audio/Soundscape';
import { Particles } from '../effects/Particles';
import { rattleAt } from '../effects/rattle';
import { VehicleSpray } from '../effects/VehicleSpray';
import { WindLines } from '../effects/WindLines';
import { breathe } from './breathe';
import { createWorld, type World } from './createWorld';
import { FollowCamera } from './FollowCamera';
import { Input } from './Input';
import { AdaptiveResolution, DEFAULT_QUALITY, type Quality } from './quality';
import { releaseScene } from './releaseScene';
import { gameTime } from './time';
import { redrawText } from './worldText';

/** Fisika selalu maju 1/60 detik, jadi rasa mengemudi sama di monitor 60 Hz maupun 144 Hz. */
const STEP = 1 / 60;
/** Bagian getaran kendaraan yang ikut terasa di kamera. */
const CAMERA_RATTLE = 0.45;
const NO_MOUSE = { x: 0, y: 0 };
/** Kecepatan pura-pura di menu, supaya kaki dan roda kendaraan terlihat bergerak. */
const SHOWCASE_SPEED = 9;
/** Jumlah piksel terbanyak pada kualitas otomatis, setara layar 2560 x 1440. */
const AUTO_PIXELS = 2560 * 1440;
const CONFETTI_COLORS = [0xffd84d, 0xff5e57, 0x4be3ff, 0x72f28a, 0xffffff, 0xff9ff3];

/**
 * race: kamera mengikuti dari belakang.
 * showcase: menyorot kendaraan pemain di garis start, peserta lain disembunyikan.
 * finish: menyorot kendaraan pemain yang masih melaju setelah finis.
 * podium: menyorot tiga juara teratas di atas panggung podium trofi 3D.
 */
export type View = 'race' | 'showcase' | 'finish' | 'podium';
export type GameMode = 'race' | 'cup' | 'timeTrial';

interface GarageEntry {
  model: VehicleModel;
  tag: Sprite;
  lights: VehicleLights;
}

/** Menghubungkan balapan dengan gambar, kamera, dan masukan pemain. */
export class Game {
  /** Belum ada sampai map pertama selesai dimuat. */
  track!: Track;
  readonly input = new Input();
  race!: Race;
  player!: Racer;
  /** Balapan berjalan. */
  running = false;
  /** Pemain memegang kendali. Mati di menu dan layar hasil, walau bot masih melaju. */
  controlled = false;
  /** Map sedang disiapkan. Selama itu tidak ada yang digambar. */
  loading = true;
  /** Dipanggil satu kali saat pemain melewati garis finis. */
  onPlayerFinish: () => void = () => {};
  /** Dipanggil setiap melewati batas sektor pada Time Trial. */
  onSplit: (split: SplitUpdate) => void = () => {};

  mode: GameMode = 'race';
  timeOfDay: TimeOfDay = DEFAULT_TIME;
  /** Hasil rekaman Ghost dari percobaan Time Trial yang baru saja finis. */
  finishedGhostRun: GhostRun | null = null;

  private renderer: WebGLRenderer;
  private world: World;
  private particles = new Particles();
  private spray = new VehicleSpray(this.particles);
  private wind = new WindLines();
  private quality: Quality = DEFAULT_QUALITY;
  private adaptive = new AdaptiveResolution();
  private follow = new FollowCamera();
  private headlight = new SpotLight(0xfff0cc, 0, 58, 0.62, 0.55, 1.35);
  private lightsOn = false;
  private line!: RacingLine;
  /** Goyangan jembatan gantung, kalau map ini punya. */
  private sway?: BridgeSway;
  /** Kamera ikut bergoyang di jembatan dan bergetar di kerikil. */
  private cameraShake = true;
  /** Jalan dan pemandangan map yang sedang dimuat. */
  private scenery = new Group();
  /** Bertambah setiap kali map diminta, supaya pemuatan yang sudah disusul berhenti sendiri. */
  private request = 0;
  /** Shader dan data map ini sudah ada di GPU. */
  private warm = false;
  private view: View = 'race';
  /** Putaran kendaraan oleh pemain di menu (radian). */
  private showcaseTurn = 0;
  /** Kendaraan setiap peserta, sejajar dengan race.racers. */
  racerSkins: Skin[] = [];
  /** Lawan tetap selama satu turnamen Kejuaraan. */
  private cupBotSkins: Skin[] | null = null;
  private skin: Skin = SKINS[0];
  /** Setiap jenis kendaraan dibuat sekali saja, lalu dipakai ulang di balapan berikutnya. */
  private garage = new Map<Skin, GarageEntry>();
  /** Sejajar dengan race.racers. */
  private models: VehicleModel[] = [];
  private bots: BotDriver[] = [];
  private difficulty: Difficulty = DEFAULT_DIFFICULTY;
  private accumulator = 0;
  private lastTime = 0;
  private playerPosition = new Vector3();

  // Ghost Racer untuk mode Time Trial
  private activeGhost: GhostRun | null = null;
  private recorder: GhostRecorder | null = null;
  private ghostCache = new Map<string, VehicleModel>();
  private ghostModel: VehicleModel | null = null;

  // Panggung Podium Trofi 3D untuk penutupan Kejuaraan
  private podiumStage?: PodiumStage;
  private podiumWinners: VehicleModel[] = [];
  private podiumPositions: [Vector3, Vector3, Vector3] = [new Vector3(), new Vector3(), new Vector3()];
  private podiumHeading = 0;
  private confettiCarry = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private hud: Hud,
    private sound: Soundscape,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.world = createWorld(this.renderer);
    this.world.scene.add(this.particles.points, this.wind.mesh, this.headlight, this.headlight.target);

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  /**
   * Mengganti map, lalu menyiapkan balapan baru di sana. Map yang sama langsung siap tanpa memuat.
   * Mengembalikan false kalau sudah disusul permintaan lain.
   */
  async loadMap(definition: TrackDefinition): Promise<boolean> {
    const request = ++this.request;
    const same = this.track?.definition === definition;
    this.loading = !same || !this.warm;
    if (same) {
      this.applyAtmosphere();
      this.newRace();
    } else {
      // Layar memuat harus sempat tampil sebelum pekerjaan berat dimulai.
      await breathe();
      if (request !== this.request) return false;
      const map = await buildMap(definition);
      if (request !== this.request) return false;
      this.enterMap(map);
    }
    if (!this.warm) {
      await this.warmUp();
      if (request !== this.request) return false;
      this.warm = true;
    }
    this.loading = false;
    return true;
  }

  private enterMap({ track, line, sway, scenery }: BuiltMap): void {
    this.world.scene.remove(this.scenery);
    releaseScene(this.scenery);
    this.warm = false;
    this.track = track;
    this.line = line;
    this.sway = sway;
    this.scenery = scenery;
    this.world.scene.add(scenery);
    this.sound.setMap(track.definition.theme);
    this.applyAtmosphere();
    this.applyDetail();
    this.newRace();
  }

  private applyAtmosphere(): void {
    if (!this.track) return;
    const base: Theme = THEMES[this.track.definition.theme];
    const theme = adaptTheme(base, this.timeOfDay);
    this.lightsOn = Boolean(theme.headlights);
    this.headlight.intensity = !this.lightsOn ? 0 : (theme.stars ?? 0) > 0.6 ? 48 : 22;
    this.world.applyTheme(theme);
    this.spray.setTheme(theme);
    this.particles.setLight(theme.sun.color, Math.max(0.45, 0.35 + theme.sun.intensity * 0.24));
    this.follow.setViewDistance(theme.fog[1]);
  }

  /** Mengganti suasana waktu (Bawaan, Siang, Senja, Malam) secara langsung. */
  setTimeOfDay(time: TimeOfDay): void {
    if (time === this.timeOfDay) return;
    this.timeOfDay = time;
    this.applyAtmosphere();
  }

  setMode(mode: GameMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (mode !== 'cup') this.cupBotSkins = null;
    if (this.track) this.newRace();
  }

  /** Mengunci daftar lawan yang sama sepanjang satu turnamen Piala Kejuaraan. */
  setCupBotSkins(skins: Skin[] | null): void {
    this.cupBotSkins = skins;
  }

  /** Menyiapkan shader, lalu mengunggah seluruh map ke GPU, supaya tidak tersendat di tengah balapan. */
  private async warmUp(): Promise<void> {
    const { scene } = this.world;
    await breathe();
    await this.renderer.compileAsync(scene, this.follow.camera);
    await breathe();
    const skipped: Object3D[] = [];
    scene.traverse((child) => {
      if (!child.frustumCulled) return;
      child.frustumCulled = false;
      skipped.push(child);
    });
    this.renderer.render(scene, this.follow.camera);
    for (const child of skipped) child.frustumCulled = true;
    await breathe();
  }

  /** Menyiapkan balapan baru di garis start. Di Time Trial pemain melaju sendirian bersama Ghost rekornya. */
  newRace(): void {
    this.hidePodium();
    this.player = new Racer(this.skin.id, { drive: () => this.input.drive() }, true);
    const solo = this.mode === 'timeTrial';

    if (solo) {
      this.bots = [];
      this.race = new Race(this.track, this.line, [this.player], () => new BotDriver(COOLDOWN_SKILL));
      this.racerSkins = [this.skin];
      this.activeGhost = loadGhost(this.track.definition.id);
      this.recorder = new GhostRecorder(this.race.distance, this.skin.id, this.activeGhost);
      this.finishedGhostRun = null;
      this.prepareGhostModel();
    } else {
      this.bots = BOT_SKILLS.map((skill) => new BotDriver(adjustSkill(skill, this.difficulty)));
      const skins = this.cupBotSkins && this.cupBotSkins.length === this.bots.length ? this.cupBotSkins : drawBotSkins(this.skin, this.bots.length);
      const bots = this.bots.map((driver, i) => new Racer(skins[i].id, driver));
      this.race = new Race(this.track, this.line, [...bots, this.player], () => new BotDriver(COOLDOWN_SKILL));
      this.racerSkins = [...skins, this.skin];
      this.activeGhost = null;
      this.recorder = null;
      this.finishedGhostRun = null;
      this.hideGhostModels();
    }

    this.models = this.racerSkins.map((skin) => this.takeFromGarage(skin).model);
    this.garage.forEach(({ model }) => (model.root.visible = this.models.includes(model)));
    this.accumulator = 0;
    this.particles.clear();
    this.hud.clearSplit();
    this.sound.setRace(this.race.racers, this.racerSkins.map(({ id }) => id));
    this.follow.snapTo(this.player.state.heading);
  }

  private prepareGhostModel(): void {
    this.hideGhostModels();
    if (!this.activeGhost) {
      this.ghostModel = null;
      return;
    }
    const skin = findSkin(this.activeGhost.skinId);
    let model = this.ghostCache.get(skin.id);
    if (!model) {
      model = createGhostModel(skin);
      model.root.rotation.order = 'YXZ';
      this.world.scene.add(model.root);
      this.ghostCache.set(skin.id, model);
    }
    this.ghostModel = model;
  }

  private hideGhostModels(): void {
    this.ghostCache.forEach((model) => (model.root.visible = false));
  }

  /** Menampilkan panggung podium 3D dengan tiga kendaraan peraih poin tertinggi di Piala Kejuaraan. */
  showPodium(topThreeSkins: Skin[]): void {
    this.hideGhostModels();
    if (!this.podiumStage) {
      this.podiumStage = createPodiumStage();
      this.world.scene.add(this.podiumStage.group);
    }
    this.podiumStage.group.visible = true;
    const { positions, heading } = this.podiumStage.placeOnTrack(this.track);
    this.podiumPositions = positions;
    this.podiumHeading = heading;
    this.podiumWinners = topThreeSkins.slice(0, 3).map((skin) => this.takeFromGarage(skin).model);
    this.particles.clear();
    this.setView('podium');
  }

  private hidePodium(): void {
    if (this.podiumStage) this.podiumStage.group.visible = false;
    this.podiumWinners = [];
  }

  private takeFromGarage(skin: Skin): GarageEntry {
    let entry = this.garage.get(skin);
    if (!entry) {
      const model = skin.create();
      const top = new Box3().setFromObject(model.root).max.y;
      const lights = attachVehicleLights(model.root, skin.stance);
      const tag = createNameTag(() => text.skins[skin.id].bot);
      tag.position.y = Math.max(tag.position.y, top + 0.2);
      model.root.add(tag);
      model.root.rotation.order = 'YXZ';
      this.world.scene.add(model.root);
      entry = { model, tag, lights };
      this.garage.set(skin, entry);
    }
    return entry;
  }

  /** Mengganti kendaraan pemain dan menyiapkan ulang garis start. */
  setSkin(skin: Skin): void {
    this.skin = skin;
    if (this.track) this.newRace();
  }

  /** Langsung berlaku, juga di tengah balapan yang sedang dijeda. */
  setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.bots.forEach((bot, i) => (bot.skill = adjustSkill(BOT_SKILLS[i], difficulty)));
  }

  /** Menulis ulang papan nama, gerbang, dan papan toko setelah bahasa diganti. */
  refreshText(): void {
    redrawText(this.world.scene);
    for (const { scenery } of builtMaps()) if (scenery !== this.scenery) redrawText(scenery);
  }

  setView(view: View): void {
    if (view === this.view) return;
    if (this.view === 'podium' && view !== 'podium') this.hidePodium();
    this.view = view;
    this.showcaseTurn = 0;
    if (this.player) this.follow.snapTo(this.player.state.heading);
  }

  turnShowcase(radians: number): void {
    this.showcaseTurn += radians;
  }

  setMouseSensitivity(value: number): void {
    this.follow.sensitivity = value;
  }

  setCameraShake(on: boolean): void {
    this.cameraShake = on;
  }

  setQuality(quality: Quality): void {
    this.quality = quality;
    this.adaptive.reset();
    this.world.setShadowSize(quality === 'ringan' ? 1024 : 2048);
    this.applyDetail();
    this.resize();
  }

  /** Kualitas ringan menyembunyikan rumput dan hiasan kecil. */
  private applyDetail(): void {
    this.scenery.traverse((mesh) => {
      if (mesh.userData.detail) mesh.visible = this.quality !== 'ringan';
    });
  }

  private resize(): void {
    const density = window.devicePixelRatio;
    const ratio = {
      otomatis: Math.min(2, density, Math.sqrt(AUTO_PIXELS / (window.innerWidth * window.innerHeight))) * this.adaptive.scale,
      ringan: Math.min(1, density),
      tinggi: Math.min(2, Math.max(1.5, density)),
    }[this.quality];
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.follow.resize(window.innerWidth, window.innerHeight);
    this.particles.resize(window.innerHeight * ratio);
  }

  private frame(time: number): void {
    const elapsed = time - this.lastTime;
    const dt = Math.min(0.1, Math.max(0, elapsed / 1000));
    this.lastTime = time;
    if (this.loading) return;
    if (this.quality === 'otomatis' && this.adaptive.sample(elapsed)) this.resize();
    if (this.running || this.view === 'showcase' || this.view === 'podium') gameTime.value += dt;

    if (this.running && this.view !== 'podium') {
      const wantsReset = this.input.consumePress('KeyR');
      if (wantsReset && this.controlled && this.race.countdown === 0) this.race.resetToRoad(this.player);
      this.accumulator += dt;
      while (this.accumulator >= STEP) {
        const wasRacing = this.player.finishTime === null;
        this.race.step(STEP);
        this.accumulator -= STEP;
        if (this.recorder && this.race.countdown === 0 && wasRacing) {
          const split = this.recorder.step(this.race.time, this.player.progress, this.player.state);
          if (split) this.onSplit(split);
        }
        if (wasRacing && this.player.finishTime !== null) {
          if (this.recorder) {
            const finalDelta = this.activeGhost ? this.player.finishTime - this.activeGhost.time : null;
            this.onSplit({ sector: 4, time: this.player.finishTime, delta: finalDelta });
            this.finishedGhostRun = this.recorder.finish(this.player.finishTime, this.player.state);
          }
          this.onPlayerFinish();
        }
      }
    }
    if (this.view === 'showcase') this.drawShowcase(dt);
    else if (this.view === 'podium') this.drawPodium(dt);
    else this.draw(this.running ? dt : 0);
    this.playSound(dt);
  }

  private playSound(dt: number): void {
    const [x, , z] = this.follow.camera.matrixWorld.elements;
    this.sound.update({
      race: this.race,
      player: this.player,
      gaits: this.models.map(({ gait }) => gait),
      right: { x, z },
      running: this.running && this.view !== 'podium',
      playerThrottle: this.controlled ? this.input.drive().throttle : 0,
      dt,
    });
  }

  /** Memutar kendaraan ke arah hadapnya, lalu merebahkannya di atas jalan yang miring. */
  private tilt({ root }: VehicleModel, racer: Racer, heading: number): void {
    const { ahead, left } = slopeAt(racer.at, heading);
    root.rotation.set(-Math.atan(ahead), heading, Math.atan(left));
  }

  private aimHeadlight(position: Vector3, heading: number): void {
    if (!this.lightsOn) return;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    this.headlight.position.set(position.x + sin * 0.8, position.y + 1.05, position.z + cos * 0.8);
    this.headlight.target.position.set(position.x + sin * 22, position.y - 0.2, position.z + cos * 22);
  }

  /** Kendaraan ikut naik turun bersama jembatan, lalu bergetar di atas papannya dan di kerikil. */
  private shake({ root }: VehicleModel, racer: Racer, seed: number): void {
    const { position, rotation } = root;
    const heading = rotation.y;
    if (this.sway) {
      const { x, z } = position;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      const { sway } = this;
      const { x: driftX, z: driftZ } = sway.drift(x, z);
      position.set(x + driftX, position.y + sway.lift(x, z), z + driftZ);
      rotation.x -= (sway.lift(x + sin, z + cos) - sway.lift(x - sin, z - cos)) / 2;
      rotation.z += (sway.lift(x + cos, z - sin) - sway.lift(x - cos, z + sin)) / 2;
    }
    const rough = this.track.isSuspended(racer.at.index)
      ? 'bridge'
      : racer.surface === SURFACES.pebbles
        ? 'pebbles'
        : racer.surface === SURFACES.gravel
          ? 'gravel'
          : null;
    const rattle = rattleAt(rough, forwardSpeed(racer.state), gameTime.value, seed);
    if (racer === this.player && this.cameraShake) {
      const sway = rough === 'pebbles' ? rattle.roll * 1.4 : 0;
      this.playerPosition.set(position.x + Math.cos(heading) * sway, position.y + rattle.lift * CAMERA_RATTLE, position.z - Math.sin(heading) * sway);
    }
    position.y += rattle.lift;
    rotation.x += rattle.pitch;
    rotation.z += rattle.roll;
  }

  private drawShowcase(dt: number): void {
    const player = this.models[this.models.length - 1];
    const { x, y, z, heading } = this.player.state;
    this.hideGhostModels();
    this.garage.forEach(({ model, tag, lights }) => {
      const shown = model === player;
      model.root.visible = shown;
      tag.visible = false;
      if (shown) lights.update(this.lightsOn, false);
    });
    const shownHeading = heading + this.showcaseTurn;
    player.root.position.set(x, y, z);
    this.tilt(player, this.player, shownHeading);
    this.aimHeadlight(player.root.position, shownHeading);
    if (dt > 0) player.animate({ speed: SHOWCASE_SPEED, steer: 0 }, dt);
    this.wind.hide();
    this.input.consumeMouse();
    this.follow.showcase(player.root.position, heading);
    this.world.followSun(player.root.position);
    this.renderer.render(this.world.scene, this.follow.camera);
  }

  private drawPodium(dt: number): void {
    if (!this.podiumStage) return;
    this.podiumStage.update(dt);
    this.garage.forEach(({ model, tag, lights }) => {
      const rank = this.podiumWinners.indexOf(model);
      model.root.visible = rank >= 0;
      tag.visible = rank >= 0 && this.racerSkins[this.racerSkins.length - 1]?.id !== this.skinIdOf(model);
      if (rank >= 0) {
        model.root.position.copy(this.podiumPositions[rank]);
        model.root.rotation.set(0, this.podiumHeading + (rank === 1 ? 0.18 : rank === 2 ? -0.18 : 0), 0);
        lights.update(this.lightsOn, false);
        if (dt > 0) model.animate({ speed: 5, steer: 0 }, dt);
        fadeNameTag(tag, this.follow.camera);
      }
    });

    // Meriam konfeti warna-warni dari panggung podium yang melambung tinggi lalu melayang turun.
    const center = this.podiumStage.group.position;
    this.confettiCarry += dt * 48;
    const count = Math.floor(this.confettiCarry);
    this.confettiCarry -= count;
    const at = new Vector3();
    const vel = new Vector3();
    for (let i = 0; i < count; i++) {
      const side = (Math.random() - 0.5) * 12;
      at.set(center.x + side, center.y + 0.4, center.z + (Math.random() - 0.5) * 4);
      vel.set((Math.random() - 0.5) * 5, 7.5 + Math.random() * 4.5, (Math.random() - 0.5) * 4);
      const color = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      this.particles.emit('blade', at, vel, color, 0.28 + Math.random() * 0.14, 2.2 + Math.random() * 0.8);
    }

    this.aimHeadlight(this.podiumPositions[0], this.podiumHeading);
    this.wind.hide();
    this.input.consumeMouse();
    this.follow.podium(center, this.podiumHeading, dt);
    this.world.followSun(center);
    this.renderer.render(this.world.scene, this.follow.camera);
  }

  private skinIdOf(target: VehicleModel): string | undefined {
    for (const [skin, { model }] of this.garage) if (model === target) return skin.id;
    return undefined;
  }

  private updateGhostVisual(dt: number): void {
    if (!this.ghostModel || !this.activeGhost || this.mode !== 'timeTrial') return;
    const pose = ghostPoseAt(this.activeGhost, this.race.countdown > 0 ? 0 : this.race.time);
    if (!pose) {
      this.ghostModel.root.visible = false;
      return;
    }
    this.ghostModel.root.visible = true;
    this.ghostModel.root.position.set(pose.x, pose.y, pose.z);
    const at = this.track.project(pose.x, pose.z);
    const { ahead, left } = slopeAt(at, pose.heading);
    this.ghostModel.root.rotation.set(-Math.atan(ahead), pose.heading, Math.atan(left));
    if (dt > 0 && this.race.countdown === 0) this.ghostModel.animate({ speed: pose.speed, steer: 0 }, dt);
  }

  private draw(dt: number): void {
    const t = this.accumulator / STEP;
    if (this.sway && dt > 0) this.sway.update(this.race.racers.map(({ state }) => ({ x: state.x, z: state.z, speed: Math.abs(forwardSpeed(state)) })), dt);
    this.race.racers.forEach((racer, i) => {
      const { previous: a, state: b } = racer;
      const skin = this.racerSkins[i];
      const entry = this.takeFromGarage(skin);
      const { model, lights } = entry;
      model.root.visible = true;
      model.root.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
      const heading = a.heading + turn * t;
      this.tilt(model, racer, heading);
      if (racer === this.player) {
        this.playerPosition.copy(model.root.position);
        this.aimHeadlight(model.root.position, heading);
      }
      this.shake(model, racer, i * 1.7);
      const forward = forwardSpeed(b);
      lights.update(this.lightsOn, forward > 0.5 && racer.input.brake > 0);
      if (dt > 0) {
        model.animate({ speed: forward, steer: b.steer }, dt);
        this.spray.update(racer, skin.stance, this.follow.camera.position, dt);
      }
    });

    this.updateGhostVisual(dt);

    const { state } = this.player;
    const speed = forwardSpeed(state);
    const mouse = this.input.consumeMouse();
    if (this.view === 'finish') this.follow.orbitFront(this.playerPosition, state.heading, dt);
    else this.follow.update(this.playerPosition, state.heading, speed, this.controlled ? mouse : NO_MOUSE, dt, slopeAt(this.player.at, state.heading).ahead);
    const playerModel = this.models[this.models.length - 1];
    this.wind.update(playerModel.root, this.player.finishTime === null ? this.player.slipstream : 0, dt);
    this.garage.forEach(({ model, tag }) => {
      if (model === playerModel || !this.models.includes(model)) tag.visible = false;
      else fadeNameTag(tag, this.follow.camera);
    });
    this.world.followSun(this.playerPosition);
    this.hud.update(this.race, this.player);
    this.renderer.render(this.world.scene, this.follow.camera);
  }
}
