# Skate for the web

The browser version of the iOS game in `../skate`, in **TypeScript**, built with
**Vite** and tested with **Vitest**. It plays and looks the same as the iOS and
Android games: the rules, art and sound are the same code translated (from the
Android port, file for file), and the tests check every picture, sound, song and a
scripted run on every spot against fingerprints written from the Swift code itself.

- **Any modern browser** on a computer, phone or tablet. Landscape: a phone held
  upright is asked to turn sideways.
- **Keyboard on a computer** (Space and the arrow keys), **touch and swipes** on a
  phone or tablet, exactly as in the apps. A mouse works like a finger too.
- **No game engine, no runtime libraries, no image or sound files**, as on iOS and
  Android: everything is drawn and synthesized in code. The only packages are the
  build and test tools (TypeScript, Vite, Vitest).

## Quick start

From this `web` folder (Node 22 or later):

```bash
npm install        # once
npm run dev        # http://localhost:5180, reloads as you edit
npm test           # every test, in a few seconds
npm run build      # type-checks, then writes the finished site to dist/
npm run preview    # serves dist/ to check the build
```

`dist/` is static files with relative paths, so it can go on any web host, in any
folder (GitHub Pages, S3, the Tuesday Games site). Nothing is published from here yet.

### Development switches

`npm run dev` builds take the same switches as the iOS launch arguments and the
Android intent extras, in the address (built sites ignore them):

| Address | What |
| --- | --- |
| `?page=cities` (or `spots`, `builder`, `tips`, `fullgame`) | Opens on that menu page. |
| `?level=waterfront` (any spot id) | Opens straight on that spot. |
| `?fireworks=1` | The all-goals fireworks on Downtown, saving nothing. |
| `?hideFPS=1` | No frame counter, for clean screenshots. |
| `?unlocked=1` | Pretends the full game is owned. |

## Controls

The same game as on a phone, where a touch is a press and a swipe is a swipe:

| Key | On the ground | In the air | On a rail |
| --- | --- | --- | --- |
| **Space** (tap) | Ollie | Grab | Hop off |
| **Space** (hold) | Higher ollie | Long grab | |
| **Up** | Lane up (back) | 360 flip | Ollie out to the lane above |
| **Down** | Lane down (front) | Shove-it | Boardslide, and back |
| **Left / Right** | Kickflip / heelflip ollie | Kickflip / heelflip | Boardslide, and back |
| **Escape** | Pause | Pause | Pause |

- **Space then an arrow straight away** is the same finger swiping: Space then Up
  within 0.15 s takes the ollie back and changes lanes, as a quick swipe up does.
  `rules/Keys.ts` turns keys into the same press / hold / release / swipe gestures
  `rules/Gestures.ts` makes from touches, so the run can't tell the difference.
- **After a bail,** Up or Down gets up in another lane.
- **Menus:** the arrow keys move a yellow outline between the buttons, Space or
  Enter presses the one outlined (PLAY, if none is), Escape goes back a page.
  Clicking and tapping work too.
- **Touch screens:** tap, hold and swipe as in the apps. Swipes are measured in CSS
  pixels, which are close to iOS points, so 30 is about the same distance on the glass.
