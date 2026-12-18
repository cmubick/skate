//
//  runsParity.test.ts
//
//  Checks the port's rules against the iOS game: the same scripted player on
//  every spot must see exactly the same things happen, step for step, as it
//  does on iOS. Ported from android/rules/src/test/.../ParityTests.kt. The iOS
//  numbers are in android/rules/src/test/resources/parity/runs.txt, written by
//  android/tools/parity/make_fixtures.sh from the Swift code itself; this reads
//  that file where it is, so iOS, Android and the web are checked against one fixture.
//

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { City } from '../src/rules/Cities';
import { GestureEvent, SwipeDirection } from '../src/rules/Gestures';
import { Level } from '../src/rules/Level';
import { Run, type RunEvent } from '../src/rules/Run';
import { idiv, toInt } from '../src/rules/SwiftMath';

const fixture = fileURLToPath(new URL('../../android/rules/src/test/resources/parity/runs.txt', import.meta.url));

function describeEvent(event: RunEvent): string {
  switch (event.kind) {
    case 'ollie': return `ollie ${event.charged}`;
    case 'popOff': return 'popOff';
    case 'launched': return 'launched';
    case 'trickStarted': return `trickStarted ${event.trick.displayName}`;
    case 'grindStarted': return `grindStarted ${event.trick.displayName}`;
    case 'grindSwitched': return `grindSwitched ${event.trick.displayName}`;
    case 'grindEnded': return 'grindEnded';
    case 'landed': return `landed ${event.perfect}`;
    case 'landedTrick': return `landedTrick ${event.trick.displayName}`;
    case 'banked': return `banked ${event.points}`;
    case 'bail': return `bail ${event.reason.name.charAt(0).toLowerCase()}${event.reason.name.slice(1)}`;
    case 'laneSwitch': return `lane ${event.lane.raw}`;
    case 'letter': return `letter ${event.index} ${event.letter}`;
    case 'cleared': return `cleared ${event.style.displayName} ${toInt(event.trickStyle * 10)} ${event.points}`;
    case 'gapDone': return `gap ${event.name} ${event.points}`;
    case 'finished': return `finished ${event.score}`;
  }
}

/** The same scripted player as tools/parity/main.swift. */
function scriptedRun(level: Level): string {
  const run = new Run(level);
  const directions = [SwipeDirection.Left, SwipeDirection.Right, SwipeDirection.Up, SwipeDirection.Down];
  const trace: string[] = [];
  let t = 0;
  let presses = 0;
  let pressedAt = -1;
  let holdFor = 0;
  let swipeAt = -1;
  let direction = SwipeDirection.Left;
  const note = (events: readonly RunEvent[]) => {
    for (const event of events) trace.push(`${t}:` + describeEvent(event));
  };
  while (!run.isFinished && t < 120 * 90) {
    if (t % 54 === 0) {
      note(run.handle(GestureEvent.Press));
      pressedAt = t;
      presses += 1;
      holdFor = presses % 3 === 0 ? 30 : 9;
      if (presses % 4 === 0) {
        swipeAt = t + 5;
        direction = directions[idiv(presses, 4) % 4];
      } else {
        swipeAt = -1;
      }
    }
    if (t === swipeAt) {
      note(run.handle(GestureEvent.Swipe(direction)));
      pressedAt = -1;
    }
    if (pressedAt >= 0 && holdFor > 15 && t === pressedAt + 15) note(run.handle(GestureEvent.Hold));
    if (pressedAt >= 0 && t === pressedAt + holdFor) {
      note(run.handle(GestureEvent.Release(holdFor / 120)));
      pressedAt = -1;
    }
    note(run.step(1.0 / 120));
    t += 1;
  }
  const x = run.x.toFixed(6);
  const hash = createHash('sha256').update(trace.join('\n'), 'utf8').digest('hex');
  return `${run.score}\t${run.bestCombo}\t${x}\t${trace.length}\t${hash}`;
}

describe('ParityTests', () => {
  test('everySpotPlaysOutExactlyAsOnIOS', () => {
    const expected = readFileSync(fixture, 'utf8').split('\n').filter((it) => it.trim().length > 0);
    const levels = [...City.portland.levels, Level.tutorial];
    expect(expected.length).toBe(levels.length);
    levels.forEach((level, index) => {
      expect(`run.${level.id}\t` + scriptedRun(level), level.name).toBe(expected[index]);
    });
  });
});
