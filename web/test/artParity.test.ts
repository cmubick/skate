//
//  artParity.test.ts
//
//  Checks the port's art against the iOS game: every picture must come out pixel
//  for pixel the same. The iOS fingerprints are in
//  ../android/app/src/test/resources/parity/art.txt, written by
//  android/tools/parity/make_fixtures.sh from the Swift code itself; this reads
//  them in place. The list follows android's ParityTests.kt (and tools/parity/main.swift).
//

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CharacterArt } from '../src/art/CharacterArt';
import { FeatureArt, LetterArt } from '../src/art/ObstacleArt';
import { Palette, PixelCanvas, PixelColor, PixelSprite, PixelText } from '../src/art/PixelArt';
import { StreetArt, ThemeArt } from '../src/art/ThemeArt';
import { UIArt } from '../src/art/UIArt';
import { City } from '../src/rules/Cities';
import { ColorChoice, Outfit, SkaterKind } from '../src/rules/Characters';
import { Level, Theme } from '../src/rules/Level';

const here = dirname(fileURLToPath(import.meta.url));

/** The canvas's pixels as iOS keeps them: RGBA bytes, premultiplied, top row first. */
function fingerprint(canvas: PixelCanvas): string {
  const bytes = new Uint8Array(canvas.pixels.length * 4);
  canvas.pixels.forEach((argb, index) => {
    const a = argb >>> 24;
    // Int arithmetic in the Kotlin: the division truncates.
    bytes[index * 4] = Math.trunc((((argb >> 16) & 0xff) * a) / 255);
    bytes[index * 4 + 1] = Math.trunc((((argb >> 8) & 0xff) * a) / 255);
    bytes[index * 4 + 2] = Math.trunc(((argb & 0xff) * a) / 255);
    bytes[index * 4 + 3] = a;
  });
  const digest = createHash('sha256').update(bytes).digest('hex');
  return `${canvas.width}\t${canvas.height}\t${digest}`;
}

function lines(file: string): Map<string, string> {
  const text = readFileSync(resolve(here, '../../android/app/src/test/resources/parity', file), 'utf8');
  const map = new Map<string, string>();
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const tab = line.indexOf('\t');
    map.set(line.slice(0, tab), line.slice(tab + 1));
  }
  return map;
}

const sprite = (s: PixelSprite) => s.canvas();

/** Every picture, named as in main.swift. */
function pictures(): [string, string][] {
  const out: [string, string][] = [];
  const record = (name: string, canvas: PixelCanvas) => {
    out.push([name, fingerprint(canvas)]);
  };
  const records = (name: string, canvases: readonly PixelCanvas[]) => canvases.forEach((c, i) => record(`${name}.${i}`, c));

  const outfits = [
    Outfit.standard,
    new Outfit(SkaterKind.Sammy, ColorChoice.White, ColorChoice.Navy, null, ColorChoice.Pink),
    Outfit.standard.switchingSkater(SkaterKind.Angie),
    new Outfit(SkaterKind.Pat, ColorChoice.Yellow, ColorChoice.Black, ColorChoice.Red, ColorChoice.Pdx),
    new Outfit(SkaterKind.Angie, ColorChoice.Teal, ColorChoice.Khaki, ColorChoice.Green, ColorChoice.Pdx),
  ];
  outfits.forEach((outfit, o) => {
    const poses = CharacterArt.poses(outfit);
    for (const [name, s] of [
      ['roll', poses.roll], ['crouch', poses.crouch], ['air', poses.air], ['grab', poses.grab],
      ['bail', poses.bail], ['slide0', poses.slide[0]!], ['slide1', poses.slide[1]!],
    ] as const) record(`outfit${o}.${name}`, sprite(s));
    const board = CharacterArt.board(outfit);
    for (const [name, s] of [
      ['side', board.side], ['wheelsUp', board.wheelsUp], ['underside', board.underside],
      ['grip', board.grip], ['endOn', board.endOn],
    ] as const) record(`outfit${o}.board.${name}`, sprite(s));
    for (let step = 0; step < CharacterArt.spinSteps; step++) {
      record(`outfit${o}.spin${step}`, CharacterArt.spin(outfit, step, false));
      record(`outfit${o}.spinUp${step}`, CharacterArt.spin(outfit, step, true));
    }
    record(`outfit${o}.standing`, CharacterArt.standing(outfit));
  });

  Theme.entries.forEach((theme, index) => {
    const look = ThemeArt.look(theme);
    records(`theme${index}`, [...look.layers.map((it) => it.canvas), look.ground]);
    out.push([`theme${index}.sky`, `${look.sky.r}\t${look.sky.g}\t${look.sky.b}`]);
  });

  for (const level of [...City.portland.levels, Level.tutorial]) {
    level.features.forEach((feature, index) => {
      const look = FeatureArt.look(feature, index);
      records(`feature.${level.id}.${index}`, look.frames);
      out.push([`feature.${level.id}.${index}.offset`, `${Math.trunc(look.offsetX)}\t${Math.trunc(look.offsetY)}`]);
    });
  }

  [...'PORTLAND'].forEach((letter, index) => {
    records(`token${index}`, [LetterArt.token(letter, false), LetterArt.token(letter, true)]);
  });

  records('text', [
    PixelText.canvas('SCORE 1234', Palette.white),
    PixelText.canvas('New best!', Palette.yellow),
    PixelText.canvas([
      ['P', Palette.yellow],
      ['ORTLAND', new PixelColor(0xa8a8a8)],
    ]),
  ]);
  records('ui', [
    UIArt.tipJar(), UIArt.musicIcon(true), UIArt.musicIcon(false), UIArt.soundIcon(true), UIArt.soundIcon(false),
    UIArt.padlock(), UIArt.box(46, 13, new PixelColor(0x00a844)), UIArt.panel(100, 50),
    StreetArt.shadow(), StreetArt.shadow(20), FeatureArt.finishLine(46),
  ]);
  record('menu.fountain', FeatureArt.fountain(64));
  record('menu.tracks', FeatureArt.tracks(60));
  return out;
}

describe('ParityTests', () => {
  it('everyPictureMatchesIOSPixelForPixel', () => {
    const expected = lines('art.txt');
    const ours = pictures();
    expect(ours.map((it) => it[0]), 'the same pictures, in the same order').toEqual([...expected.keys()]);
    const wrong = ours.filter(([name, value]) => expected.get(name) !== value).map((it) => it[0]);
    expect(wrong, `${wrong.length} pictures differ from iOS: ${wrong.slice(0, 40).join(', ')}`).toEqual([]);
  });
});
