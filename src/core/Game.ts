import { ACESFilmicToneMapping, Box3, Group, PCFShadowMap, Vector3, WebGLRenderer, type Sprite } from 'three';
import { text } from '../i18n';
import { BotDriver } from '../race/BotDriver';
import { BOT_SKILLS, COOLDOWN_SKILL } from '../race/bots';
import { adjustSkill, DEFAULT_DIFFICULTY, type Difficulty } from '../race/difficulty';
import { Race } from '../race/Race';
import { Racer } from '../race/Racer';
import { buildRacingLine, type RacingLine } from '../race/racingLine';
import { buildScenery } from '../track/buildScenery';
import { buildTrackMesh } from '../track/buildTrackMesh';
import { THEMES, type Theme } from '../track/themes';
import { Track, type TrackDefinition } from '../track/Track';
import type { Hud } from '../ui/Hud';
import { createNameTag, fadeNameTag } from '../vehicle/nameTag';
import { drawBotSkins, SKINS, type Skin } from '../vehicle/skins';
import type { VehicleModel } from '../vehicle/VehicleModel';
import { forwardSpeed } from '../vehicle/VehiclePhysics';
import type { Soundscape } from '../audio/Soundscape';
import { Particles } from '../effects/Particles';
import { VehicleSpray } from '../effects/VehicleSpray';
import { createWorld, type World } from './createWorld';
import { disposeScene } from './disposeScene';
import { FollowCamera } from './FollowCamera';
import { Input } from './Input';
import { AdaptiveResolution, DEFAULT_QUALITY, type Quality } from './quality';
import { gameTime } from './time';
import { redrawText } from './worldText';

/** Fisika selalu maju 1/60 detik, jadi rasa mengemudi sama di monitor 60 Hz maupun 144 Hz. */
const STEP = 1 / 60;
const NO_MOUSE = { x: 0, y: 0 };
/** Kecepatan pura-pura di menu, supaya kaki dan roda kendaraan terlihat bergerak. */
const SHOWCASE_SPEED = 9;
/** Jumlah piksel terbanyak pada kualitas otomatis, setara layar 2560 x 1440. */
const AUTO_PIXELS = 2560 * 1440;

/**
 * race: kamera mengikuti dari belakang.
 * showcase: menyorot kendaraan pemain di garis start, peserta lain disembunyikan.
 * finish: menyorot kendaraan pemain yang masih melaju setelah finis.
 */
export type View = 'race' | 'showcase' | 'finish';

/** Menghubungkan balapan dengan gambar, kamera, dan masukan pemain. */
export class Game {
  track!: Track;
  readonly input = new Input();
  race!: Race;
  player!: Racer;
  /** Balapan berjalan. */
  running = false;
  /** Pemain memegang kendali. Mati di menu dan layar hasil, walau bot masih melaju. */
  controlled = false;
  /** Dipanggil satu kali saat pemain melewati garis finis. */
  onPlayerFinish: () => void = () => {};

  private renderer: WebGLRenderer;
  private world: World;
  private particles = new Particles();
  private spray = new VehicleSpray(this.particles);
  private quality: Quality = DEFAULT_QUALITY;
  private adaptive = new AdaptiveResolution();
  private follow = new FollowCamera();
  private line!: RacingLine;
  /** Jalan dan pemandangan map yang sedang dimuat. */
  private scenery = new Group();
  private view: View = 'race';
  /** Putaran kendaraan oleh pemain di menu (radian). */
  private showcaseTurn = 0;
  /** Kendaraan setiap peserta, sejajar dengan race.racers. */
  racerSkins: Skin[] = [];
  private skin: Skin = SKINS[0];
  /** Setiap jenis kendaraan dibuat sekali saja, lalu dipakai ulang di balapan berikutnya. */
  private garage = new Map<Skin, { model: VehicleModel; tag: Sprite }>();
  /** Sejajar dengan race.racers. */
  private models: VehicleModel[] = [];
  private bots: BotDriver[] = [];
  private difficulty: Difficulty = DEFAULT_DIFFICULTY;
  private accumulator = 0;
  private lastTime = 0;
  private playerPosition = new Vector3();

