import './style.css';
import { Soundscape, type SoundMode } from './audio/Soundscape';
import { Game } from './core/Game';
import { setLanguage, text } from './i18n';
import { ALL_MAPS, nextMap } from './track/maps';
import type { TrackDefinition } from './track/Track';
import { trackOf } from './track/trackOf';
import { formatDistance, formatTime } from './ui/format';
import { GarageScreen } from './ui/GarageScreen';
import { Hud } from './ui/Hud';
import { LoadingScreen } from './ui/LoadingScreen';
import { MapPicker } from './ui/MapPicker';
import { recordFor, submitRecord } from './ui/records';
import { Results } from './ui/Results';
import { Screens, type Screen } from './ui/Screens';
import { SettingsScreen } from './ui/SettingsScreen';
import { translatePage } from './ui/translatePage';

const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const onClick = (selector: string, action: () => void) => $(selector).addEventListener('click', action);

/** Jeda antara melewati garis finis dan munculnya layar hasil. */
const RESULTS_DELAY = 1800;

const canvas = $<HTMLCanvasElement>('#game');

const sound = new Soundscape();
sound.listen();
const game = new Game(canvas, new Hud(), sound);
const loading = new LoadingScreen();
const screens = new Screens();
const results = new Results();
const garage = new GarageScreen((skin) => {
  game.setSkin(skin);
  sound.playPreview();
});
const maps = new MapPicker(() => {
  loadNextMap();
  describeHome();
});

new SettingsScreen({
  onLanguage: (language) => {
    setLanguage(language);
    translatePage(language);
    maps.refreshText();
    garage.refreshText();
    game.refreshText();
    describeHome();
  },
  onSensitivity: (value) => game.setMouseSensitivity(value),
  onDifficulty: (value) => game.setDifficulty(value),
  onQuality: (value) => game.setQuality(value),
  onShake: (on) => game.setCameraShake(on),
  onVolume: (value) => sound.setVolume(value),
});
game.setSkin(garage.selected);

let resultsTimer = 0;
let previousRecord: number | null = null;
/** Setting bisa dibuka dari layar awal maupun saat jeda. */
let settingsOpenedFrom: Screen = 'home';

/** Setting tidak ada di sini: suaranya mengikuti layar asalnya. */
const SOUND_MODES: Partial<Record<Screen, SoundMode>> = { home: 'menu', garage: 'menu', playing: 'race', paused: 'paused', results: 'finish', loading: 'paused' };

function show(next: Screen): void {
  if (screens.current === 'results') results.hide();
  game.running = next === 'playing' || next === 'results';
  game.controlled = next === 'playing';
  game.input.clear();
  const mode = SOUND_MODES[next];
  if (mode) sound.setMode(mode);
  if (next === 'home' || next === 'garage') game.setView('showcase');
  else if (next === 'results') game.setView('finish');
  else if (next !== 'settings') game.setView('race');
  if (next === 'home') describeHome();
  screens.show(next);
  if (next === 'garage') garage.open();
  if (next === 'results') results.show({ race: game.race, player: game.player, skins: game.racerSkins, previousRecord });
  if (next !== 'playing' && document.pointerLockElement) document.exitPointerLock();
}

/**
 * Mengunci kursor supaya mouse bisa memutar kamera tanpa mentok di tepi layar.
 * Chrome menolak selama sekitar satu detik setelah Esc, jadi dicoba lagi beberapa kali.
 */
async function lockPointer(attempts = 6): Promise<void> {
  try {
    await canvas.requestPointerLock();
  } catch {
    if (attempts <= 1) return;
    setTimeout(() => {
      if (screens.current === 'playing' && !document.pointerLockElement) void lockPointer(attempts - 1);
    }, 300);
  }
}

// Alur balapan

/** Selesai saat map yang terakhir diminta siap dipakai. */
let mapReady = Promise.resolve(false);

async function load(definition: TrackDefinition): Promise<boolean> {
  const loaded = game.loadMap(definition);
  if (game.loading) loading.show(definition);
  const latest = await loaded;
  if (latest) loading.hide();
  return latest;
}

