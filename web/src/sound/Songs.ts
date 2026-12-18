//
//  Songs.ts
//
//  The soundtrack, one song per spot, written for `Chiptune`. Portland's songs
//  are 90s skate punk played on an NES: fast, palm-muted verses, big open
//  choruses, a snotty lead. All original. Ported from android/.../sound/Songs.kt
//  (itself from skate/UI/Songs.swift): keep the three the same.
//
//  Pitched parts: one token per eighth note, 8 a bar. Drums: one per sixteenth, 16 a bar.
//  The first section of each song is its intro, played once; the rest loops.
//

import { Section, Song } from './Chiptune';

/** Eight eighth notes of the same power chord. */
function chug(chord: string): string {
  return Array.from({ length: 8 }, () => chord).join(' ');
}

function repeated(text: string, count: number): string[] {
  return Array.from({ length: count }, () => text);
}

/** Kotlin's `by lazy`: made the first time it's asked for. */
function lazy<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}

// Downtown: bright, bouncy skate punk in E

const downtown = lazy(() => {
  const beat = 'k h s h k h s h k h s h k k s h';
  const fill = 'k h s h k h s h s s s s s s s s';
  const intro = new Section({
    rhythm: ['. . . . . . . .', 'E3* - - - - - - -'],
    bass: ['. . . . . . . .', 'E3 - - - - - - -'],
    drums: ['s . s . s . s . s s s s s s s s', 'c . . . . . . . s . s . s s s s'],
  });
  const verse = new Section({
    lead: [
      'B4 - G#4 - E4 - G#4 B4',
      'D#5 - C#5 B4 - - A4 B4',
      'C#5 - B4 - G#4 - E4 -',
      'F#4 - E4 - C#4 - . .',
      'B4 - G#4 - E4 - G#4 B4',
      'D#5 - E5 - F#5 - D#5 -',
      'E5 - D#5 - C#5 - B4 -',
      'C#5 - - - B4 - . .',
    ],
    rhythm: ['E3*', 'B2*', 'C#3*', 'A2*', 'E3*', 'B2*', 'C#3*', 'A2*'].map(chug),
    bass: [...['E3', 'B2', 'C#3', 'A2', 'E3', 'B2', 'C#3'].map(chug), 'A2 A2 A2 A2 B2 B2 B2 B2'],
    drums: [...repeated(beat, 7), fill],
    palmMuted: true,
  });
  const open = 'A2* - A2* - A2* A2* A2* -';
  const chorus = new Section({
    lead: [
      'E5 E5 - C#5 E5 - F#5 -',
      'F#5 F#5 - D#5 F#5 - G#5 -',
      'G#5 - F#5 - E5 - C#5 -',
      'D#5 - - - F#5 - - -',
      'E5 E5 - C#5 E5 - F#5 -',
      'F#5 F#5 - D#5 F#5 - B5 -',
      'G#5 - - - E5 - - -',
      '- - - - . . . .',
    ],
    rhythm: [
      open, open.replaceAll('A2', 'B2'), open.replaceAll('A2', 'C#3'),
      open.replaceAll('A2', 'B2'), open, open.replaceAll('A2', 'B2'),
      'E3* - E3* - E3* E3* E3* -', 'E3* - - - B2* - - -',
    ],
    bass: [...['A2', 'B2', 'C#3', 'B2', 'A2', 'B2', 'E3'].map(chug), 'E3 E3 E3 E3 B2 B2 B2 B2'],
    drums: [
      'c h s h k h s h k h s h k h s h',
      ...repeated('k h s h k h s h k k s h k h s o', 6),
      'k h s h k h s h s . s . s s s s',
    ],
  });
  return new Song('Downtown', 184.0, [intro, verse, chorus]);
});

// Burnside: faster, darker, under the bridge, in E minor

