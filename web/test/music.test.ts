//
//  music.test.ts
//
//  The songs are written right, every spot has its own, and notes have the right
//  pitch. Ported from the MusicTests class of android/app/src/test/.../AppTests.kt.
//

import { describe, expect, test } from 'vitest';
import { City } from '../src/rules/Cities';
import { Level } from '../src/rules/Level';
import { Chiptune } from '../src/sound/Chiptune';
import { Music } from '../src/sound/Music';
import { Songs } from '../src/sound/Songs';

describe('MusicTests', () => {
  test('everySongIsWrittenRight', () => {
    for (const song of Songs.all) {
      expect(Chiptune.problems(song), Chiptune.problems(song).toString()).toEqual([]);
      expect(song.sections.length >= 2, `${song.name} needs an intro and a loop`).toBe(true);
    }
  });

  test('everyPortlandSpotHasItsOwnSong', () => {
    const songs = City.portland.levels
      .map((it) => Music.song(it)?.name)
      .filter((it): it is string => it !== undefined);
    expect(songs.length).toBe(City.portland.levels.length);
    expect(new Set(songs).size).toBe(songs.length);
    expect(Music.song(Level.tutorial)).toBeDefined();
  });

  test('notesHaveTheRightPitch', () => {
    expect(Math.abs(Chiptune.frequency('A4')! - 440) < 0.01).toBe(true);
    expect(Math.abs(Chiptune.frequency('C#5')! - 554.37) < 0.01).toBe(true);
    expect(Chiptune.frequency('H2')).toBeUndefined();
  });
});
