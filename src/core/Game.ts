import { ACESFilmicToneMapping, Box3, Group, PCFShadowMap, Vector3, WebGLRenderer, type Object3D, type Sprite } from 'three';
import { text } from '../i18n';
import { BotDriver } from '../race/BotDriver';
import { BOT_SKILLS, COOLDOWN_SKILL } from '../race/bots';
import { adjustSkill, DEFAULT_DIFFICULTY, type Difficulty } from '../race/difficulty';
import { Race } from '../race/Race';
import { Racer } from '../race/Racer';
import type { RacingLine } from '../race/racingLine';
import type { BridgeSway } from '../track/BridgeSway';
import { buildMap, builtMaps, type BuiltMap } from '../track/buildMap';
import { THEMES, type Theme } from '../track/themes';
import { slopeAt, type Track, type TrackDefinition } from '../track/Track';
import type { Hud } from '../ui/Hud';
import { createNameTag, fadeNameTag } from '../vehicle/nameTag';
import { drawBotSkins, SKINS, type Skin } from '../vehicle/skins';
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

/**
 * race: kamera mengikuti dari belakang.
 * showcase: menyorot kendaraan pemain di garis start, peserta lain disembunyikan.
 * finish: menyorot kendaraan pemain yang masih melaju setelah finis.
 */
export type View = 'race' | 'showcase' | 'finish';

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

  private renderer: WebGLRenderer;
  private world: World;
  private particles = new Particles();
  private spray = new VehicleSpray(this.particles);
  private wind = new WindLines();
  private quality: Quality = DEFAULT_QUALITY;
  private adaptive = new AdaptiveResolution();
  private follow = new FollowCamera();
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
    private hud: Hud,
    private sound: Soundscape,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.world = createWorld(this.renderer);
    this.world.scene.add(this.particles.points, this.wind.mesh);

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
    const { definition } = track;
    const theme: Theme = THEMES[definition.theme];
    this.world.applyTheme(theme);
    this.spray.setTheme(theme);
    this.sound.setMap(definition.theme);
    this.particles.setLight(theme.sun.color, 0.45 + theme.sun.intensity * 0.22);
    this.follow.setViewDistance(theme.fog[1]);
    this.applyDetail();
    this.newRace();
  }

  /** Menyiapkan shader, lalu mengunggah seluruh map ke GPU, supaya tidak tersendat di tengah balapan. */
  private async warmUp(): Promise<void> {
    const { scene } = this.world;
    await breathe();
    await this.renderer.compileAsync(scene, this.follow.camera);
    await breathe();
    // Biasanya yang di luar pandangan dilewati. Kali ini semuanya digambar sekali, di balik layar memuat.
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
      // Arah hadap diputar lebih dulu, baru dimiringkan mengikuti jalan.
      entry.model.root.rotation.order = 'YXZ';
      this.world.scene.add(entry.model.root);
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
    if (this.loading) return;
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

  /** Memutar kendaraan ke arah hadapnya, lalu merebahkannya di atas jalan yang miring. */
  private tilt({ root }: VehicleModel, racer: Racer, heading: number): void {
    const { ahead, left } = slopeAt(racer.at, heading);
    root.rotation.set(-Math.atan(ahead), heading, Math.atan(left));
  }

  /** Kendaraan ikut naik turun bersama jembatan, lalu bergetar di atas papannya dan di kerikil. Hanya gambarnya, fisikanya tidak tahu apa-apa. */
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
    this.garage.forEach(({ model, tag }) => {
      model.root.visible = model === player;
      tag.visible = false;
    });
    player.root.position.set(x, y, z);
    this.tilt(player, this.player, heading + this.showcaseTurn);
    if (dt > 0) player.animate({ speed: SHOWCASE_SPEED, steer: 0 }, dt);
    this.wind.hide();
    this.input.consumeMouse();
    this.follow.showcase(player.root.position, heading);
    this.world.followSun(player.root.position);
    this.renderer.render(this.world.scene, this.follow.camera);
  }

  private draw(dt: number): void {
    // Haluskan gerakan di antara dua langkah fisika.
    const t = this.accumulator / STEP;
    if (this.sway && dt > 0) this.sway.update(this.race.racers.map(({ state }) => ({ x: state.x, z: state.z, speed: Math.abs(forwardSpeed(state)) })), dt);
    this.race.racers.forEach((racer, i) => {
      const { previous: a, state: b } = racer;
      const model = this.models[i];
      model.root.visible = true;
      model.root.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      this.tilt(model, racer, a.heading + (b.heading - a.heading) * t);
      if (racer === this.player) this.playerPosition.copy(model.root.position);
      this.shake(model, racer, i * 1.7);
      if (dt > 0) {
        model.animate({ speed: forwardSpeed(b), steer: b.steer }, dt);
        this.spray.update(racer, this.racerSkins[i].stance, this.follow.camera.position, dt);
      }
    });

    const { state } = this.player;
    const speed = forwardSpeed(state);
    // Selalu dikosongkan, tapi hanya dipakai saat bermain: di menu, mouse tidak boleh memutar kamera.
    const mouse = this.input.consumeMouse();
    if (this.view === 'finish') this.follow.orbitFront(this.playerPosition, state.heading, dt);
    else this.follow.update(this.playerPosition, state.heading, speed, this.controlled ? mouse : NO_MOUSE, dt, slopeAt(this.player.at, state.heading).ahead);
    const playerModel = this.models[this.models.length - 1];
    this.wind.update(playerModel.root, this.player.finishTime === null ? this.player.slipstream : 0, dt);
    this.garage.forEach(({ model, tag }) => {
      if (model === playerModel) tag.visible = false;
      else fadeNameTag(tag, this.follow.camera);
    });
    this.world.followSun(this.playerPosition);
    this.hud.update(this.race, this.player);
    this.renderer.render(this.world.scene, this.follow.camera);
  }
}