const burnside = lazy(() => {
  const stomp = 'k h h h s h h h k h k h s h h h';
  const polka = 'k h s h k h s h k h s h k h s h';
  const intro = new Section({
    rhythm: ['E3* E3* . E3* E3* . E3* E3*', 'E3* E3* . E3* G3* - A3* -'],
    bass: ['. . . . . . . .', 'E3 E3 . E3 G3 - A3 -'],
    drums: ['. . . . . . . . . . . . s s s s', 'c . . . k . . . k . k . s s s s'],
    palmMuted: true,
  });
  const riff1 = 'E3* E3* . E3* G3* - A3* -';
  const riff2 = 'E3* E3* . E3* A#3* - A3* -';
  const riff3 = 'C3* C3* . C3* C3* - D3* -';
  const riff4 = 'D3* D3* . D3* D3* . D3* D3*';
  const bassOf = (riff: string) => riff.replaceAll('*', '');
  const verse = new Section({
    lead: [
      '. . . . . . . .', '. . . . . . B4 -',
      '. . . . . . . .', 'D5 E5 F#5 G5 F#5 E5 D5 B4',
      '. . . . . . . .', '. . . . . . B4 -',
      '. . . . . . . .', 'G5 F#5 E5 D5 E5 - B4 -',
    ],
    rhythm: [riff1, riff2, riff3, riff4, riff1, riff2, riff3, riff4],
    bass: [riff1, riff2, riff3, riff4, riff1, riff2, riff3, riff4].map(bassOf),
    drums: [...repeated(stomp, 7), 'k h s h k h s h s s s s k . k .'],
    palmMuted: true,
  });
  const strum = (chord: string) => `${chord} - ${chord} - ${chord} - ${chord} -`;
  const chorus = new Section({
    lead: [
      'B4 - D5 - G5 - - -',
      'F#5 - E5 - D5 - A4 -',
      'B4 - E5 - G5 - E5 -',
      'G5 - - - E5 - - -',
      'B4 - D5 - G5 - - -',
      'A5 - G5 - F#5 - D5 -',
      'E5 - - - B4 - E5 -',
      'E5 - - - - - . .',
    ],
    rhythm: ['G3*', 'D3*', 'E3*', 'C3*', 'G3*', 'D3*', 'E3*', 'C3*'].map(strum),
    bass: ['G2', 'D3', 'E3', 'C3', 'G2', 'D3', 'E3', 'C3'].map(chug),
    drums: ['c h s h k h s h k h s h k h s h', ...repeated(polka, 6), 's s s s s s s s c . . . s s s s'],
  });
  return new Song('Burnside', 200.0, [intro, verse, chorus]);
});

// Skidmore Fountain: ska-punk, upstrokes in the verse, punk in the chorus

const skidmore = lazy(() => {
  const ska = 'k . h . s . h . k . h . s . h .';
  const skank = (chord: string) => `. ${chord} . ${chord} . ${chord} . ${chord}`;
  const walk = (a: string, b: string, c: string) => `${a} - ${b} - ${c} - ${b} -`;
  const intro = new Section({
    rhythm: [skank('A3*'), '. E4* . E4* . E4* E4* E4*'],
    bass: [walk('A2', 'C#3', 'E3'), 'E3 - E3 - B2 - B2 -'],
    drums: [ska, 'k . h . s . h . s s s s s . s .'],
    palmMuted: true,
  });
  const verse = new Section({
    lead: [
      'E5 - C#5 - E5 - F#5 E5',
      'D5 - - - F#5 - - -',
      'E5 - B4 - G#4 - B4 -',
      'A4 - - - . . . .',
      'E5 - C#5 - E5 - F#5 E5',
      'F#5 - A5 - F#5 - D5 -',
      'E5 - D5 - C#5 - B4 -',
      'A4 - - - - - . .',
    ],
    rhythm: ['A3*', 'D4*', 'E4*', 'D4*', 'A3*', 'D4*', 'E4*', 'E4*'].map(skank),
    bass: [
      walk('A2', 'C#3', 'E3'), walk('D3', 'F#3', 'A3'), walk('E3', 'G#3', 'B3'), walk('D3', 'F#3', 'A3'),
      walk('A2', 'C#3', 'E3'), walk('D3', 'F#3', 'A3'), walk('E3', 'G#3', 'B3'), 'E3 - E3 - E3 E3 E3 E3',
    ],
    drums: [...repeated(ska, 7), 'k . h . s . h . s s s s s s s s'],
    palmMuted: true,
  });
  const strum = (chord: string) => `${chord} - ${chord} ${chord} - ${chord} ${chord} -`;
  const chorus = new Section({
    lead: [
      'A5 - - - E5 - C#5 -',
      'B4 - C#5 - E5 - - -',
      'F#5 - E5 - C#5 - A4 -',
      'A4 - B4 - C#5 - D5 -',
      'A5 - - - E5 - C#5 -',
      'B4 - C#5 - E5 - G#5 -',
      'A5 - G#5 - F#5 - E5 -',
      'D5 - - - C#5 - - -',
    ],
    rhythm: ['A2*', 'E3*', 'F#3*', 'D3*', 'A2*', 'E3*', 'F#3*', 'D3*'].map(strum),
    bass: ['A2', 'E3', 'F#3', 'D3', 'A2', 'E3', 'F#3', 'D3'].map(chug),
    drums: [
      'c h s h k h s h k h s h k h s h',
      ...repeated('k h s h k h s h k h s h k h s h', 6),
      'k h s h k h s h s s s s s s s s',
    ],
  });
  return new Song('Skidmore', 152.0, [intro, verse, chorus]);
});