  constructor(
    canvas: HTMLCanvasElement,
    definition: TrackDefinition,
    private hud: Hud,
    private sound: Soundscape,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.world = createWorld(this.renderer);
    this.world.scene.add(this.particles.points);

    this.loadMap(definition);

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  /** Mengganti map, lalu menyiapkan balapan baru di sana. */
  loadMap(definition: TrackDefinition): void {
    if (this.track?.definition !== definition) {
      this.world.scene.remove(this.scenery);
      disposeScene(this.scenery);
      this.track = new Track(definition);
      this.line = buildRacingLine(this.track);
      this.scenery = new Group().add(buildTrackMesh(this.track), buildScenery(this.track));
      this.world.scene.add(this.scenery);
      const theme: Theme = THEMES[definition.theme];
      this.world.applyTheme(theme);
      this.spray.setTheme(theme);
      this.sound.setMap(definition.theme);
      this.particles.setLight(theme.sun.color, 0.45 + theme.sun.intensity * 0.22);
      this.follow.setViewDistance(theme.fog[1]);
      this.applyDetail();
    }
    this.newRace();
  }

  /** Menyiapkan balapan baru di garis start. Pemain mulai dari posisi paling belakang. */
  newRace(): void {
    this.player = new Racer(this.skin.id, { drive: () => this.input.drive() }, true);
    this.bots = BOT_SKILLS.map((skill) => new BotDriver(adjustSkill(skill, this.difficulty)));
    const skins = drawBotSkins(this.skin, this.bots.length);
    const bots = this.bots.map((driver, i) => new Racer(skins[i].id, driver));
    this.race = new Race(this.track, this.line, [...bots, this.player], () => new BotDriver(COOLDOWN_SKILL));
    // Urutannya sama dengan peserta: bot dulu, pemain paling akhir.
    this.racerSkins = [...skins, this.skin];
    this.models = this.racerSkins.map((skin) => this.takeFromGarage(skin).model);
    this.garage.forEach(({ model }) => (model.root.visible = this.models.includes(model)));
    this.accumulator = 0;
    this.particles.clear();
    this.sound.setRace(this.race.racers, this.racerSkins.map(({ id }) => id));
    this.follow.snapTo(this.player.state.heading);
  }

  private takeFromGarage(skin: Skin): { model: VehicleModel; tag: Sprite } {
    let entry = this.garage.get(skin);
    if (!entry) {
      entry = { model: skin.create(), tag: createNameTag(() => text.skins[skin.id].bot) };
      // Kendaraan yang tinggi mengangkat papan namanya sendiri, supaya tidak menembusnya.
      const top = new Box3().setFromObject(entry.model.root).max.y;
      entry.tag.position.y = Math.max(entry.tag.position.y, top + 0.2);
      entry.model.root.add(entry.tag);
      this.world.scene.add(entry.model.root);
      this.garage.set(skin, entry);
    }
    return entry;
  }

  /** Mengganti kendaraan pemain dan menyiapkan ulang garis start. */
  setSkin(skin: Skin): void {
    this.skin = skin;
    this.newRace();
  }

  /** Langsung berlaku, juga di tengah balapan yang sedang dijeda. */
  setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.bots.forEach((bot, i) => (bot.skill = adjustSkill(BOT_SKILLS[i], difficulty)));
  }

  /** Menulis ulang papan nama, gerbang, dan papan toko setelah bahasa diganti. */
  refreshText(): void {
    redrawText(this.world.scene);
  }

  setView(view: View): void {
    if (view === this.view) return;
    this.view = view;
    this.showcaseTurn = 0;
    this.follow.snapTo(this.player.state.heading);
  }

  turnShowcase(radians: number): void {
    this.showcaseTurn += radians;
  }

  setMouseSensitivity(value: number): void {
    this.follow.sensitivity = value;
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
    for (const mesh of this.scenery.children) if (mesh.userData.detail) mesh.visible = this.quality !== 'ringan';
  }