/** Memuat map pilihan pemain, atau hasil undian. */
function loadNextMap(): void {
  mapReady = load(nextMap(maps.value, game.track?.definition));
}

/** Mulai balapan begitu map siap. Kalau belum, layar memuat tampil penuh. */
async function start(): Promise<void> {
  if (game.loading) show('loading');
  if (await mapReady) play();
}

function play(): void {
  show('playing');
  void lockPointer();
  // Pemain bisa menjeda tepat setelah finis, sebelum layar hasil sempat muncul.
  if (game.player.finishTime !== null) scheduleResults();
}

/** Balapan baru di map yang sama. */
function restart(): void {
  window.clearTimeout(resultsTimer);
  game.newRace();
  play();
}

function pause(): void {
  if (screens.current !== 'playing') return;
  window.clearTimeout(resultsTimer);
  show('paused');
}

function backToHome(): void {
  window.clearTimeout(resultsTimer);
  loadNextMap();
  show('home');
}

function scheduleResults(): void {
  window.clearTimeout(resultsTimer);
  resultsTimer = window.setTimeout(() => show('results'), RESULTS_DELAY);
}

game.onPlayerFinish = () => {
  previousRecord = submitRecord(game.track.definition.id, game.player.finishTime!);
  scheduleResults();
};

// Tombol di setiap layar

function openSettings(): void {
  settingsOpenedFrom = screens.current;
  show('settings');
}

onClick('#play', () => void start());
onClick('#open-garage', () => show('garage'));
onClick('#open-settings', openSettings);
onClick('#garage-play', () => void start());
onClick('#garage-back', () => show('home'));
onClick('#settings-back', () => show(settingsOpenedFrom));
onClick('#resume', play);
onClick('#restart', restart);
onClick('#pause-settings', openSettings);
onClick('#pause-home', backToHome);
onClick('#again', () => {
  loadNextMap();
  void start();
});
onClick('#same-map', restart);
onClick('#results-home', backToHome);

function describeHome(): void {
  $('#home-skin').textContent = text.skins[garage.selected.id].name;
  const chosen = ALL_MAPS.find(({ id }) => id === maps.value);
  const record = chosen ? recordFor(chosen.id) : null;
  $('#map-info').textContent = !chosen
    ? text.home.randomInfo
    : `${formatDistance(trackOf(chosen).length * chosen.laps)}, ${record === null ? text.home.noRecord : text.home.record(formatTime(record))}`;
  // Dengan map acak, "Balapan lagi" selalu pindah map. Tombol ini untuk yang ingin mengejar rekor.
  $('#same-map').hidden = chosen !== undefined;
}

// Menyeret area kosong di layar awal dan garasi memutar kendaraan.
for (const stage of document.querySelectorAll<HTMLElement>('.stage')) {
  // Klik di area kosong tidak boleh melepas fokus dari kartu, supaya tombol panah tetap memilih kendaraan.
  stage.addEventListener('mousedown', (event) => {
    if (event.target === stage) event.preventDefault();
  });
  stage.addEventListener('pointerdown', (event) => {
    if (event.target === stage) stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (stage.hasPointerCapture(event.pointerId)) game.turnShowcase(event.movementX * 0.01);
  });
}

canvas.addEventListener('click', () => {
  if (screens.current === 'playing' && !document.pointerLockElement) void lockPointer();
});

// Esc melepas kursor, dan itu kita anggap sebagai jeda.
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) pause();
  // Kalau kunci baru didapat setelah game dijeda, lepaskan lagi supaya menu bisa diklik.
  else if (screens.current !== 'playing') document.exitPointerLock();
});
window.addEventListener('keydown', (event) => {
  if (event.code !== 'Escape') return;
  if (screens.current === 'playing') pause();
  else if (screens.current === 'settings') show(settingsOpenedFrom);
  else if (screens.current === 'garage') show('home');
});
window.addEventListener('blur', pause);

loadNextMap();
show('home');

// Hanya ada saat pengembangan: ketik __game di konsol browser untuk melihat isinya.
if (import.meta.env.DEV) Object.assign(window, { __game: game, __sound: sound });
