//
//  Music.ts
//
//  Plays each spot's song (see Songs.ts): the intro once, then the rest on a
//  loop. A song is rendered the first time it's needed, off the main thread (in
//  a Web Worker, MusicRenderer.ts), and kept for next time. The intro starts as
//  soon as it's rendered, while the rest is still being made. Quieter while a
//  menu is up. Silent when the player turns music off (remembered between visits
//  as "musicOff", as on iOS and Android). Ported from android/.../sound/Music.kt
//  (itself from skate/UI/Music.swift).
//
//  Unlike the phones, there's no "the player has their own music going" check: a
//  web page can't see what other apps or tabs are playing.
//
//  Like the sound effects, nothing is heard until the game calls `unlockAudio()`
//  from a key or pointer event (see Mixer.ts); a song asked for before then
//  starts from its intro as soon as audio is unlocked.
//

import type { KeyValueStore } from '../rules/Progress';
import type { Level } from '../rules/Level';
import { Chiptune, type Song } from './Chiptune';
import { Mixer } from './Mixer';
import type { RenderReply, RenderRequest } from './MusicRenderer';
import { Songs } from './Songs';

const offKey = 'musicOff';

let store: KeyValueStore | undefined;
let mixer: Mixer | undefined;
const rendered = new Map<string, [Float32Array, Float32Array]>();
/** Intros ready before the rest of their song. */
const intros = new Map<string, Float32Array>();
/** The song whose intro is playing without the rest, which follows when it's ready. */
let introOnly: string | undefined;
const rendering = new Set<string>();

/** The song that should be playing, if any. */
let wanted: Song | undefined;
let isDucked = false;
let on = true;

// Rendering, off the main thread where the browser allows

/** The songs the worker is making, so they can be made here instead if it fails. */
const inWorker = new Map<string, Song>();
let worker: Worker | undefined;
let workerFailed = false;

function renderer(): Worker | undefined {
  if (worker || workerFailed) return worker;
  if (typeof Worker === 'undefined') {
    workerFailed = true;
    return undefined;
  }
  try {
    worker = new Worker(new URL('./MusicRenderer.ts', import.meta.url), { type: 'module' });
  } catch {
    workerFailed = true;
    return undefined;
  }
  worker.addEventListener('message', (event: MessageEvent<RenderReply>) => {
    const reply = event.data;
    const song = inWorker.get(reply.name);
    if (!song) return;
    switch (reply.kind) {
      case 'intro':
        introReady(song, reply.samples);
        break;
      case 'loop':
        inWorker.delete(reply.name);
        loopReady(song, reply.samples);
        break;
      case 'unknown':
        // Not one of Songs.all: make it here.
        inWorker.delete(reply.name);
        renderHere(song);
        break;
    }
  });
  worker.addEventListener('error', () => {
    // No worker after all: make whatever it was making here.
    workerFailed = true;
    worker?.terminate();
    worker = undefined;
    const waiting = [...inWorker.values()];
    inWorker.clear();
    for (const song of waiting) {
      intros.delete(song.name);
      renderHere(song);
    }
  });
  return worker;
}

/** Without a worker: the intro, then the loop, each in its own task, so the page
 *  gets a moment in between. */
function renderHere(song: Song): void {
  setTimeout(() => {
    const intro = Chiptune.renderIntro(song);
    introReady(song, intro);
    setTimeout(() => loopReady(song, Chiptune.renderLoop(song)), 0);
  }, 0);
}

function render(song: Song): void {
  if (rendering.has(song.name)) return;
  rendering.add(song.name);
  const background = renderer();
  if (background) {
    inWorker.set(song.name, song);
    const request: RenderRequest = { name: song.name };
    background.postMessage(request);
  } else {
    renderHere(song);
  }
}

function introReady(song: Song, intro: Float32Array): void {
  intros.set(song.name, intro);
  if (wanted?.name === song.name && mixer?.isVoicePlaying(0) !== true && canPlay()) startIntro(song.name, intro);
}

