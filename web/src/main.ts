//
//  main.ts
//
//  Starts the game on the page: saving, sound, the store, then the game view.
//  The web counterpart of android/.../MainActivity.kt and skate/AppDelegate.swift.
//

import { City } from './rules/Cities';
import { Level } from './rules/Level';
import { LocalStorageStore, Progress } from './rules/Progress';
import { Haptics } from './haptics/Haptics';
import { Music } from './sound/Music';
import { Sounds, unlockAudio } from './sound/Sounds';
import { NoStore } from './store/Store';
import { GameScene } from './game/GameScene';
import { GameView } from './game/GameView';
import { MenuScene, type Page } from './game/MenuScene';
import { Insets } from './game/Scene';

const saved = new LocalStorageStore();
const progress = new Progress(saved);
Sounds.setUp(saved);
Music.setUp(saved);
Haptics.setUp();
// Letters goals done across several runs count (older saves needed one run).
for (const city of City.all) progress.completeEarnedLetterGoals(city);

/**
 * Development builds (`npm run dev`) take the same switches as the iOS launch
 * arguments and Android's intent extras, in the address:
 * `?page=cities|spots|builder|tips|fullgame`, `?level=waterfront`,
 * `?fireworks=1`, `?hideFPS=1` and `?unlocked=1`.
 */
const debug = import.meta.env.DEV ? new URLSearchParams(location.search) : new URLSearchParams();

function startPage(): Page {
  switch (debug.get('page')) {
    case 'cities':
      return MenuScene.Page.Cities;
    case 'spots':
      return MenuScene.Page.Spots(City.portland);
    case 'builder':
      return MenuScene.Page.Builder;
    case 'tips':
      return MenuScene.Page.Tips(MenuScene.Page.Title);
    case 'fullgame':
      return MenuScene.Page.FullGame;
    default:
      return MenuScene.Page.Title;
  }
}

/** The page's safe area (a phone's notch and home bar), in CSS pixels. */
function readSafeArea(): Insets {
  const probe = document.getElementById('safe-area');
  if (!probe) return Insets.zero;
  const style = getComputedStyle(probe);
  const px = (value: string): number => parseFloat(value) || 0;
  return new Insets(px(style.paddingLeft), px(style.paddingTop), px(style.paddingRight), px(style.paddingBottom));
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
const store = new NoStore(debug.get('unlocked') === '1');
const game = new GameView(
  canvas,
  progress,
  store,
  startPage(),
  import.meta.env.DEV && debug.get('hideFPS') !== '1',
  readSafeArea,
);
// Browsers only let a page make sound once someone has touched, clicked or typed.
game.onInput = () => {
  unlockAudio();
  Haptics.userActivated();
};
canvas.focus();

// Development switches that skip ahead.
const levelID = debug.get('level');
if (levelID) {
  const city = City.all.find((c) => c.levels.some((l) => l.id === levelID));
  const level = city?.levels.find((l) => l.id === levelID);
  if (city && level) game.play(level, city);
}
if (debug.get('fireworks') === '1') {
  game.play(Level.downtown, City.portland);
  setTimeout(() => {
    const scene = game.scene;
    if (scene instanceof GameScene) scene.showFireworksForTesting();
  }, 3000);
}
