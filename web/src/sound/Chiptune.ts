//
//  Chiptune.ts
//
//  The music: a little NES-style sound chip and a sequencer, so every song is
//  written as text in code and rendered when it's needed. No audio files.
//  Ported from android/.../sound/Chiptune.kt (itself from skate/UI/Chiptune.swift).
//
//  Four voices, like the NES:
//  - lead: a narrow pulse wave, with vibrato on long notes
//  - rhythm: power chords on pulse waves, clipped hard for a punk crunch,
//    palm-muted (short) or left ringing
//  - bass: the stepped NES triangle
//  - drums: noise and a falling triangle for the kick
//
//  Songs are written a bar at a time. Pitched parts use one token per eighth note
//  (`E4`, `C#5`; a `*` makes it a power chord: root, fifth and octave), `-` holds
//  the note before, `.` is silence. Drum parts use one token per sixteenth:
//  `k` kick, `s` snare, `h` hi-hat, `o` open hat, `c` crash (with a kick), `.` rest.
//  No browser in here, so it renders the same anywhere (and in a worker).
//
//  The Kotlin mixes into Float (32-bit) arrays: so does this, with Float32Array
//  and `Math.fround` where the Kotlin does Float arithmetic.
//

import { rounded, toInt } from '../rules/SwiftMath';

const sampleRate = 32_000.0;

const f = Math.fround;
const F0_9 = f(0.9);
const F0_16 = f(0.16);
const F1_1 = f(1.1);
const F0_92 = f(0.92);

/** Kotlin's `tanh(Float)`: worked out in Double, handed back as a Float. */
function tanhF(x: number): number {
  return f(Math.tanh(x));
}

export class Section {
  readonly lead: readonly string[];
  readonly rhythm: readonly string[];
  readonly bass: readonly string[];
  readonly drums: readonly string[];
  /** Short, choked power chords (verses) instead of ringing ones (choruses). */
  readonly palmMuted: boolean;
  /** How many times the section plays in a row. */
  readonly repeats: number;

  constructor(
    parts: {
      lead?: readonly string[];
      rhythm?: readonly string[];
      bass?: readonly string[];
      drums?: readonly string[];
      palmMuted?: boolean;
      repeats?: number;
    } = {},
  ) {
    this.lead = parts.lead ?? [];
    this.rhythm = parts.rhythm ?? [];
    this.bass = parts.bass ?? [];
    this.drums = parts.drums ?? [];
    this.palmMuted = parts.palmMuted ?? false;
    this.repeats = parts.repeats ?? 1;
  }
}

export class Song {
  constructor(
    readonly name: string,
    readonly bpm: number,
    readonly sections: readonly Section[],
  ) {}

  copy(changes: { name?: string; bpm?: number; sections?: readonly Section[] }): Song {
    return new Song(changes.name ?? this.name, changes.bpm ?? this.bpm, changes.sections ?? this.sections);
  }
}

// Reading the notes

class Note {
  constructor(
    readonly step: number,
    public length: number,
    readonly frequencies: readonly number[],
  ) {}
}

const names: ReadonlyMap<string, number> = new Map([
  ['C', 0], ['D', 2], ['E', 4], ['F', 5], ['G', 7], ['A', 9], ['B', 11],
]);

function frequency(name: string): number | undefined {
  let text = name;
  const base = text.length > 0 ? names.get(text[0]) : undefined;
  if (base === undefined) return undefined;
  text = text.slice(1);
  let semitone = base;
  if (text[0] === '#') {
    semitone += 1;
    text = text.slice(1);
  }
  if (text[0] === 'b') {
    semitone -= 1;
    text = text.slice(1);
  }
  // Swift's Int("") is nil, and so is Int("+4").
  if (text.length === 0 || !/^[0-9-]+$/.test(text)) return undefined;
  // Kotlin's toIntOrNull: an optional minus, then digits.
  if (!/^-?[0-9]+$/.test(text)) return undefined;
  const octave = Number.parseInt(text, 10);
  if (octave > 2147483647 || octave < -2147483648) return undefined;
  const midi = 12 * (octave + 1) + semitone;
  return 440 * Math.pow(2.0, (midi - 69) / 12);
}

function tokens(bars: readonly string[]): string[] {
  return bars.join(' ').split(' ').filter((it) => it.length > 0);
}

