//
//  SoundSynth.ts
//
//  Chip-style sound effects, generated in code so the game ships no audio files.
//  Square waves and noise, like a 4-voice NES sound chip. Ported from
//  android/.../sound/SoundSynth.kt (itself from the first half of
//  skate/UI/Sounds.swift). Plain TypeScript, so the tests can check it.
//

import { SeededGenerator } from '../rules/SeededGenerator';
import { idiv, toInt } from '../rules/SwiftMath';

export class Sound {
  /** The board popping off the ground. */
  static readonly Pop = new Sound('Pop', 0);
  /** A flip or grab: a quick swish. */
  static readonly Trick = new Sound('Trick', 1);
  /** Wheels back down. */
  static readonly Land = new Sound('Land', 2);
  /** A perfect landing: a bright two-note blip. */
  static readonly Perfect = new Sound('Perfect', 3);
  /** Metal under the board. Loops for as long as the grind lasts. */
  static readonly Grind = new Sound('Grind', 4);
  /** Switching lanes. */
  static readonly Lane = new Sound('Lane', 5);
  /** A tumble. */
  static readonly Bail = new Sound('Bail', 6);
  /** Crossing the finish line. */
  static readonly Finish = new Sound('Finish', 7);
  /** Picking up one of the city's letters. */
  static readonly Letter = new Sound('Letter', 8);
  /** Wheels on pavement, with a clack over the cracks. Loops while rolling. */
  static readonly Roll = new Sound('Roll', 9);
  /** Concrete and wood under the trucks: ledges, benches, curbs. Loops. */
  static readonly Scrape = new Sound('Scrape', 10);
  /** A boardslide: the deck scraping across. Loops. */
  static readonly Slide = new Sound('Slide', 11);
  /** Locking onto a rail or ledge. */
  static readonly Lock = new Sound('Lock', 12);
  /** A kickflip or heelflip: a flick and the board whirring round. */
  static readonly Flip = new Sound('Flip', 13);
  /** A shove-it or 360 flip: a whoosh. */
  static readonly Spin = new Sound('Spin', 14);
  /** A grab. */
  static readonly Grab = new Sound('Grab', 15);
  /** Flying off the lip of a quarter pipe. */
  static readonly Launch = new Sound('Launch', 16);
  /** Getting all the way over something. */
  static readonly Clear = new Sound('Clear', 17);
  /** A combo counted into the score. */
  static readonly Bank = new Sound('Bank', 18);
  /** A named gap. */
  static readonly Gap = new Sound('Gap', 19);
  /** A goal done. */
  static readonly Goal = new Sound('Goal', 20);
  /** Dropping into a manhole. */
  static readonly Fall = new Sound('Fall', 21);
  /** A firework going off. */
  static readonly Burst = new Sound('Burst', 22);

  static readonly entries: readonly Sound[] = [
    Sound.Pop, Sound.Trick, Sound.Land, Sound.Perfect, Sound.Grind, Sound.Lane, Sound.Bail, Sound.Finish,
    Sound.Letter, Sound.Roll, Sound.Scrape, Sound.Slide, Sound.Lock, Sound.Flip, Sound.Spin, Sound.Grab,
    Sound.Launch, Sound.Clear, Sound.Bank, Sound.Gap, Sound.Goal, Sound.Fall, Sound.Burst,
  ];

  /** The sounds that loop for as long as something lasts. */
  static readonly loops: ReadonlySet<Sound> = new Set([Sound.Grind, Sound.Scrape, Sound.Slide, Sound.Roll]);

  private constructor(readonly name: string, readonly ordinal: number) {}
}