function loopReady(song: Song, loop: Float32Array): void {
  const intro = intros.get(song.name);
  rendering.delete(song.name);
  intros.delete(song.name);
  if (!intro) return;
  rendered.set(song.name, [intro, loop]);
  if (wanted?.name !== song.name) return;
  if (introOnly === song.name) {
    introOnly = undefined;
    // Usually the intro is still going: the rest follows it.
    if (mixer?.setLoop(0, intro, loop) === true) return;
    // The intro already finished: go straight on to the rest.
    if (mixer?.isVoicePlaying(0) !== true && canPlay()) start(loop, loop);
  } else if (mixer?.isVoicePlaying(0) !== true && canPlay()) {
    start(intro, loop);
  }
}

// Playing

/** Music on. (The phones also check for the player's own music: see the top.) */
function canPlay(): boolean {
  return on;
}

/** Starts what's ready of the song: all of it, or the intro with the rest to follow. */
function startOrRender(song: Song): void {
  const whole = rendered.get(song.name);
  const intro = intros.get(song.name);
  if (whole) start(whole[0], whole[1]);
  else if (intro) startIntro(song.name, intro);
  else render(song);
}

function startIntro(name: string, intro: Float32Array): void {
  introOnly = name;
  theMixer().play(0, intro, currentVolume());
}

function start(first: Float32Array, loop: Float32Array): void {
  introOnly = undefined;
  theMixer().play(0, first, currentVolume(), { loop });
}

function theMixer(): Mixer {
  return (mixer ??= new Mixer(Chiptune.sampleRate, 1, 'Skate music'));
}

function currentVolume(): number {
  return isDucked ? Music.duckedVolume : Music.volume;
}

export const Music = {
  /** Under the sound effects, which play at 0.7. */
  volume: 0.45,
  duckedVolume: 0.18,

  /** Called once at launch, with where settings are saved. */
  setUp(where: KeyValueStore): void {
    store = where;
    Music.isOn = !where.getBoolean(offKey);
  },

  /** The player's music setting. Separate from the sound effects. */
  get isOn(): boolean {
    return on;
  },

  set isOn(value: boolean) {
    const changed = on !== value;
    on = value;
    store?.putBoolean(offKey, !value);
    if (!changed) return;
    if (!value) {
      mixer?.stop(0);
    } else if (wanted) {
      // Pick the song up again, at the volume it should be.
      startOrRender(wanted);
    }
  },

  /** Each spot's song. The tutorial street is Downtown's. */
  song(level: Level): Song | undefined {
    switch (level.id) {
      case 'downtown':
      case 'tutorial':
        return Songs.downtown;
      case 'skidmore':
        return Songs.skidmore;
      case 'burnside':
        return Songs.burnside;
      case 'northportland':
        return Songs.northPortland;
      case 'waterfront':
        return Songs.waterfront;
      case 'zoobomb':
        return Songs.zooBomb;
      default:
        return undefined;
    }
  },

  /** Starts a song from its intro. It begins as soon as it's rendered. */
  play(song: Song): void {
    wanted = song;
    isDucked = false;
    introOnly = undefined;
    mixer?.stop(0);
    if (!canPlay()) return;
    startOrRender(song);
  },

  stop(): void {
    wanted = undefined;
    introOnly = undefined;
    mixer?.stop(0);
  },

  /** Quieter under a menu; back up after. Picks the song up again if something stopped it. */
  setDucked(ducked: boolean): void {
    isDucked = ducked;
    mixer?.setVolume(0, ducked ? Music.duckedVolume : Music.volume);
    const song = wanted;
    if (!song) return;
    if (!ducked && mixer?.isVoicePlaying(0) !== true && canPlay()) startOrRender(song);
  },

  /** The page was hidden (see `document.visibilitychange`). */
  pause(): void {
    mixer?.pause();
  },

  resume(): void {
    mixer?.resume();
  },
};
