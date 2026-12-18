//
//  Progress.ts
//
//  What's saved between visits: the skater's outfit, the city letters found,
//  the best score and the goals done at each spot. Ported from
//  android/rules/.../Progress.kt (itself from skate/Rules/Progress.swift).
//
//  The keys are the same as on iOS and Android ("outfit", "letters.<city>",
//  "bestScore.<spot>", "goals.<spot>"). Don't rename them. In the browser,
//  `LocalStorageStore` puts "skate." in front of each (see below).
//

import { ColorChoice, Outfit, SkaterKind } from './Characters';
import { City } from './Cities';
import { GoalTracker, type Goal } from './Goals';
import type { Level } from './Level';

/**
 * Where saved values live. The game passes a `LocalStorageStore` (the counterpart
 * of iOS's UserDefaults and Android's SharedPreferences); the tests pass a `MemoryStore`.
 */
export interface KeyValueStore {
  getString(key: string): string | undefined;
  putString(key: string, value: string): void;
  getInt(key: string): number;
  putInt(key: string, value: number): void;
  getBoolean(key: string): boolean;
  putBoolean(key: string, value: boolean): void;
}

/** A store kept in memory only. Used by the tests. */
export class MemoryStore implements KeyValueStore {
  private readonly values = new Map<string, unknown>();
  getString(key: string): string | undefined {
    const value = this.values.get(key);
    return typeof value === 'string' ? value : undefined;
  }
  putString(key: string, value: string): void { this.values.set(key, value); }
  getInt(key: string): number {
    const value = this.values.get(key);
    return typeof value === 'number' ? value : 0;
  }
  putInt(key: string, value: number): void { this.values.set(key, value); }
  getBoolean(key: string): boolean {
    const value = this.values.get(key);
    return typeof value === 'boolean' ? value : false;
  }
  putBoolean(key: string, value: boolean): void { this.values.set(key, value); }
}

/**
 * The browser's `localStorage`, for the game. Every key gets `prefix` ("skate." by
 * default) in front, so the save can't collide with anything else served from the
 * same origin (other games on the same GitHub Pages host, say): the outfit is saved
 * as "skate.outfit", Portland's letters as "skate.letters.portland".
 *
 * localStorage only holds strings, so numbers and booleans are written as text
 * ("500", "true"). If storage isn't available (some private-browsing modes throw),
 * reads give the defaults and writes are dropped, so the game still plays.
 */
export class LocalStorageStore implements KeyValueStore {
  constructor(
    private readonly storage: Storage | undefined = LocalStorageStore.defaultStorage(),
    readonly prefix = 'skate.',
  ) {}

  private static defaultStorage(): Storage | undefined {
    try {
      return globalThis.localStorage ?? undefined;
    } catch {
      return undefined;
    }
  }

  private read(key: string): string | undefined {
    try {
      return this.storage?.getItem(this.prefix + key) ?? undefined;
    } catch {
      return undefined;
    }
  }

  private write(key: string, value: string): void {
    try {
      this.storage?.setItem(this.prefix + key, value);
    } catch {
      // Full, or not allowed: nothing to be done, and not worth stopping the game for.
    }
  }

  getString(key: string): string | undefined { return this.read(key); }
  putString(key: string, value: string): void { this.write(key, value); }
  getInt(key: string): number {
    const text = this.read(key);
    if (text === undefined || !/^[+-]?\d+$/.test(text.trim())) return 0;
    return Number.parseInt(text, 10);
  }
  putInt(key: string, value: number): void { this.write(key, String(Math.trunc(value))); }
  getBoolean(key: string): boolean { return this.read(key) === 'true'; }
  putBoolean(key: string, value: boolean): void { this.write(key, value ? 'true' : 'false'); }
}

export class Progress {
  constructor(private readonly store: KeyValueStore) {}

  get outfit(): Outfit {
    const text = this.store.getString('outfit');
    return (text !== undefined ? Progress.decodeOutfit(text) : undefined) ?? Outfit.standard;
  }
  set outfit(value: Outfit) {
    this.store.putString('outfit', Progress.encodeOutfit(value));
  }

  /** Which of a city's letters have been found, by their place in the city's name. */
  letters(city: City): Set<number> {
    const found = new Set<number>();
    for (const item of this.readList(`letters.${city.id}`)) {
      // Kotlin's `toIntOrNull`: skip anything that isn't a whole number.
      if (/^[+-]?\d+$/.test(item)) found.add(Number.parseInt(item, 10));
    }
    return found;
  }

