import './style.css';
import { Soundscape, type SoundMode } from './audio/Soundscape';
import { Game, type GameMode } from './core/Game';
import { setLanguage, text } from './i18n';
import { bestCupPlace, CupSession, submitCupPlace } from './race/cup';
import { submitGhost, timeTrialRecordFor } from './race/ghost';
import { ALL_MAPS, nextMap, RACE_MAPS, RANDOM_MAP } from './track/maps';
import { DEFAULT_TIME, isTimeOfDay, type TimeOfDay } from './track/timeOfDay';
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
const TIME_KEY = 'gameku.time';

const canvas = $<HTMLCanvasElement>('#game');

let currentMode: GameMode = 'race';
let cup: CupSession | null = null;
let resultsTimer = 0;
let previousRecord: number | null = null;
/** Setting bisa dibuka dari layar awal maupun saat jeda. */
let settingsOpenedFrom: Screen = 'home';
let mapReady = Promise.resolve(false);

/** Setting tidak ada di sini: suaranya mengikuti layar asalnya. */
const SOUND_MODES: Partial<Record<Screen, SoundMode>> = {
  home: 'menu',
  garage: 'menu',
  playing: 'race',
  paused: 'paused',
  results: 'finish',
  podium: 'menu',
  loading: 'paused',
};

const sound = new Soundscape();
sound.listen();
const hud = new Hud();
const game = new Game(canvas, hud, sound);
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

// Pilihan Mode Permainan di halaman awal
for (const radio of document.querySelectorAll<HTMLInputElement>('#mode-choice input')) {
  radio.addEventListener('change', () => {
    currentMode = radio.value as GameMode;
    cup = null;
    game.setCupBotSkins(null);
    game.setMode(currentMode);
    syncHudContext();
    describeHome();
  });
}

// Pilihan Waktu / Cuaca (tersimpan di browser dan langsung mengubah langit & lampu kendaraan)
const savedTime = localStorage.getItem(TIME_KEY);
const initialTime: TimeOfDay = isTimeOfDay(savedTime) ? savedTime : DEFAULT_TIME;
game.setTimeOfDay(initialTime);
for (const radio of document.querySelectorAll<HTMLInputElement>('#time-choice input')) {
  radio.checked = radio.value === initialTime;
  radio.addEventListener('change', () => {
    if (!isTimeOfDay(radio.value)) return;
    game.setTimeOfDay(radio.value);
    localStorage.setItem(TIME_KEY, radio.value);
  });
}

function syncHudContext(): void {
  hud.setContext(currentMode, cup?.roundNumber ?? 1, cup?.totalRounds ?? RACE_MAPS.length);
}

function show(next: Screen): void {
  if (screens.current === 'results') results.hide();
  game.running = next === 'playing' || next === 'results';
  game.controlled = next === 'playing';
  game.input.clear();
  const mode = SOUND_MODES[next];
  if (mode) sound.setMode(mode);
  if (next === 'home' || next === 'garage') game.setView('showcase');
  else if (next === 'results') game.setView('finish');
  else if (next !== 'settings' && next !== 'podium') game.setView('race');
  if (next === 'home') describeHome();
  screens.show(next);
  if (next === 'garage') garage.open();
  if (next === 'results') {
    results.show({
      mode: currentMode,
      race: game.race,
      player: game.player,
      skins: game.racerSkins,
      previousRecord,
      cup,
    });
    if (currentMode === 'race') {
      $('#same-map').hidden = ALL_MAPS.some(({ id }) => id === maps.value);
    }
  }
  if (next !== 'playing' && document.pointerLockElement) document.exitPointerLock();
}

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

async function load(definition: TrackDefinition): Promise<boolean> {
  const loaded = game.loadMap(definition);
  if (game.loading) loading.show(definition, game.timeOfDay);
  const latest = await loaded;
  if (latest) loading.hide();
  describeHome();
  return latest;
}

/** Memuat map pilihan pemain, atau hasil undian. */
function loadNextMap(): void {
  mapReady = load(nextMap(maps.value, game.track?.definition));
}