// North Portland: a pop-punk anthem in D

const northPortland = lazy(() => {
  const beat = 'k h s h k h s h k h s h k k s h';
  const intro = new Section({
    rhythm: ['D3* - - D3* - - D3* -', 'A2* - - A2* - - A2* A2*'],
    bass: ['D3 - - D3 - - D3 -', 'A2 - - A2 - - A2 A2'],
    drums: ['c . . . . . s . . . s . . . . .', 'k . . . . . s . . . s . s s s s'],
  });
  const verse = new Section({
    lead: [
      'F#4 - F#4 - A4 - F#4 -',
      'E4 - E4 - A4 - E4 -',
      'D4 - F#4 - B4 - A4 -',
      'G4 - - - . . . .',
      'F#4 - F#4 - A4 - F#4 -',
      'E4 - A4 - C#5 - A4 -',
      'B4 - A4 - F#4 - D4 -',
      'E4 - - - F#4 G4 A4 -',
    ],
    rhythm: ['D3*', 'A2*', 'B2*', 'G2*', 'D3*', 'A2*', 'B2*', 'G2*'].map(chug),
    bass: ['D3', 'A2', 'B2', 'G2', 'D3', 'A2', 'B2', 'G2'].map(chug),
    drums: [...repeated(beat, 7), 'k h s h k h s h s s s s s s s s'],
    palmMuted: true,
  });
  const anthem = (chord: string) => `${chord} - - ${chord} - - ${chord} -`;
  const chorus = new Section({
    lead: [
      'B4 - D5 - D5 - B4 -',
      'A4 - D5 - F#5 - - -',
      'E5 - - - C#5 - A4 -',
      'B4 - D5 - F#5 - E5 -',
      'D5 - B4 - D5 - G5 -',
      'F#5 - - - D5 - A4 -',
      'E5 - - - - - C#5 -',
      'D5 - - - - - . .',
    ],
    rhythm: ['G2*', 'D3*', 'A2*', 'B2*', 'G2*', 'D3*', 'A2*', 'A2*'].map(anthem),
    bass: ['G2', 'D3', 'A2', 'B2', 'G2', 'D3', 'A2', 'A2'].map(anthem),
    drums: [
      'c h s h k k s h k h s h k k s o',
      ...repeated('k h s h k k s h k h s h k k s o', 6),
      'k h s h k h s h s . s . s s s s',
    ],
  });
  return new Song('North Portland', 168.0, [intro, verse, chorus]);
});

// SE Waterfront: slow and melodic, arpeggios by the river

