//
//  Goals.ts
//
//  Each spot has a handful of goals. They're listed before a run, announced the
//  moment you get one, and crossed off at the end. Once done they stay done.
//  Ported from android/rules/.../Goals.kt (itself from skate/Rules/Goals.swift).
//

import type { FeatureStyle, Level } from './Level';
import type { Run, RunEvent } from './Run';
import type { Trick } from './Tricks';

/** What a goal asks for (Kotlin: `Goal.Kind`, also reachable as `Goal.Kind`). */
export type GoalKind =
  /** Reach this score in one run. */
  | { readonly kind: 'score'; readonly target: number }
  /** Bank a single combo worth this much. */
  | { readonly kind: 'combo'; readonly target: number }
  /** Find every letter hidden at this spot. Letters found on earlier runs count:
   *  you never have to find one again. */
  | { readonly kind: 'letters' }
  /** Get all the way over one of these, doing at least this hard a trick
   *  (see `Trick.clearStyle`: 1 is any jump, 2 a flip, 3 a 360 flip). */
  | { readonly kind: 'clear'; readonly style: FeatureStyle; readonly trickStyle: number }
  /** Get over this many of these in one run. */
  | { readonly kind: 'clears'; readonly style: FeatureStyle; readonly count: number }
  /** Keep one grind on one of these going this long. */
  | { readonly kind: 'grind'; readonly style: FeatureStyle; readonly seconds: number }
  /** Pull off the gap with this name (Swift: `.gap`). */
  | { readonly kind: 'gapNamed'; readonly name: string }
  /** Land this trick clean. */
  | { readonly kind: 'land'; readonly trick: Trick }
  /** Get to the finish without bailing. */
  | { readonly kind: 'noBails' };

export const GoalKind = {
  Score: (target: number): GoalKind => ({ kind: 'score', target }),
  Combo: (target: number): GoalKind => ({ kind: 'combo', target }),
  Letters: { kind: 'letters' } as GoalKind,
  Clear: (style: FeatureStyle, trickStyle = 1.0): GoalKind => ({ kind: 'clear', style, trickStyle }),
  Clears: (style: FeatureStyle, count: number): GoalKind => ({ kind: 'clears', style, count }),
  Grind: (style: FeatureStyle, seconds: number): GoalKind => ({ kind: 'grind', style, seconds }),
  GapNamed: (name: string): GoalKind => ({ kind: 'gapNamed', name }),
  Land: (trick: Trick): GoalKind => ({ kind: 'land', trick }),
  NoBails: { kind: 'noBails' } as GoalKind,
};

export class Goal {
  static readonly Kind = GoalKind;

  constructor(
    /** Saved once done, so it must stay the same. */
    readonly id: string,
    /** Short enough to fit half the screen (checked in the tests). */
    readonly text: string,
    readonly kind: GoalKind,
  ) {}
}

export declare namespace Goal {
  type Kind = GoalKind;
}

/**
 * Watches a run and says when each of the spot's goals is met.
 *
 * `alreadyMet`: goals done on earlier runs, which don't need announcing again.
 * `lettersFoundBefore`: the city's letters found on earlier runs, by their place in its name.
 */
export class GoalTracker {
  private readonly _met: Set<string>;
  get met(): ReadonlySet<string> { return this._met; }
  private readonly clearCounts = new Map<FeatureStyle, number>();
  private grinding: [number, number] | undefined = undefined;
  private bailed = false;

  constructor(
    readonly goals: readonly Goal[],
    alreadyMet: ReadonlySet<string> = new Set(),
    /** The city's letters found on earlier runs, by their place in its name. */
    private readonly lettersFoundBefore: ReadonlySet<number> = new Set(),
  ) {
    this._met = new Set(alreadyMet);
  }

  /** Call after every step of the run, with what happened in it. Returns goals just met. */
  update(run: Run, events: readonly RunEvent[], dt: number): Goal[] {
    let bankedCombo = 0;
    const landed = new Set<string>();
    const gaps = new Set<string>();
    const clears: [FeatureStyle, number][] = [];
    let finished = false;
    for (const event of events) {
      switch (event.kind) {
        case 'banked': bankedCombo = Math.max(bankedCombo, event.points); break;
        case 'landedTrick': landed.add(event.trick.displayName); break;
        case 'gapDone': gaps.add(event.name); break;
        case 'cleared':
          clears.push([event.style, event.trickStyle]);
          this.clearCounts.set(event.style, (this.clearCounts.get(event.style) ?? 0) + 1);
          break;
        case 'bail': this.bailed = true; break;
        case 'finished': finished = true; break;
        default: break;
      }
    }
    const state = run.state;
    if (state.kind === 'grinding') {
      const seconds = (this.grinding?.[0] === state.feature ? (this.grinding?.[1] ?? 0.0) : 0.0) + dt;
      this.grinding = [state.feature, seconds];
    } else {
      this.grinding = undefined;
    }

    const newlyMet: Goal[] = [];
    for (const goal of this.goals) {
      if (this._met.has(goal.id)) continue;
      const kind = goal.kind;
      let done: boolean;
      switch (kind.kind) {
        case 'score': done = run.score >= kind.target; break;
        case 'combo': done = bankedCombo >= kind.target; break;
        case 'letters':
          done = GoalTracker.allLettersFound(run.level, new Set([...this.lettersFoundBefore, ...run.lettersFound]));
          break;
        case 'clear': done = clears.some((it) => it[0] === kind.style && it[1] >= kind.trickStyle); break;
        case 'clears': done = (this.clearCounts.get(kind.style) ?? 0) >= kind.count; break;
        case 'grind': {
          const grinding = this.grinding;
          if (grinding !== undefined && run.level.features[grinding[0]].style === kind.style) {
            done = grinding[1] >= kind.seconds;
          } else {
            done = false;
          }
          break;
        }
        case 'gapNamed': done = gaps.has(kind.name); break;
        case 'land': done = landed.has(kind.trick.displayName); break;
        case 'noBails': done = finished && !this.bailed; break;
      }
      if (done) {
        this._met.add(goal.id);
        newlyMet.push(goal);
      }
    }
    return newlyMet;
  }

  /** True if every letter at this spot has been found, on this run or any before. */
  static allLettersFound(level: Level, found: ReadonlySet<number>): boolean {
    const here = new Set(level.letters.map((it) => it.index));
    return here.size > 0 && [...here].every((it) => found.has(it));
  }
}
