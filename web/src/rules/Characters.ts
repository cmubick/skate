//
//  Characters.ts
//
//  Who skates and what they wear. The skater builder edits an `Outfit`; the
//  art in CharacterArt.ts draws it. Ported from android/rules/.../Characters.kt
//  (itself from skate/Rules/Characters.swift).
//

import { idiv } from './SwiftMath';

export class SkaterKind {
  // The saved names (`serial`) are the skaters' old names, so outfits saved before the rename still load.
  static readonly Pat = new SkaterKind('Pat', 0, 'terry');
  static readonly Sammy = new SkaterKind('Sammy', 1, 'sam');
  static readonly Angie = new SkaterKind('Angie', 2, 'angie');
  static readonly entries: readonly SkaterKind[] = [SkaterKind.Pat, SkaterKind.Sammy, SkaterKind.Angie];
  /** `serial` is the name saved in JSON (Kotlin's `@SerialName`). */
  private constructor(readonly name: string, readonly ordinal: number, readonly serial: string) {}
  toString(): string { return this.name; }

  /** The kind saved under this name, if there is one. */
  static fromSerial(serial: unknown): SkaterKind | undefined {
    return SkaterKind.entries.find((it) => it.serial === serial);
  }

  /** Swift: `name`. */
  get displayName(): string {
    switch (this) {
      case SkaterKind.Pat: return 'PAT';
      case SkaterKind.Sammy: return 'SAMMY';
      default: return 'ANGIE';
    }
  }

  /** Angie is a dog: she wears a bandana instead of a shirt, and no pants. */
  get isDog(): boolean { return this === SkaterKind.Angie; }
  get wearsPants(): boolean { return !this.isDog; }
}

/** The colors you can pick for clothes, hats and boards. */
export class ColorChoice {
  static readonly Black = new ColorChoice('Black', 0, 0x1c1c1c, 'black');
  static readonly White = new ColorChoice('White', 1, 0xf0f0f0, 'white');
  static readonly Grey = new ColorChoice('Grey', 2, 0x8c8c8c, 'grey');
  static readonly Red = new ColorChoice('Red', 3, 0xd82800, 'red');
  static readonly Orange = new ColorChoice('Orange', 4, 0xf87800, 'orange');
  static readonly Yellow = new ColorChoice('Yellow', 5, 0xf8b800, 'yellow');
  static readonly Green = new ColorChoice('Green', 6, 0x00a844, 'green');
  static readonly Teal = new ColorChoice('Teal', 7, 0x00a8a8, 'teal');
  static readonly Blue = new ColorChoice('Blue', 8, 0x0058f8, 'blue');
  static readonly Navy = new ColorChoice('Navy', 9, 0x24308c, 'navy');
  static readonly Purple = new ColorChoice('Purple', 10, 0x8c38c8, 'purple');
  static readonly Pink = new ColorChoice('Pink', 11, 0xf878b8, 'pink');
  static readonly Khaki = new ColorChoice('Khaki', 12, 0xc8a870, 'khaki');
  static readonly Brown = new ColorChoice('Brown', 13, 0x7c3c00, 'brown');

  /** The PDX airport carpet: teal with little bits of color. Boards only, and only once
   *  you've spelled PORTLAND. */
  static readonly Pdx = new ColorChoice('Pdx', 14, 0x1c7470, 'pdx');

  static readonly entries: readonly ColorChoice[] = [
    ColorChoice.Black, ColorChoice.White, ColorChoice.Grey, ColorChoice.Red, ColorChoice.Orange,
    ColorChoice.Yellow, ColorChoice.Green, ColorChoice.Teal, ColorChoice.Blue, ColorChoice.Navy,
    ColorChoice.Purple, ColorChoice.Pink, ColorChoice.Khaki, ColorChoice.Brown, ColorChoice.Pdx,
  ];

  /** `serial` is the name saved in JSON (Kotlin's `@SerialName`). */
  private constructor(readonly name: string, readonly ordinal: number, readonly hex: number, readonly serial: string) {}
  toString(): string { return this.name; }

  /** The color saved under this name, if there is one. */
  static fromSerial(serial: unknown): ColorChoice | undefined {
    return ColorChoice.entries.find((it) => it.serial === serial);
  }

  /** Swift: `name`. */
  get displayName(): string { return this === ColorChoice.Pdx ? 'PDX CARPET' : this.name.toUpperCase(); }

  /** Light colors get dark trim and prints, dark ones light. */
  get isLight(): boolean {
    const r = (this.hex >> 16) & 0xff;
    const g = (this.hex >> 8) & 0xff;
    const b = this.hex & 0xff;
    return idiv(r * 30 + g * 59 + b * 11, 100) > 140;
  }

  /** The colors for shirts, pants and hats. */
  static get clothes(): readonly ColorChoice[] { return ColorChoice.entries.filter((it) => it !== ColorChoice.Pdx); }

  /** The boards you can pick: the reward board joins the list once it's won. */
  static boards(pdxUnlocked: boolean): readonly ColorChoice[] {
    return pdxUnlocked ? [...ColorChoice.clothes, ColorChoice.Pdx] : ColorChoice.clothes;
  }
}

/**
 * Swift's Outfit is a struct; this is an immutable class, so `copy()` makes the changed one.
 * Saved as JSON in the same shape as on iOS (see Progress.ts).
 *
 * `hat` is `null` (not `undefined`) for no hat, as in the saved JSON. Pass `null`, never
 * `undefined`, to the constructor for no hat: `undefined` means "the default", a yellow hat.
 */
export class Outfit {
  constructor(
    readonly kind: SkaterKind = SkaterKind.Pat,
    readonly shirt: ColorChoice = ColorChoice.Black,
    readonly pants: ColorChoice = ColorChoice.Khaki,
    /** Null for no hat. */
    readonly hat: ColorChoice | null = ColorChoice.Yellow,
    readonly board: ColorChoice = ColorChoice.Brown,
  ) {}

  copy(changes: Partial<Pick<Outfit, 'kind' | 'shirt' | 'pants' | 'hat' | 'board'>>): Outfit {
    const has = (key: keyof typeof changes) => Object.prototype.hasOwnProperty.call(changes, key);
    return new Outfit(
      changes.kind ?? this.kind,
      changes.shirt ?? this.shirt,
      changes.pants ?? this.pants,
      has('hat') ? (changes.hat ?? null) : this.hat,
      changes.board ?? this.board,
    );
  }

  /** Kotlin's data-class `==`. */
  equals(other: Outfit | null | undefined): boolean {
    return other != null && this.kind === other.kind && this.shirt === other.shirt &&
      this.pants === other.pants && this.hat === other.hat && this.board === other.board;
  }

  /** Changes skater. Angie starts out in her own look: a red bandana, no hat, a white board. */
  switchingSkater(kind: SkaterKind): Outfit {
    return kind === SkaterKind.Angie
      ? this.copy({ kind, shirt: ColorChoice.Red, hat: null, board: ColorChoice.White })
      : this.copy({ kind });
  }

  static readonly standard = new Outfit();

  /** The next choice in a list, wrapping around. `step` is +1 or -1. */
  static cycle<T>(value: T, all: readonly T[], step: number): T {
    const index = all.indexOf(value);
    if (index < 0) return all.length > 0 ? all[0] : value;
    return all[(index + step + all.length) % all.length];
  }

  /** Hats include "no hat" (null) at the end of the list. */
  static get hatChoices(): readonly (ColorChoice | null)[] { return [...ColorChoice.clothes, null]; }
}
