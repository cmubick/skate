//
//  soundParity.test.ts
//
//  Checks the port's sound against the iOS game: every sound and song sample for
//  sample (to within rounding). The iOS fingerprints are in
//  android/app/src/test/resources/parity/sounds.txt, written by
//  android/tools/parity/make_fixtures.sh from the Swift code itself. Ported from
//  the sound half of android/app/src/test/.../ParityTests.kt.
//

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { Chiptune } from '../src/sound/Chiptune';
import { Songs } from '../src/sound/Songs';
import { Sound, SoundSynth } from '../src/sound/SoundSynth';

function lines(file: string): Map<string, string> {
  const path = fileURLToPath(new URL(`../../android/app/src/test/resources/parity/${file}`, import.meta.url));
  const map = new Map<string, string>();
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (line.trim() === '') continue;
    const tab = line.indexOf('\t');
    map.set(tab < 0 ? line : line.slice(0, tab), tab < 0 ? line : line.slice(tab + 1));
  }
  return map;
}

/** Kotlin's `"%.9f".format(x)`. `toFixed` already keeps the minus on tiny negatives
 *  (-1e-12 is "-0.000000000", as in the fixture); only a true negative zero loses it. */
function format9(value: number): string {
  return Object.is(value, -0) ? `-${value.toFixed(9)}` : value.toFixed(9);
}

function summary(samples: ArrayLike<number>, probes: number): string {
  let sum = 0.0;
  let squares = 0.0;
  for (let i = 0; i < samples.length; i++) {
    const sample = samples[i];
    sum += sample;
    squares += sample * sample;
  }
  const stride = Math.max(1, Math.trunc(samples.length / probes));
  const picked: string[] = [];
  for (let i = 0; i < samples.length; i += stride) picked.push(format9(samples[i]));
  return `${samples.length}\t${format9(sum)}\t${format9(squares)}\t` + picked.join(' ');
}

/** Same length and fingerprints, with numbers allowed to differ in the last few places. */
function assertClose(name: string, expected: string, actual: string, tolerance: number): void {
  const e = expected.split(/[\t ]/);
  const a = actual.split(/[\t ]/);
  expect(a.length, `${name}: number of fingerprints`).toBe(e.length);
  expect(a[0], `${name}: number of samples`).toBe(e[0]);
  for (let i = 1; i < e.length; i++) {
    const x = Number(e[i]);
    const y = Number(a[i]);
    // The sums are over many samples, so allow for more drift there.
    const allowed = i <= 2 ? tolerance * Math.max(1.0, Math.abs(x)) * 10 : tolerance;
    expect(Math.abs(x - y) <= allowed, `${name}: fingerprint ${i} is ${y}, iOS has ${x}`).toBe(true);
  }
}

describe('ParityTests', () => {
  test('everySoundMatchesIOS', () => {
    const expected = lines('sounds.txt');
    for (const sound of Sound.entries) {
      const name = 'sound.' + sound.name[0].toLowerCase() + sound.name.slice(1);
      const line = expected.get(name);
      if (line === undefined) throw new Error(`no iOS fingerprint for ${name}`);
      assertClose(name, line, summary(SoundSynth.samples(sound), 16), 1e-9);
    }
  });

  test('everySongMatchesIOS', () => {
    const expected = lines('sounds.txt');
    for (const song of Songs.all) {
      const parts: [string, Float32Array][] = [
        ['intro', Chiptune.renderIntro(song)],
        ['loop', Chiptune.renderLoop(song)],
      ];
      for (const [part, samples] of parts) {
        const name = `song.${song.name}.${part}`;
        const line = expected.get(name);
        if (line === undefined) throw new Error(`no iOS fingerprint for ${name}`);
        assertClose(name, line, summary(samples, 32), 1e-4);
      }
    }
  }, 60_000);
});
