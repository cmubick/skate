//
//  art.test.ts
//
//  The drawing tests from android/app/src/test/.../AppTests.kt (CharacterArtTests
//  and FoodCartTests), themselves from skateTests/skateTests.swift.
//

import { describe, expect, it } from 'vitest';
import { CharacterArt } from '../src/art/CharacterArt';
import { PeopleArt } from '../src/art/PeopleArt';
import { SignFont, ThemeArt } from '../src/art/ThemeArt';
import { ColorChoice, Outfit, SkaterKind } from '../src/rules/Characters';

describe('CharacterArtTests', () => {
  it('artIsRectangular', () => {
    for (const template of [...CharacterArt.allTemplates, ...PeopleArt.allTemplates]) {
      expect(new Set(template.map((row) => row.length))).toEqual(new Set([18]));
    }
    for (const kind of SkaterKind.entries) {
      for (const hat of [ColorChoice.Yellow, null]) {
        const poses = CharacterArt.poses(new Outfit(kind, undefined, undefined, hat));
        for (const sprite of [poses.roll, poses.crouch, poses.air, poses.grab, poses.bail]) {
          expect(sprite.width).toBe(18);
        }
      }
    }
    const board = CharacterArt.board(Outfit.standard);
    for (const sprite of [board.side, board.wheelsUp, board.underside, board.grip]) {
      expect(sprite.rows.every((row) => row.length === 20)).toBe(true);
    }
  });
});

describe('FoodCartTests', () => {
  it('everyFoodCartSignFitsAndHasItsLetters', () => {
    for (const sign of ThemeArt.foodCartSigns) {
      expect(SignFont.width(sign), sign).toBeLessThanOrEqual(24);
      expect([...sign].every((c) => SignFont.allGlyphs.get(c) !== undefined), sign).toBe(true);
    }
  });
});