  /** Saves a letter. Returns true if it's new. */
  collect(letter: number, city: City): boolean {
    const found = this.letters(city);
    if (found.has(letter)) return false;
    found.add(letter);
    this.writeList(`letters.${city.id}`, [...found].sort((a, b) => a - b).map((it) => String(it)));
    return true;
  }

  /** True once every letter of the city's name has been found. */
  isComplete(city: City): boolean {
    return city.letters.length > 0 && this.letters(city).size >= city.letters.length;
  }

  /** Spelling PORTLAND wins the PDX carpet board. */
  get hasPDXBoard(): boolean { return this.isComplete(City.portland); }

  /** The goals done at a spot, by id. */
  goalsDone(level: Level): Set<string> { return new Set(this.readList(`goals.${level.id}`)); }

  /** Saves a goal as done. Returns true if it's new. */
  complete(goal: Goal, level: Level): boolean {
    const done = this.goalsDone(level);
    if (done.has(goal.id)) return false;
    done.add(goal.id);
    this.writeList(`goals.${level.id}`, [...done].sort());
    return true;
  }

  /** Marks done any letters goal whose letters were all found, even across different
   *  runs. Saves from before that counted made you find them all in one run. */
  completeEarnedLetterGoals(city: City): void {
    const found = this.letters(city);
    for (const level of city.levels) {
      if (!GoalTracker.allLettersFound(level, found)) continue;
      for (const goal of level.goals) if (goal.kind.kind === 'letters') this.complete(goal, level);
    }
  }

  /** True once every goal at every spot in the city is done. */
  allGoalsDone(city: City): boolean {
    return city.levels.every((level) => level.goals.every((it) => this.goalsDone(level).has(it.id))) &&
      city.levels.some((it) => it.goals.length > 0);
  }

  bestScore(level: Level): number { return this.store.getInt(`bestScore.${level.id}`); }

  /** Saves the score if it's a new best. Returns true if it was. */
  record(score: number, level: Level): boolean {
    if (score <= this.bestScore(level)) return false;
    this.store.putInt(`bestScore.${level.id}`, score);
    return true;
  }

  // Lists are kept as one string, the items joined by commas (iOS keeps an array).
  private readList(key: string): string[] {
    return this.store.getString(key)?.split(',').filter((it) => it.length > 0) ?? [];
  }

  private writeList(key: string, items: readonly string[]): void {
    this.store.putString(key, items.join(','));
  }

  /** Writes an outfit as JSON, every field written (so a saved yellow hat isn't mistaken
   *  for no hat), in the same shape as iOS and Android:
   *  {"kind":"terry","shirt":"black","pants":"khaki","hat":"yellow","board":"brown"}. */
  static encodeOutfit(outfit: Outfit): string {
    return JSON.stringify({
      kind: outfit.kind.serial,
      shirt: outfit.shirt.serial,
      pants: outfit.pants.serial,
      hat: outfit.hat === null ? null : outfit.hat.serial,
      board: outfit.board.serial,
    });
  }

  /** Reads an outfit saved as JSON: {"kind":"sam","shirt":"red","pants":"khaki","board":"brown"}.
   *  As on iOS, a saved outfit without a hat has no hat. Unknown keys are ignored;
   *  anything else wrong gives undefined. */
  static decodeOutfit(text: string): Outfit | undefined {
    let saved: unknown;
    try {
      saved = JSON.parse(text);
    } catch {
      return undefined;
    }
    if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return undefined;
    const fields = saved as Record<string, unknown>;
    const kind = SkaterKind.fromSerial(fields.kind);
    const shirt = ColorChoice.fromSerial(fields.shirt);
    const pants = ColorChoice.fromSerial(fields.pants);
    const board = ColorChoice.fromSerial(fields.board);
    if (kind === undefined || shirt === undefined || pants === undefined || board === undefined) return undefined;
    let hat: ColorChoice | null = null;
    if (fields.hat !== undefined && fields.hat !== null) {
      const found = ColorChoice.fromSerial(fields.hat);
      if (found === undefined) return undefined;
      hat = found;
    }
    return new Outfit(kind, shirt, pants, hat, board);
  }
}