/** Mulai balapan sesuai mode yang dipilih. */
async function start(): Promise<void> {
  if (currentMode === 'cup') {
    const startChoice = RACE_MAPS.find(({ id }) => id === maps.value);
    cup = new CupSession(garage.selected, startChoice);
    game.setCupBotSkins(cup.botSkins);
    game.setMode('cup');
    syncHudContext();
    mapReady = load(cup.currentMap);
  } else {
    cup = null;
    game.setCupBotSkins(null);
    game.setMode(currentMode);
    syncHudContext();
    if (!game.track && !game.loading) loadNextMap();
  }
  if (game.loading) show('loading');
  if (await mapReady) play();
}

function play(): void {
  syncHudContext();
  show('playing');
  void lockPointer();
  if (game.player.finishTime !== null) scheduleResults();
}

/** Balapan baru di map / seri yang sama. */
function restart(): void {
  window.clearTimeout(resultsTimer);
  if (currentMode === 'cup' && cup) cup.revertRound();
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
  cup = null;
  game.setCupBotSkins(null);
  loadNextMap();
  show('home');
}

function scheduleResults(): void {
  window.clearTimeout(resultsTimer);
  resultsTimer = window.setTimeout(() => show('results'), RESULTS_DELAY);
}

function openPodium(): void {
  if (!cup) return;
  // Pastikan skor seri terakhir sudah dihitung.
  cup.scoreRound(game.race.standings());
  submitCupPlace(cup.playerRank());
  const topThree = cup.standings().slice(0, 3).map((e) => e.skin);
  results.showPodium(cup);
  show('podium');
  game.showPodium(topThree);
  if (cup.playerRank() <= 3) sound.celebrate();
}

async function handlePrimaryAfterRace(): Promise<void> {
  if (currentMode === 'timeTrial') {
    restart();
    return;
  }
  if (currentMode === 'cup' && cup) {
    // Kunci skor seri saat ini sebelum pindah seri atau masuk podium.
    cup.scoreRound(game.race.standings());
    if (!cup.nextRound()) {
      openPodium();
      return;
    }
    syncHudContext();
    mapReady = load(cup.currentMap);
    if (game.loading) show('loading');
    if (await mapReady) play();
    return;
  }
  loadNextMap();
  if (game.loading) show('loading');
  if (await mapReady) play();
}

game.onSplit = (split) => hud.showSplit(split);

game.onPlayerFinish = () => {
  const mapId = game.track.definition.id;
  const finishTime = game.player.finishTime!;
  if (currentMode === 'timeTrial' && game.finishedGhostRun) {
    previousRecord = submitGhost(mapId, game.finishedGhostRun);
    // Catat juga ke rekor umum map kalau lebih cepat.
    submitRecord(mapId, finishTime);
  } else {
    previousRecord = submitRecord(mapId, finishTime);
  }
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
onClick('#again', () => void handlePrimaryAfterRace());
onClick('#same-map', restart);
onClick('#results-home', backToHome);
onClick('#podium-again', () => void start());
onClick('#podium-home', backToHome);

function describeHome(): void {
  $('#home-skin').textContent = text.skins[garage.selected.id].name;
  const chosen = ALL_MAPS.find(({ id }) => id === maps.value);

  if (currentMode === 'cup') {
    $('#map-info').textContent = text.home.cupInfo(RACE_MAPS.length, bestCupPlace());
    return;
  }

  if (currentMode === 'timeTrial') {
    const active = chosen ?? game.track?.definition;
    if (!active) {
      $('#map-info').textContent = text.home.randomInfo;
      return;
    }
    const dist = formatDistance(trackOf(active).length * active.laps);
    const ghostBest = timeTrialRecordFor(active.id);
    $('#map-info').textContent = text.home.timeTrialInfo(dist, ghostBest === null ? null : formatTime(ghostBest));
    return;
  }

  const record = chosen ? recordFor(chosen.id) : null;
  $('#map-info').textContent = !chosen
    ? text.home.randomInfo
    : `${formatDistance(trackOf(chosen).length * chosen.laps)}, ${record === null ? text.home.noRecord : text.home.record(formatTime(record))}`;
  $('#same-map').hidden = maps.value !== RANDOM_MAP;
}

// Menyeret area kosong di layar awal dan garasi memutar kendaraan.
for (const stage of document.querySelectorAll<HTMLElement>('.stage')) {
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

document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) pause();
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

if (import.meta.env.DEV) Object.assign(window, { __game: game, __sound: sound });