/** Pitched tokens (one per eighth note) into notes, in sixteenths. */
function notes(bars: readonly string[], start: number): Note[] {
  const notes: Note[] = [];
  let step = start;
  for (const token of tokens(bars)) {
    switch (token) {
      case '-':
        if (notes.length > 0) notes[notes.length - 1].length += 2;
        break;
      case '.':
        break;
      default: {
        const chord = token.endsWith('*');
        const root = frequency(chord ? token.slice(0, -1) : token);
        if (root !== undefined) {
          notes.push(new Note(step, 2, chord ? [root, root * 1.4983, root * 2] : [root]));
        }
      }
    }
    step += 2;
  }
  return notes;
}

// Rendering

/** The whole song once through, as samples from -1 to 1. */
function render(song: Song): Float32Array {
  const stepSeconds = 60 / song.bpm / 4;
  const stepSamples = stepSeconds * sampleRate;
  const lead: Note[] = [];
  const bass: Note[] = [];
  const rhythm: [Note, boolean][] = [];
  const drums: [number, string][] = [];
  let step = 0;
  for (const section of song.sections) {
    for (let repeat = 0; repeat < section.repeats; repeat++) {
      const bars = Math.max(section.lead.length, section.rhythm.length, section.bass.length, section.drums.length);
      lead.push(...notes(section.lead, step));
      bass.push(...notes(section.bass, step));
      for (const note of notes(section.rhythm, step)) rhythm.push([note, section.palmMuted]);
      let drumStep = step;
      for (const token of tokens(section.drums)) {
        for (const hit of token) if (hit !== '.') drums.push([drumStep, hit]);
        drumStep += 1;
      }
      step += bars * 16;
    }
  }
  const total = toInt(step * stepSamples);
  const mix = new Float32Array(total);
  const crunch = new Float32Array(total);

  /** The samples a note covers: [first, upper). */
  function samples(note: Note): [number, number] {
    const start = toInt(note.step * stepSamples);
    const end = Math.min(total, toInt((note.step + note.length) * stepSamples));
    return [start, Math.max(start, end)];
  }

  // Lead: 25% pulse, a little punch at the start, vibrato once a note is held.
  for (const note of lead) {
    const [first, upper] = samples(note);
    let phase = 0.0;
    for (let index = first; index < upper; index++) {
      const t = (index - first) / sampleRate;
      const left = (upper - index) / sampleRate;
      const vibrato = t > 0.16 ? 1 + 0.006 * Math.sin(2 * Math.PI * 6 * t) : 1.0;
      phase += (note.frequencies[0] * vibrato) / sampleRate;
      const wave = phase % 1 < 0.25 ? 1.0 : -1.0;
      const level = (t < 0.03 ? 1.0 : 0.75 + 0.25 * Math.exp(-(t - 0.03) / 0.1)) * Math.min(1.0, left / 0.01);
      mix[index] += f(wave * level * 0.15);
    }
  }

  // Rhythm: power chords on 50% pulses, summed then clipped for the crunch.
  for (const [note, muted] of rhythm) {
    const [first, upper] = samples(note);
    const phases = new Float64Array(note.frequencies.length);
    for (let index = first; index < upper; index++) {
      const t = (index - first) / sampleRate;
      const left = (upper - index) / sampleRate;
      let sum = 0.0;
      for (let voice = 0; voice < note.frequencies.length; voice++) {
        // A hair out of tune with each other, like two guitars.
        phases[voice] += (note.frequencies[voice] * (1 + voice * 0.0015)) / sampleRate;
        sum += phases[voice] % 1 < 0.5 ? 1.0 : -1.0;
      }
      const level = (muted ? Math.exp(-t / 0.07) : 0.55 + 0.45 * Math.exp(-t / 0.25)) * Math.min(1.0, left / 0.008);
      crunch[index] += f(sum * level);
    }
  }
  for (let index = 0; index < total; index++) mix[index] += f(tanhF(f(crunch[index] * F0_9)) * F0_16);

  // Bass: the NES triangle, 16 steps a cycle.
  for (const note of bass) {
    const [first, upper] = samples(note);
    let phase = 0.0;
    for (let index = first; index < upper; index++) {
      const left = (upper - index) / sampleRate;
      phase += note.frequencies[0] / sampleRate;
      const p = phase % 1;
      const smooth = p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
      const stepped = rounded(smooth * 7.5) / 7.5;
      mix[index] += f(stepped * 0.3 * Math.min(1.0, left / 0.006));
    }
  }

  // Drums: a 15-bit noise register like the NES's, and a falling triangle kick.
  let lfsr = 1;
  function noise(short: boolean): number {
    const tap = short ? 6 : 1;
    const bit = (lfsr ^ (lfsr >> tap)) & 1;
    lfsr = ((lfsr >> 1) | (bit << 14)) & 0xffff;
    return (lfsr & 1) === 0 ? 1.0 : -1.0;
  }
  function kick(start: number): void {
    let phase = 0.0;
    const end = Math.min(total, start + toInt(0.16 * sampleRate));
    for (let index = start; index < end; index++) {
      const t = (index - start) / sampleRate;
      phase += (45 + 110 * Math.exp(-t / 0.025)) / sampleRate;
      const p = phase % 1;
      mix[index] += f((p < 0.5 ? 4 * p - 1 : 3 - 4 * p) * 0.5 * Math.exp(-t / 0.07));
    }
  }
  function crash(start: number): void {
    let held = 0.0;
    const end = Math.min(total, start + toInt(0.9 * sampleRate));
    for (let index = start; index < end; index++) {
      const t = (index - start) / sampleRate;
      if (index % 2 === 0) held = noise(false);
      mix[index] += f(held * 0.13 * Math.exp(-t / 0.3));
    }
  }
  function snare(start: number): void {
    let held = 0.0;
    let phase = 0.0;
    const end = Math.min(total, start + toInt(0.2 * sampleRate));
    for (let index = start; index < end; index++) {
      const t = (index - start) / sampleRate;
      if (index % 3 === 0) held = noise(false);
      phase += 185 / sampleRate;
      const p = phase % 1;
      const body = (p < 0.5 ? 4 * p - 1 : 3 - 4 * p) * Math.exp(-t / 0.03);
      mix[index] += f(held * 0.3 * Math.exp(-t / 0.07) + body * 0.15);
    }
  }
  function hat(start: number, open: boolean): void {
    const length = open ? 0.14 : 0.035;
    const end = Math.min(total, start + toInt(length * sampleRate));
    for (let index = start; index < end; index++) {
      const t = (index - start) / sampleRate;
      mix[index] += f(noise(true) * 0.07 * Math.exp(-t / (length / 3)));
    }
  }
  for (const [hitStep, hit] of drums) {
    const start = toInt(hitStep * stepSamples);
    switch (hit) {
      case 'k':
        kick(start);
        break;
      case 'c':
        kick(start);
        crash(start);
        break;
      case 's':
        snare(start);
        break;
      case 'h':
        hat(start, false);
        break;
      case 'o':
        hat(start, true);
        break;
    }
  }

  // Keep it under full scale without squashing it.
  const out = new Float32Array(total);
  for (let index = 0; index < total; index++) out[index] = f(tanhF(f(mix[index] * F1_1)) * F0_92);
  return out;
}

