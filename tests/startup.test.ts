import { describe, expect, it, vi } from 'vitest';
import html from '../index.html?raw';
import { RACE_MAPS } from '../src/track/maps';
import { Track } from '../src/track/Track';

// Mock hanya bagian WebGL (Game & thumbnail) agar src/main.ts yang asli bisa dijalankan penuh di Node.
vi.mock('../src/ui/thumbnails', () => ({
  thumbnail: () => ({ tagName: 'IMG' }),
}));

vi.mock('../src/core/Game', () => {
  class MockGame {
    track = new Track(RACE_MAPS[0]);
    loading = false;
    running = false;
    controlled = false;
    mode = 'race';
    timeOfDay = 'bawaan';
    input = { clear: vi.fn() };
    player = { finishTime: null as number | null };
    race = { distance: 2000, racers: [], standings: () => [] };
    racerSkins = [];
    finishedGhostRun = null;
    onPlayerFinish = () => {};
    onSplit = () => {};
    loadMap = vi.fn(async (def) => {
      this.track = new Track(def);
      this.loading = false;
      return true;
    });
    setSkin = vi.fn();
    setMode = vi.fn((m) => {
      this.mode = m;
    });
    setTimeOfDay = vi.fn((t) => {
      this.timeOfDay = t;
    });
    setCupBotSkins = vi.fn();
    newRace = vi.fn();
    setView = vi.fn();
    refreshText = vi.fn();
    turnShowcase = vi.fn();
    setMouseSensitivity = vi.fn();
    setDifficulty = vi.fn();
    setQuality = vi.fn();
    setCameraShake = vi.fn();
    showPodium = vi.fn();
  }
  return { Game: MockGame };
});

interface FakeElement {
  id: string;
  tagName: string;
  hidden: boolean;
  checked: boolean;
  value: string;
  valueAsNumber: number;
  textContent: string;
  innerHTML: string;
  ariaLabel: string;
  ariaExpanded: string;
  ariaSelected: string;
  role: string;
  dataset: Record<string, string>;
  style: Record<string, string>;
  classList: {
    add: (...names: string[]) => void;
    remove: (...names: string[]) => void;
    toggle: (name: string, force?: boolean) => void;
    contains: (name: string) => boolean;
  };
  addEventListener: (type: string, fn: (event: any) => void) => void;
  click: () => void;
  dispatch: (type: string, event?: any) => void;
  focus: () => void;
  setAttribute: (k: string, v: string) => void;
  removeAttribute: (k: string) => void;
  append: (...nodes: any[]) => void;
  replaceChildren: (...nodes: any[]) => void;
  querySelector: (sel: string) => FakeElement | null;
  querySelectorAll: (sel: string) => FakeElement[];
  getBoundingClientRect: () => { top: number; bottom: number };
  scrollIntoView: () => void;
  requestPointerLock: () => Promise<void>;
  childElementCount: number;
  scrollHeight: number;
}

function makeElement(tagName: string, attrs: Record<string, string> = {}, withStubs = true): FakeElement {
  const listeners = new Map<string, ((event: any) => void)[]>();
  const classes = new Set((attrs.class ?? '').split(/\s+/).filter(Boolean));
  const dataset: Record<string, string> = {};
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
      dataset[camel] = v;
    }
  }
  const children: FakeElement[] = [];
  const el: FakeElement = {
    id: attrs.id ?? '',
    tagName: tagName.toUpperCase(),
    hidden: 'hidden' in attrs,
    checked: 'checked' in attrs,
    value: attrs.value ?? '1',
    get valueAsNumber() {
      return Number(this.value);
    },
    set valueAsNumber(n: number) {
      this.value = String(n);
    },
    textContent: '',
    innerHTML: '',
    ariaLabel: '',
    ariaExpanded: attrs['aria-expanded'] ?? 'false',
    ariaSelected: 'false',
    role: attrs.role ?? '',
    dataset,
    style: {},
    classList: {
      add: (...names) => names.forEach((n) => classes.add(n)),
      remove: (...names) => names.forEach((n) => classes.delete(n)),
      toggle: (name, force) => {
        const on = force ?? !classes.has(name);
        if (on) classes.add(name);
        else classes.delete(name);
      },
      contains: (name) => classes.has(name),
    },
    addEventListener: (type, fn) => {
      const list = listeners.get(type) ?? [];
      list.push(fn);
      listeners.set(type, list);
    },
    dispatch: (type, event = {}) => {
      for (const fn of listeners.get(type) ?? []) fn({ preventDefault: () => {}, target: el, ...event });
    },
    click: () => el.dispatch('click'),
    focus: () => {},
    setAttribute: (k, v) => {
      if (k === 'id') el.id = v;
    },
    removeAttribute: () => {},
    append: (...nodes) => {
      for (const n of nodes) if (n && typeof n === 'object') children.push(n);
    },
    replaceChildren: (...nodes) => {
      children.length = 0;
      for (const n of nodes) if (n && typeof n === 'object') children.push(n);
    },
    querySelector: (sel) => el.querySelectorAll(sel)[0] ?? null,
    querySelectorAll: (sel) => matchAll([el, ...children], sel),
    getBoundingClientRect: () => ({ top: 200, bottom: 248 }),
    scrollIntoView: () => {},
    requestPointerLock: async () => {},
    get childElementCount() {
      return children.length;
    },
    scrollHeight: 220,
  };
  if (withStubs && (tagName === 'div' || tagName === 'svg')) {
    // Sediakan anak generik untuk querySelector('i') atau querySelectorAll('path').
    children.push(
      makeElement('i', {}, false),
      makeElement('path', {}, false),
      makeElement('path', {}, false),
      makeElement('svg', {}, false),
      makeElement('b', {}, false),
      makeElement('small', {}, false),
    );
  }
  return el;
}