  private resize(): void {
    // Dibaca ulang setiap kali, karena kerapatan layar berubah saat jendela pindah monitor atau di-zoom.
    const density = window.devicePixelRatio;
    const ratio = {
      otomatis: Math.min(2, density, Math.sqrt(AUTO_PIXELS / (window.innerWidth * window.innerHeight))) * this.adaptive.scale,
      ringan: Math.min(1, density),
      // Di layar biasa digambar lebih besar dari layarnya lalu diperkecil, supaya tepinya lebih mulus.
      tinggi: Math.min(2, Math.max(1.5, density)),
    }[this.quality];
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.follow.resize(window.innerWidth, window.innerHeight);
    this.particles.resize(window.innerHeight * ratio);
  }

  private frame(time: number): void {
    // Dibatasi supaya permainan tidak melompat setelah tab lama ditinggal.
    const elapsed = time - this.lastTime;
    const dt = Math.min(0.1, Math.max(0, elapsed / 1000));
    this.lastTime = time;
    if (this.quality === 'otomatis' && this.adaptive.sample(elapsed)) this.resize();
    if (this.running || this.view === 'showcase') gameTime.value += dt;

    if (this.running) {
      const wantsReset = this.input.consumePress('KeyR');
      if (wantsReset && this.controlled && this.race.countdown === 0) this.race.resetToRoad(this.player);
      this.accumulator += dt;
      while (this.accumulator >= STEP) {
        const wasRacing = this.player.finishTime === null;
        this.race.step(STEP);
        this.accumulator -= STEP;
        if (wasRacing && this.player.finishTime !== null) this.onPlayerFinish();
      }
    }
    if (this.view === 'showcase') this.drawShowcase(dt);
    else this.draw(this.running ? dt : 0);
    this.playSound(dt);
  }

  private playSound(dt: number): void {
    // Kolom pertama matriks kamera adalah arah kanannya.
    const [x, , z] = this.follow.camera.matrixWorld.elements;
    this.sound.update({
      race: this.race,
      player: this.player,
      gaits: this.models.map(({ gait }) => gait),
      right: { x, z },
      running: this.running,
      playerThrottle: this.controlled ? this.input.drive().throttle : 0,
      dt,
    });
  }

  private drawShowcase(dt: number): void {
    const player = this.models[this.models.length - 1];
    const { x, y, z, heading } = this.player.state;
    this.garage.forEach(({ model, tag }) => {
      model.root.visible = model === player;
      tag.visible = false;
    });
    player.root.position.set(x, y, z);
    player.root.rotation.y = heading + this.showcaseTurn;
    if (dt > 0) player.animate({ speed: SHOWCASE_SPEED, steer: 0 }, dt);
    this.input.consumeMouse();
    this.follow.showcase(player.root.position, heading);
    this.world.followSun(player.root.position);
    this.renderer.render(this.world.scene, this.follow.camera);
  }

  private draw(dt: number): void {
    // Haluskan gerakan di antara dua langkah fisika.
    const t = this.accumulator / STEP;
    this.race.racers.forEach((racer, i) => {
      const { previous: a, state: b } = racer;
      const model = this.models[i];
      model.root.visible = true;
      model.root.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      model.root.rotation.y = a.heading + (b.heading - a.heading) * t;
      if (dt > 0) {
        model.animate({ speed: forwardSpeed(b), steer: b.steer }, dt);
        this.spray.update(racer, this.racerSkins[i].stance, this.follow.camera.position, dt);
      }
      if (racer === this.player) this.playerPosition.copy(model.root.position);
    });

    const { state } = this.player;
    const speed = forwardSpeed(state);
    // Selalu dikosongkan, tapi hanya dipakai saat bermain: di menu, mouse tidak boleh memutar kamera.
    const mouse = this.input.consumeMouse();
    if (this.view === 'finish') this.follow.orbitFront(this.playerPosition, state.heading, dt);
    else this.follow.update(this.playerPosition, state.heading, speed, this.controlled ? mouse : NO_MOUSE, dt);
    const playerModel = this.models[this.models.length - 1];
    this.garage.forEach(({ model, tag }) => {
      if (model === playerModel) tag.visible = false;
      else fadeNameTag(tag, this.follow.camera);
    });
    this.world.followSun(this.playerPosition);
    this.hud.update(this.race, this.player);
    this.renderer.render(this.world.scene, this.follow.camera);
  }
}