const waterfront = lazy(() => {
  const easy = 'k . h . s . h . k . h . s . h .';
  const arp = (a: string, b: string, c: string) => `${a} ${b} ${c} ${b} ${a} ${b} ${c} ${b}`;
  const pulse = (chord: string) => `${chord} . ${chord} . ${chord} . ${chord} .`;
  const intro = new Section({
    lead: [arp('G4', 'B4', 'D5'), arp('D4', 'F#4', 'A4')],
    bass: ['G2 - - - - - - -', 'D3 - - - - - - -'],
    drums: ['k . . . . . . . k . . . . . . .', 'k . . . s . . . k . . . s . s s'],
  });
  const verse = new Section({
    lead: [
      arp('G4', 'B4', 'D5'), arp('E4', 'G4', 'B4'), arp('C4', 'E4', 'G4'), arp('D4', 'F#4', 'A4'),
      arp('G4', 'B4', 'D5'), arp('E4', 'G4', 'B4'), arp('C4', 'E4', 'G4'), 'D4 F#4 A4 D5 C5 B4 A4 F#4',
    ],
    rhythm: ['G3*', 'E3*', 'C3*', 'D3*', 'G3*', 'E3*', 'C3*', 'D3*'].map(pulse),
    bass: [
      'G2 - G2 - G2 - D3 -', 'E3 - E3 - E3 - B2 -', 'C3 - C3 - C3 - G2 -', 'D3 - D3 - D3 - A2 -',
      'G2 - G2 - G2 - D3 -', 'E3 - E3 - E3 - B2 -', 'C3 - C3 - C3 - G2 -', 'D3 - D3 - D3 D3 D3 D3',
    ],
    drums: [...repeated(easy, 7), 'k . h . s . h . s . s . s s s s'],
    palmMuted: true,
  });
  const ring = (chord: string) => `${chord} - ${chord} - ${chord} - ${chord} -`;
  const chorus = new Section({
    lead: [
      'E5 - - - G5 - - -',
      'D5 - - - B4 - - -',
      'A4 - B4 - D5 - - -',
      'B4 - - - . . . .',
      'E5 - - - G5 - A5 -',
      'B5 - - - A5 - G5 -',
      'F#5 - - - A5 - - -',
      'F#5 - - - E5 - D5 -',
    ],
    rhythm: ['C3*', 'G2*', 'D3*', 'E3*', 'C3*', 'G2*', 'D3*', 'D3*'].map(ring),
    bass: ['C3', 'G2', 'D3', 'E3', 'C3', 'G2', 'D3', 'D3'].map(chug),
    drums: [
      'c h s h k h s h k h s h k h s h',
      ...repeated('k h s h k h s h k h s h k h s h', 6),
      'k h s h k h s h s . s . s s s s',
    ],
  });
  return new Song('SE Waterfront', 124.0, [intro, verse, chorus]);
});

// Zoo Bomb: the fastest, hardcore punk all the way down the hill

const zooBomb = lazy(() => {
  const dbeat = 'k . s k k . s . k . s k k . s .';
  const intro = new Section({
    lead: ['B5 - - - A#5 - - -', 'B5 - - - . . . .'],
    rhythm: ['. . . . . . . .', 'B2* . B2* . B2* B2* B2* B2*'],
    bass: ['. . . . . . . .', 'B2 . B2 . B2 B2 B2 B2'],
    drums: ['s . . . s . . . s . s . s s s s', 'c . . . c . . . s s s s s s s s'],
  });
  const riff1 = 'B2* B2* B2* B2* D3* D3* C#3* C#3*';
  const riff2 = 'B2* B2* B2* B2* E3* E3* F3* F#3*';
  const bassOf = (riff: string) => riff.replaceAll('*', '');
  const verse = new Section({
    lead: [
      '. . . . . . . .', '. . . . . . . .', '. . . . . . . .', '. . . . . . . .',
      '. . F#5 - . . F#5 -', '. . G5 - . . A5 -', '. . F#5 - . . F#5 -', 'B5 - A5 - G5 - F#5 -',
    ],
    rhythm: [riff1, riff2, riff1, riff2, riff1, riff2, riff1, riff2],
    bass: [riff1, riff2, riff1, riff2, riff1, riff2, riff1, riff2].map(bassOf),
    drums: [...repeated(dbeat, 7), 's s s s s s s s s s s s s s s s'],
    palmMuted: true,
  });
  const chorus = new Section({
    lead: [
      'B5 - - - A5 - - -',
      'C#6 - - - B5 - A5 -',
      'B5 - - - - - - -',
      'F#5 - - - D5 - - -',
      'B5 - - - A5 - - -',
      'C#6 - - - E6 - - -',
      'D6 - C#6 - B5 - A5 -',
      'B5 - - - - - . .',
    ],
    rhythm: ['G3*', 'A3*', 'B2*', 'B2*', 'G3*', 'A3*', 'B2*', 'B2*'].map(chug),
    bass: ['G2', 'A2', 'B2', 'B2', 'G2', 'A2', 'B2', 'B2'].map(chug),
    drums: [
      'c h s h k h s h k h s h k h s h',
      ...repeated('k h s h k h s h k h s h k h s h', 6),
      'c . c . s s s s s s s s s s s s',
    ],
  });
  return new Song('Zoo Bomb', 232.0, [intro, verse, chorus]);
});

export const Songs = {
  get downtown(): Song { return downtown(); },
  get burnside(): Song { return burnside(); },
  get skidmore(): Song { return skidmore(); },
  get northPortland(): Song { return northPortland(); },
  get waterfront(): Song { return waterfront(); },
  get zooBomb(): Song { return zooBomb(); },

  /** Every song, for the tests and the preview renderer. */
  get all(): readonly Song[] {
    return [downtown(), skidmore(), burnside(), northPortland(), waterfront(), zooBomb()];
  },
};