- **Words on screen follow the last input:** the tutorial and hints say SPACE and the
  arrows after a key, TAP and SWIPE after a touch (a `keyboardWords` table in
  `GameScene.ts`; the rules' strings are untouched). Computers show a
  `SPACE: OLLIE  ARROWS: SWIPE` line on the title; touch screens don't.
- Space and Enter are ignored for 0.6 s after a finish or pause screen appears, so
  mashing Space at the finish line doesn't press AGAIN.
- Keys are ignored while a finger is down, and touches while Space is held.
- Switching tabs or windows pauses a run, as going to the home screen does on a phone.

## Layout

```
web/
  index.html            The page: a full-window canvas, the safe-area probe, the
                        "turn sideways" message.
  src/
    main.ts             Starts it all: saving, sound, the store, the game view,
                        development switches. (Android: MainActivity.kt.)
    style.css
    rules/              The game itself, ported file for file from android/rules:
                        tuning, gestures, tricks, the run, levels and Portland's six
                        spots, goals, the tutorial, skaters and outfits, saving,
                        PixelLayout and the pixel font. Plus Keys.ts (web only).
    art/                Every picture, from android/app/.../art. A PixelCanvas is an
                        array of colors, so the tests check it against iOS.
    sound/              The sound effects (SoundSynth), the music synth and songs
                        (Chiptune, Songs), and the players (Sounds, Music) on the
                        Web Audio API.
    game/               Scene.ts is the small stand-in for SpriteKit (as on Android);
                        GameView.ts sizes the canvas in whole pixels, runs the frame
                        loop, draws the node tree and passes on the pointer and keys;
                        GameScene, MenuScene and PixelScene are the scenes.
    haptics/            Vibration, where the browser has it (Android Chrome).
    store/              What the game knows about purchases. Nothing is sold on the web.
  test/                 Vitest tests.
  PORTING.md            How the TypeScript follows the Kotlin.
```

## Tests

- **The rules** (`test/rules.test.ts`): every rules test from `skateTests/skateTests.swift`,
  by way of the Android port, with the same names and numbers.
- **Keys** (`test/keys.test.ts`): the keyboard makes the same gestures a finger does.
- **Art, sound and music** (`test/art.test.ts`, `test/music.test.ts`).
- **Parity with iOS** (`test/runsParity.test.ts`, `test/artParity.test.ts`,
  `test/soundParity.test.ts`): every picture **pixel for pixel**, every sound and song
  **sample for sample** (to within rounding), and a scripted player on every spot
  must see **exactly the same things happen, step for step**, as on iOS. They read the
  fingerprints the Android tests use, where they are in `../android/*/src/test/resources/parity`.

**After changing the iOS art, sounds, songs or rules**, make the same change in the
Kotlin and here (the files have the same names), rebuild the fingerprints from the
Swift code, then run both platforms' tests:

```bash
sh android/tools/parity/make_fixtures.sh   # from the repository root; needs Xcode
cd web && npm test
```

What the tests don't cover is feel: that needs playing, on a keyboard and on a phone.

## Pixels and the screen

As on iOS and Android: the game is at least 180 x 96 game pixels, each drawn as the
largest whole number of device pixels that fits (`PixelLayout`), centered, with black
around any room left over. A window can be any shape, so the game is never shown
taller than an iPad's 4:3: a tall desktop window gets black bars above and below
(`GameView.resize`), and a phone held upright is asked to turn sideways. The canvas is sized in device pixels (CSS size times
`devicePixelRatio`) and drawn with smoothing off, so the pixels stay square and sharp
on any screen. Buttons and the HUD keep inside the page's safe area
(`env(safe-area-inset-*)`, read from a hidden probe element), for phones with a notch.

## What the web version saves

The browser's `localStorage` for the page's address, under the iOS keys with `skate.`
in front (`skate.outfit`, `skate.letters.<cityID>`, `skate.bestScore.<levelID>`,
`skate.goals.<levelID>`, `skate.soundMuted`, `skate.musicOff`), so it doesn't mix with
anything else on the same site. The outfit is JSON in the iOS shape (Pat and Sammy save
as `"terry"` and `"sam"`). Don't rename the keys or IDs. Clearing the site's data in the
browser wipes it; progress doesn't move between browsers or to the apps.

## Sound and music

The same sounds and songs as iOS, generated by the same recipes (the parity tests
check), played through the Web Audio API.

- **Browsers start silent.** A page may only make sound after the player has touched,
  clicked or pressed a key, so every touch, click and key calls `unlockAudio` (cheap
  after the first; iOS Safari can stop the audio again after a phone call). Music
  asked for before then starts once audio is allowed; sound effects from before are dropped.
- **Switches:** the music note and speaker in the top left of the title, goals and pause
  screens, separate and remembered, as on iOS.
- **Other music:** a browser can't tell whether the player has their own music on, so
  the iOS rule that keeps the game's music off then doesn't apply here.
- Songs render in a Web Worker (`sound/MusicRenderer.ts`) the first time a spot needs
  them, intro first, then are kept. Without workers they render on the page in two steps.
- Pausing (a hidden tab) suspends the whole `AudioContext`, holding every voice in place.

## Haptics

`navigator.vibrate`, which only Android browsers have; iPhones and computers do
nothing. Short buzzes for the same moments as the apps, and a pulsing buzz along a
grind. Only after the player has touched the page, as browsers require.

## Purchases

None. Browsers have no App Store or Google Play to pay through, so the web version has
no tip jar and no TIP JAR buttons (`Store.tipsOnSale` is false; each change is marked
`// Web:` in `MenuScene.ts` and `GameScene.ts`). The title's TUTORIAL and SKATER
buttons move up into the jar's place. The other cities show as coming soon, as in the apps.

## How the TypeScript differs from the Kotlin

See `PORTING.md`: Kotlin enums are classes with static instances, sealed classes are
unions on a `kind` field, Int arithmetic is spelled out (`idiv`, `toInt`, `Math.imul`),
Swift's rounding is `rounded()`, and the seeded random numbers use `bigint`.

Web-only changes in the scenes are marked `// Web:`. Others:

- `GameScene`'s `run` is `skateRun`, because `Node.run(action)` already has the name.
- Overloads become one function: `PixelCanvas.get`/`set` for `canvas[x, y]`, one
  `draw` for canvases and sprites, one `PixelText.canvas` for text or colored runs.
- Kotlin's nested classes are top-level exports (`Poses`, `Board`, `Song`, `Section`),
  and constructors with many named arguments take an options object (`new Level({...})`).
- `Outfit.hat` is `null` for no hat, as in the saved JSON.

## Not done yet

- **Play it properly:** feel on a keyboard (is Space then an arrow comfortable for a
  lane change?) and on real phones, especially iPhone Safari's audio.
- **Hosting:** nothing is published. `npm run build` makes a static site ready for
  GitHub Pages or the Tuesday Games site.
- Everything on the iOS to-do list (`../BACKLOG.md`).