export const Chiptune = {
  sampleRate,

  frequency,

  /** The song's intro (its first section), played once. */
  renderIntro(song: Song): Float32Array {
    return render(song.copy({ sections: song.sections.slice(0, 1) }));
  },

  /** The rest of the song, which loops. */
  renderLoop(song: Song): Float32Array {
    return render(song.copy({ sections: song.sections.slice(1) }));
  },

  /** Anything wrong with how a song is written: a bar with the wrong number of
   *  tokens, a note that doesn't read, or parts of different lengths. */
  problems(song: Song): string[] {
    const problems: string[] = [];
    song.sections.forEach((section, number) => {
      const parts: [string, readonly string[], number][] = [
        ['lead', section.lead, 8], ['rhythm', section.rhythm, 8],
        ['bass', section.bass, 8], ['drums', section.drums, 16],
      ];
      const lengths = [...new Set(parts.map((it) => it[1].length).filter((it) => it > 0))];
      if (lengths.length > 1) {
        problems.push(`${song.name} section ${number}: parts have [${lengths.sort((a, b) => a - b).join(', ')}] bars`);
      }
      for (const [part, bars, perBar] of parts) {
        bars.forEach((text, bar) => {
          const tokens = text.split(' ').filter((it) => it.length > 0);
          if (tokens.length !== perBar) {
            problems.push(`${song.name} section ${number} ${part} bar ${bar + 1}: ${tokens.length} tokens, not ${perBar}`);
          }
          for (const token of tokens) {
            if (token === '-' || token === '.') continue;
            if (part === 'drums') {
              if (![...token].every((it) => 'kshoc'.includes(it))) problems.push(`${song.name}: unknown drum ${token}`);
            } else if (frequency(token.endsWith('*') ? token.slice(0, -1) : token) === undefined) {
              problems.push(`${song.name}: unknown note ${token}`);
            }
          }
        });
      }
    });
    return problems;
  },

  render,
};
