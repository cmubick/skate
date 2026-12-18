//
//  Sounds.ts
//
//  Plays the sound effects. Muting is remembered between visits (saved as
//  "soundMuted", as on iOS and Android). Ported from android/.../sound/Sounds.kt
//  (itself from the second half of skate/UI/Sounds.swift).
//
//  Every sound is a buffer in memory played through the mixer: six voices take
//  turns with the one-off sounds, and each looping sound has a voice of its own.
//
//  Nothing plays until the game has called `unlockAudio()` (re-exported here)
//  from a key or pointer event: see Mixer.ts.
//

import type { KeyValueStore } from '../rules/Progress';
import { isAudioRunning, Mixer } from './Mixer';
import { Sound, SoundSynth } from './SoundSynth';

export { unlockAudio } from './Mixer';
export { Sound } from './SoundSynth';

const mutedKey = 'soundMuted';

/** Voices for one-off sounds, so a few can overlap. */
const voiceCount = 6;

let store: KeyValueStore | undefined;
let mixer: Mixer | undefined;
let buffers = new Map<Sound, Float32Array>();
let nextVoice = 0;
let muted = false;
const loopVoices: ReadonlyMap<Sound, number> = new Map(
  [...Sound.loops].sort((a, b) => a.ordinal - b.ordinal).map((sound, index) => [sound, voiceCount + index]),
);

export const Sounds = {
  /** Called once at launch, with where settings are saved. */
  setUp(where: KeyValueStore): void {
    store = where;
    Sounds.isMuted = where.getBoolean(mutedKey);
  },

  get isMuted(): boolean {
    return muted;
  },

  set isMuted(value: boolean) {
    muted = value;
    store?.putBoolean(mutedKey, value);
    if (value) Sounds.stopAllLoops();
  },

  /** Makes every sound, so the first one plays without a hitch. Done on the first
   *  sound anyway; spots call it as they start. */
  prepare(): void {
    if (mixer) return;
    buffers = new Map(
      Sound.entries.map((sound) => {
        const samples = SoundSynth.samples(sound);
        const out = new Float32Array(samples.length);
        for (let i = 0; i < samples.length; i++) out[i] = Math.min(1, Math.max(-1, samples[i]));
        return [sound, out];
      }),
    );
    mixer = new Mixer(SoundSynth.sampleRate, voiceCount + Sound.loops.size, 'Skate sounds');
  },

  play(sound: Sound): void {
    if (muted) return;
    // Before the player's first key or tap the browser won't play anything, and a
    // pile of effects going off at once when it does would be wrong: skip them.
    if (!isAudioRunning()) return;
    Sounds.prepare();
    const buffer = buffers.get(sound);
    if (!buffer) return;
    mixer?.play(nextVoice, buffer, 0.7);
    nextVoice = (nextVoice + 1) % voiceCount;
  },

  startLoop(sound: Sound): void {
    if (muted) return;
    Sounds.prepare();
    const buffer = buffers.get(sound);
    const voice = loopVoices.get(sound);
    if (!buffer || voice === undefined) return;
    // Rolling is there all the time, so it sits well back.
    mixer?.play(voice, buffer, sound === Sound.Roll ? 0.3 : 0.7, { loopFirst: true });
  },

  stopLoop(sound: Sound): void {
    const voice = loopVoices.get(sound);
    if (voice === undefined) return;
    mixer?.stop(voice);
  },

  stopAllLoops(): void {
    for (const sound of Sound.loops) Sounds.stopLoop(sound);
  },

  /** The page was hidden (see `document.visibilitychange`). */
  pause(): void {
    mixer?.pause();
  },

  resume(): void {
    mixer?.resume();
  },
};