/** Kotlin's `DoubleArray + DoubleArray`: one after the other. */
function plus(a: Float64Array, b: Float64Array): Float64Array {
  const out = new Float64Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/** Builds each sound's samples, from -1 to 1. */
export const SoundSynth = {
  sampleRate: 22_050.0,

  /** A square wave that glides from one pitch to another and fades out. */
  square(from: number, to: number, seconds: number, level: number, duty = 0.5): Float64Array {
    const count = toInt(seconds * SoundSynth.sampleRate);
    let phase = 0.0;
    const out = new Float64Array(count);
    for (let index = 0; index < count; index++) {
      const progress = index / Math.max(count, 1);
      phase += (from + (to - from) * progress) / SoundSynth.sampleRate;
      const wave = phase % 1 < duty ? 1.0 : -1.0;
      out[index] = wave * level * (1 - progress);
    }
    return out;
  },

  /** A triangle wave, the NES's bass voice. */
  triangle(frequency: number, seconds: number, level: number): Float64Array {
    const count = toInt(seconds * SoundSynth.sampleRate);
    const out = new Float64Array(count);
    for (let index = 0; index < count; index++) {
      const t = index / SoundSynth.sampleRate;
      const phase = (t * frequency) % 1;
      const wave = phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase;
      out[index] = wave * level * (1 - index / Math.max(count, 1));
    }
    return out;
  },

  /** Noise, held for `hold` samples at a time: long holds sound low and crunchy. */
  noise(seconds: number, hold: number, level: number, decay: number, seed: number): Float64Array {
    const generator = new SeededGenerator(seed);
    const count = toInt(seconds * SoundSynth.sampleRate);
    let value = 0.0;
    const out = new Float64Array(count);
    for (let index = 0; index < count; index++) {
      if (index % Math.max(1, hold) === 0) value = generator.bool() ? 1.0 : -1.0;
      const t = index / SoundSynth.sampleRate;
      out[index] = value * level * Math.exp(-t / decay);
    }
    return out;
  },

  mix(a: Float64Array, b: Float64Array): Float64Array {
    const out = new Float64Array(Math.max(a.length, b.length));
    for (let index = 0; index < out.length; index++) {
      out[index] = (index < a.length ? a[index] : 0.0) + (index < b.length ? b[index] : 0.0);
    }
    return out;
  },

  silence(seconds: number): Float64Array {
    return new Float64Array(toInt(seconds * SoundSynth.sampleRate));
  },

  notes(frequencies: readonly number[], seconds: number, level: number, duty: number): Float64Array {
    return frequencies.map((it) => SoundSynth.square(it, it, seconds, level, duty)).reduce(plus);
  },

  samples(sound: Sound): Float64Array {
    const { square, triangle, noise, mix, silence, notes, sampleRate } = SoundSynth;
    switch (sound) {
      case Sound.Pop:
        return mix(square(220.0, 660.0, 0.07, 0.25, 0.25), noise(0.05, 2, 0.25, 0.012, 1));
      case Sound.Trick:
        return noise(0.12, 1, 0.18, 0.05, 2);
      case Sound.Land:
        return mix(noise(0.08, 6, 0.4, 0.02, 3), triangle(110.0, 0.08, 0.4));
      case Sound.Perfect:
        return mix(
          SoundSynth.samples(Sound.Land),
          plus(square(1320.0, 1320.0, 0.06, 0.16, 0.25), square(1760.0, 1760.0, 0.1, 0.16, 0.25)),
        );
      case Sound.Grind: {
        // Exactly one loop's worth: a gritty hum with a little wobble.
        const count = toInt(0.4 * sampleRate);
        const generator = new SeededGenerator(4);
        let value = 0.0;
        const out = new Float64Array(count);
        for (let index = 0; index < count; index++) {
          if (index % 3 === 0) value = generator.double(-1.0, 1.0);
          const hum = ((index * 180) / sampleRate) % 1 < 0.5 ? 1.0 : -1.0;
          out[index] = value * 0.12 + hum * 0.05;
        }
        return out;
      }
      case Sound.Lane:
        return square(880.0, 990.0, 0.03, 0.12, 0.125);
      case Sound.Bail:
        return mix(noise(0.35, 12, 0.45, 0.12, 5), square(300.0, 60.0, 0.3, 0.2));
      case Sound.Letter:
        return notes([988.0, 1319.0, 1976.0], 0.05, 0.16, 0.25);
      case Sound.Finish:
        return plus(notes([523.0, 659.0, 784.0, 1047.0], 0.1, 0.18, 0.25), square(1047.0, 1047.0, 0.3, 0.18, 0.5));
      case Sound.Roll: {
        // Half a second: a low rumble, and two clacks over the sidewalk joints.
        const count = toInt(0.5 * sampleRate);
        const generator = new SeededGenerator(10);
        let value = 0.0;
        const out = new Float64Array(count);
        for (let index = 0; index < count; index++) {
          if (index % 14 === 0) value = generator.double(-1.0, 1.0);
          out[index] = value * 0.09;
        }
        const clack = mix(noise(0.03, 2, 0.2, 0.008, 11), triangle(95.0, 0.03, 0.2));
        for (const start of [0, idiv(count, 2)]) {
          for (let offset = 0; offset < clack.length; offset++) {
            if (start + offset < count) out[start + offset] += clack[offset];
          }
        }
        return out;
      }
      case Sound.Scrape: {
        const count = toInt(0.4 * sampleRate);
        const generator = new SeededGenerator(12);
        let value = 0.0;
        const out = new Float64Array(count);
        for (let index = 0; index < count; index++) {
          if (index % 2 === 0) value = generator.double(-1.0, 1.0);
          // A gritty rasp that wobbles as the trucks chatter (whole cycles, so it loops cleanly).
          const wobble = 0.7 + 0.3 * Math.sin(((2 * Math.PI * 15 * index) / count) * 0.4);
          out[index] = value * 0.15 * wobble;
        }
        return out;
      }
      case Sound.Slide: {
        const count = toInt(0.4 * sampleRate);
        const generator = new SeededGenerator(13);
        let value = 0.0;
        const out = new Float64Array(count);
        for (let index = 0; index < count; index++) {
          if (index % 4 === 0) value = generator.double(-1.0, 1.0);
          const buzz = ((index * 95) / sampleRate) % 1 < 0.25 ? 1.0 : -1.0;
          const wobble = 0.75 + 0.25 * Math.sin(((2 * Math.PI * 10 * index) / count) * 0.4);
          out[index] = (value * 0.13 + buzz * 0.04) * wobble;
        }
        return out;
      }
      case Sound.Lock:
        return mix(
          mix(square(1180.0, 1180.0, 0.09, 0.12, 0.25), square(1770.0, 1770.0, 0.07, 0.08, 0.5)),
          noise(0.04, 2, 0.2, 0.01, 14),
        );
      case Sound.Flip: {
        // A flick, then the board whirring: a rising tone that flutters.
        const whir = square(500.0, 1400.0, 0.12, 0.11, 0.125);
        for (let index = 0; index < whir.length; index++) whir[index] *= idiv(index, 220) % 2 === 0 ? 1.0 : 0.35;
        return mix(whir, noise(0.05, 1, 0.16, 0.015, 15));
      }
      case Sound.Spin: {
        // A whoosh that swells and fades.
        const count = toInt(0.2 * sampleRate);
        const generator = new SeededGenerator(16);
        let value = 0.0;
        const out = new Float64Array(count);
        for (let index = 0; index < count; index++) {
          if (index % 2 === 0) value = generator.double(-1.0, 1.0);
          const progress = index / count;
          out[index] = value * 0.18 * Math.sin(Math.PI * progress);
        }
        return out;
      }
      case Sound.Grab:
        return mix(noise(0.08, 3, 0.16, 0.03, 17), square(320.0, 260.0, 0.05, 0.08, 0.25));
      case Sound.Launch:
        return mix(square(180.0, 900.0, 0.22, 0.18, 0.25), noise(0.15, 2, 0.15, 0.05, 18));
      case Sound.Clear:
        return plus(square(880.0, 880.0, 0.04, 0.13, 0.25), square(1175.0, 1175.0, 0.06, 0.13, 0.25));
      case Sound.Bank:
        return plus(square(1319.0, 1319.0, 0.05, 0.14, 0.5), square(1976.0, 1976.0, 0.16, 0.14, 0.5));
      case Sound.Gap:
        return plus(notes([659.0, 784.0, 988.0, 1319.0], 0.05, 0.15, 0.25), square(1568.0, 1568.0, 0.16, 0.15, 0.25));
      case Sound.Goal: {
        const fanfare = plus(notes([784.0, 988.0, 1175.0], 0.08, 0.15, 0.5), square(1568.0, 1568.0, 0.28, 0.15, 0.5));
        return mix(fanfare, plus(silence(0.24), triangle(196.0, 0.28, 0.3)));
      }
      case Sound.Fall: {
        const whistle = square(1200.0, 150.0, 0.45, 0.16, 0.5);
        const thud = mix(triangle(60.0, 0.15, 0.45), noise(0.12, 8, 0.3, 0.04, 19));
        return plus(whistle, thud);
      }
      case Sound.Burst:
        return mix(noise(0.45, 2, 0.22, 0.12, 20), noise(0.06, 6, 0.3, 0.02, 21));
    }
    throw new Error(`unknown sound ${sound.name}`);
  },
};