let allElements: FakeElement[] = [];

function matchOne(el: FakeElement, token: string): boolean {
  if (token.startsWith('#')) return el.id === token.slice(1);
  if (token.startsWith('.')) return el.classList.contains(token.slice(1));
  if (token === '[data-text]') return 'text' in el.dataset;
  if (token === '[data-label]') return 'label' in el.dataset;
  if (token === '[data-focus]') return 'focus' in el.dataset;
  if (token === 'section[data-for]') return el.tagName === 'SECTION' && 'for' in el.dataset;
  if (token === 'input:checked') return el.tagName === 'INPUT' && el.checked;
  return el.tagName === token.toUpperCase();
}

function matchAll(pool: FakeElement[], selector: string): FakeElement[] {
  const parts = selector.trim().split(/\s+/);
  if (parts.length === 2) {
    const parents = pool.filter((e) => matchOne(e, parts[0]));
    if (parents.length === 0) return [];
    // Untuk `#parent input`, ambil input dengan grup yang sesuai di index.html.
    const parentId = parts[0].startsWith('#') ? parts[0].slice(1) : '';
    return pool.filter((e) => matchOne(e, parts[1]) && (!parentId || (e.dataset.parentGroup ?? '') === parentId));
  }
  return pool.filter((e) => matchOne(e, parts[0]));
}

function installDomFromIndexHtml(): { body: FakeElement } {
  allElements = [];
  const body = makeElement('body', { 'data-screen': 'home' });
  allElements.push(body);

  let currentFieldset = '';
  const tagRegex = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g;
  for (const match of html.matchAll(tagRegex)) {
    const [, closing, rawTag, rawAttrs] = match;
    const tag = rawTag.toLowerCase();
    if (closing) {
      if (tag === 'fieldset') currentFieldset = '';
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const attr of rawAttrs.matchAll(/([a-zA-Z0-9-]+)(?:="([^"]*)")?/g)) {
      attrs[attr[1]] = attr[2] ?? '';
    }
    if (tag === 'fieldset' && attrs.id) currentFieldset = attrs.id;
    const el = makeElement(tag, attrs);
    if (currentFieldset && tag === 'input') el.dataset.parentGroup = currentFieldset;
    allElements.push(el);
  }

  const storage = new Map<string, string>();
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
    },
    window: {
      innerWidth: 1280,
      innerHeight: 720,
      devicePixelRatio: 1,
      addEventListener: () => {},
      removeEventListener: () => {},
      setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms),
      clearTimeout: (id: number) => clearTimeout(id),
      setInterval: (fn: () => void, ms?: number) => setInterval(fn, ms),
      clearInterval: (id: number) => clearInterval(id),
    },
    document: {
      body,
      documentElement: { lang: 'id' },
      hidden: false,
      pointerLockElement: null,
      exitPointerLock: () => {},
      addEventListener: () => {},
      createElement: (t: string) => makeElement(t),
      createElementNS: (_ns: string, t: string) => makeElement(t),
      getElementById: (id: string) => allElements.find((e) => e.id === id) ?? null,
      querySelector: (sel: string) => matchAll(allElements, sel)[0] ?? null,
      querySelectorAll: (sel: string) => matchAll(allElements, sel),
    },
  });
  return { body };
}

describe('inisialisasi menu utama dan tombol-tombol (src/main.ts)', () => {
  it('memuat tanpa error dan merespons klik tombol Kendaraan, Setting, Mode, Waktu, serta Play', async () => {
    const { body } = installDomFromIndexHtml();
    await import('../src/main');

    expect(body.dataset.screen).toBe('home');

    // Klik tombol Kendaraan -> berpindah ke layar garage, lalu Kembali -> home.
    document.getElementById('open-garage')!.click();
    expect(body.dataset.screen).toBe('garage');
    document.getElementById('garage-back')!.click();
    expect(body.dataset.screen).toBe('home');

    // Klik tombol Setting -> berpindah ke layar settings, lalu Kembali -> home.
    document.getElementById('open-settings')!.click();
    expect(body.dataset.screen).toBe('settings');
    document.getElementById('settings-back')!.click();
    expect(body.dataset.screen).toBe('home');

    // Ganti mode ke Kejuaraan dan Waktu ke Malam.
    const cupRadio = allElements.find((e) => e.tagName === 'INPUT' && e.value === 'cup')!;
    cupRadio.checked = true;
    cupRadio.dispatch('change');
    expect(document.getElementById('map-info')!.textContent).toContain('6');

    const nightRadio = allElements.find((e) => e.tagName === 'INPUT' && e.value === 'malam')!;
    nightRadio.checked = true;
    nightRadio.dispatch('change');
    expect(localStorage.getItem('gameku.time')).toBe('malam');

    // Klik tombol Play -> memulai permainan dan berpindah ke layar playing!
    document.getElementById('play')!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(body.dataset.screen).toBe('playing');
  });
});
