//
//  GameScene.ts
//
//  Draws a run and feeds it touches. All the rules live in `Run`; this file
//  only turns what the run is doing into pixels, sounds and haptics.
//  Ported from android/.../game/GameScene.kt (itself from skate/GameScene.swift):
//  keep them the same.
//
//  The scene is sized in game pixels (at least 180 x 96), with the origin at the
//  bottom left and the street along the bottom.
//
//  Web: the keyboard plays too. During a run, Space and the arrow keys go through
//  `KeyGestures`, which makes the same gestures a finger does; on the pause, goals
//  and results screens they move the focus between the buttons (see PixelScene).
//  The tutorial's words follow whichever was used last, keys or a finger.
//

import { CharacterArt } from '../art/CharacterArt';
import { FeatureArt, type FeatureLook, LetterArt } from '../art/ObstacleArt';
import { Palette, PixelColor, type TextRun } from '../art/PixelArt';
import { StreetArt, ThemeArt } from '../art/ThemeArt';
import { UIArt } from '../art/UIArt';
import { Haptics } from '../haptics/Haptics';
import type { Outfit } from '../rules/Characters';
import { City } from '../rules/Cities';
import { GestureReader, Point, type GestureEvent } from '../rules/Gestures';
import { Goal, GoalTracker } from '../rules/Goals';
import { type GameKey, KeyGestures } from '../rules/Keys';
import { Feature, Level } from '../rules/Level';
import { PixelFont } from '../rules/PixelFont';
import type { Size } from '../rules/PixelLayout';
import type { Progress } from '../rules/Progress';
import { type AirTrick, BailReason, Run, type RunEvent, SkaterState } from '../rules/Run';
import { idiv, rounded, toInt } from '../rules/SwiftMath';
import { Trick } from '../rules/Tricks';
import { Tuning } from '../rules/Tuning';
import { Tutorial } from '../rules/Tutorial';
import { Music } from '../sound/Music';
import { Sound, Sounds } from '../sound/Sounds';
import { Store } from '../store/Store';
import { MenuScene } from './MenuScene';
import { ParallaxStrip, PixelButton, PixelLabel, PixelScene, TextTextures } from './PixelScene';
import { Action, Node, SpriteNode, texture, type Texture, Timing, type Touch } from './Scene';
import { SkaterLook } from './SkaterLook';

/** One line on the pause menu or results: crossed out when it's a goal that's done,
 *  or a row of hopping letters for a city just spelled. */
class OverlayLine {
  constructor(
    readonly text: string,
    readonly color: PixelColor,
    readonly struck: boolean = false,
    readonly hopping: boolean = false,
    /** A few grey words after the text: what a gap is. */
    readonly hint: string | undefined = undefined,
  ) {}
}

class OverlayButton {
  constructor(
    readonly text: string,
    readonly color: PixelColor,
    readonly action: () => void,
  ) {}
}

const stepLength = 1.0 / 120;
const comboMeterWidth = 40.0;
const spinSteps = CharacterArt.spinSteps;

/** Off for now: the slow motion felt jarring. See the backlog. */
const slowMotionOn = false;

const callouts: readonly (readonly [number, string])[] = [
  [1000, 'SICK!'],
  [2500, 'GNARLY!'],
  [5000, 'RADICAL!'],
  [10000, 'LEGENDARY!'],
];

/** Web: the tutorial's and the hints' words for the keyboard, by their touch wording.
 *  Each is no wider than the widest touch line it sits among, so it fits the narrowest screen. */
const keyboardWords: ReadonlyMap<string, string> = new Map([
  // Tutorial steps (rules/Tutorial.ts).
  ['TAP TO OLLIE', 'SPACE TO OLLIE'],
  ['HOLD TO OLLIE HIGHER', 'HOLD SPACE: OLLIE HIGHER'],
  ['SWIPE UP OR DOWN: LANES', 'UP OR DOWN ARROW: LANES'],
  ['SWIPE SIDEWAYS: KICKFLIP', 'LEFT/RIGHT: KICKFLIP'],
  ['OLLIE, TAP IN AIR: GRAB', 'OLLIE, SPACE IN AIR: GRAB'],
  ['AIR SWIPE UP/DOWN: SPIN', 'AIR, UP/DOWN ARROW: SPIN'],
  ['ON RAIL, SWIPE DOWN: SLIDE', 'ON RAIL, DOWN ARROW: SLIDE'],
  ['ON A RAIL, TAP: HOP OFF', 'ON A RAIL, SPACE: HOP OFF'],
  // Downtown's hints (`hint()` below).
  ['TAP TO OLLIE. HOLD: HIGHER', 'SPACE: OLLIE. HOLD: HIGHER'],
  ['SWIPE UP/DOWN: LANES', 'UP/DOWN ARROWS: LANES'],
  ['TAP IN THE AIR: GRAB', 'SPACE IN THE AIR: GRAB'],
  ['AIR SWIPE UP/DOWN: SPINS', 'AIR, UP/DOWN ARROW: SPINS'],
]);

/** Kotlin's `Random.nextDouble(from, until)`. */
function randomDouble(from: number, until: number): number {
  return from + Math.random() * (until - from);
}

/** Kotlin's `Random.nextInt(from, until)`. */
function randomInt(from: number, until: number): number {
  return from + Math.floor(Math.random() * (until - from));
}

function randomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

export class GameScene extends PixelScene {
  private readonly level: Level;
  private readonly city: City;
  private readonly progress: Progress;

  private readonly look: SkaterLook;
  // Web: `run` in the Kotlin; renamed because `Node.run(action)` already has the name.
  private skateRun: Run;
  private gestures = new GestureReader();
  private activeTouch: number | undefined = undefined;

  // Web: the keyboard's gestures, fed to the run as the finger's are.
  private keys = new KeyGestures();

  /** Web: whether the last input in the run was a key (for the tutorial's words). */
  private usingKeys = typeof matchMedia === 'function' ? !matchMedia('(pointer: coarse)').matches : false;

  /** Web: the time of the latest frame, and when the overlay last appeared. */
  private clock: number | undefined = undefined;
  private overlayShownAt: number | undefined = undefined;

  private lastUpdate: number | undefined = undefined;
  private stepTime = 0.0;

  // The street.
  private readonly world = new Node();
  private readonly cam = new Node();
  private strips: ParallaxStrip[] = [];
  private readonly featureNodes: [SpriteNode, [FeatureLook, Texture[]]][] = [];
  private readonly letterNodes = new Map<number, SpriteNode>();

  // The skater.
  private readonly skater = new Node();
  private readonly body = new SpriteNode();
  private readonly board = new SpriteNode();

  /** The last picture of a spinning board, so each new one leaves a ghost behind. */
  private lastSpinStep: number | undefined = undefined;
  private readonly shadow = new SpriteNode(texture(StreetArt.shadow()));
  private sparkTimer = 0.0;

  /** How far the camera has risen to keep a high jump on screen. */
  private cameraLift = 0.0;

  /** How far in from the left the skater sits, as a share of the screen. */
  private cameraAnchor = 0.3;

  /** True while the grind rumble and sound are on, so they can't be left running. */
  private grindFeedbackOn = false;

  /** The grind sound looping now: metal, concrete or a boardslide. */
  private grindLoop: Sound | undefined = undefined;
  private rollingSoundOn = false;

  // The HUD, drawn over everything and fixed to the screen.
  private readonly scoreLabel = new PixelLabel(0.0, 1.0);
  private readonly bestLabel = new PixelLabel(0.0, 1.0);
  private readonly comboLabel = new PixelLabel(0.5, 1.0);
  private readonly multiplierLabel = new PixelLabel(0.5, 1.0);
  private readonly lettersLabel = new SpriteNode();
  private readonly pauseButton = new PixelButton(PixelFont.pauseSymbol, 0.0, undefined, () => {});

  /** The combo meter: drains while you roll after a landing. Trick again before it's gone. */
  private readonly comboMeter = SpriteNode.rect(Palette.yellow, 1.0, 2.0);
  private comboMeterX = 0.0;
  private comboMeterY = 0.0;

  /** Goal and gap banners, callouts and the city celebration, over the street. */
  private readonly banners = new Node();

  // The tutorial, when this run is one: the step to do, in a box over the street.
  private readonly tutorial: Tutorial | undefined;
  private readonly tutorialBox = new Node();

  // Goals.
  private readonly goalTracker: GoalTracker;

  /** Done on earlier runs, and done on this one. */
  private readonly goalsBefore: ReadonlySet<string>;
  private readonly goalsThisRun = new Set<string>();
  private readonly cityWasComplete: boolean;

  /** Whether every goal in the city was done before this run (for the fireworks). */
  private readonly cityGoalsWereDone: boolean;
  private cityCompletedThisRun = false;

  // Feel.
  private timeScale = 1.0;
  private slowMoLeft = 0.0;
  private shakeLeft = 0.0;

  /** The biggest callout given for the combo going now. */
  private announcedTier = 0;

  /** The pause menu or the end-of-run results, over everything. */
  private readonly overlay = new Node();
  private readonly overlayButtons: PixelButton[] = [];
  private overlayTouchStart: [number, number] | undefined = undefined;

  /** The music and sound switches on the goals and pause screens. */
  private musicToggle: PixelButton | undefined = undefined;
  private soundToggle: PixelButton | undefined = undefined;
  private isOnBreak = false;

  constructor(size: Size, level: Level, city: City, outfit: Outfit, progress: Progress) {
    super(size);
    this.level = level;
    this.city = city;
    this.progress = progress;
    this.look = new SkaterLook(outfit);
    this.skateRun = new Run(level);
    this.lettersLabel.anchor(0.0, 0.0);
    this.tutorial = level.id === Level.tutorial.id ? new Tutorial() : undefined;
    progress.completeEarnedLetterGoals(city);
    this.goalsBefore = progress.goalsDone(level);
    this.goalTracker = new GoalTracker(level.goals, this.goalsBefore, progress.letters(city));
    this.cityWasComplete = progress.isComplete(city);
    this.cityGoalsWereDone = progress.allGoalsDone(city);
  }

  // Building the scene

  protected override didMove(): void {
    const theme = ThemeArt.look(this.level.theme);
    this.backgroundColor = theme.sky;
    this.addChild(this.world);
    this.addChild(this.cam);
    this.camera = this.cam;

    const groundTop = StreetArt.groundTop;
    this.strips = [
      ...theme.layers.map(
        (layer, index) => new ParallaxStrip(texture(layer.canvas), layer.factor, groundTop + layer.lift, -30 + index * 10),
      ),
      new ParallaxStrip(texture(theme.ground), 1.0, 0.0, -10.0),
    ];
    for (const strip of this.strips) this.world.addChild(strip.node);

    this.level.features.forEach((feature, index) => {
      const featureLook = FeatureArt.look(feature, index);
      const frames = featureLook.frames.map((it) => texture(it));
      const lane = feature.lane.raw;
      const node = new SpriteNode(frames[0]);
      node.anchor(0.0, 0.0);
      node.position(feature.x + featureLook.offsetX, StreetArt.baseline(lane) + featureLook.offsetY);
      // Holes and tracks lie on the ground, under anything in their lane.
      const onGround = feature.kind === Feature.Kind.Hole || feature.kind === Feature.Kind.Decor || feature.isLow;
      node.z = this.laneZ(lane) - (onGround ? 3 : 0);
      this.world.addChild(node);
      this.featureNodes.push([node, [featureLook, frames]]);

      if (!onGround) {
        const footprint = SpriteNode.rect(Palette.shadow, feature.length, 1.0);
        footprint.anchor(0.0, 0.0);
        footprint.position(1.0, -1 - featureLook.offsetY);
        footprint.z = -1.0;
        node.addChild(footprint);
      }
    });

    const found = this.progress.letters(this.city);
    for (const pickup of this.level.letters) {
      const token = new SpriteNode(texture(LetterArt.token(pickup.letter, found.has(pickup.index))));
      token.anchor(0.0, 0.0);
      const lane = pickup.lane.raw;
      token.position(pickup.x - 5, StreetArt.baseline(lane) + pickup.height);
      token.z = this.laneZ(lane) + 4;
      token.run(Action.repeatForever(Action.sequence(Action.moveBy(0.0, 1.0, 0.3), Action.moveBy(0.0, -1.0, 0.3))));
      this.world.addChild(token);
      this.letterNodes.set(pickup.index, token);
    }

    const finish = new SpriteNode(texture(FeatureArt.finishLine(46)));
    finish.anchor(0.0, 0.0);
    finish.position(this.level.length, 8.0);
    finish.z = -5.0;
    this.world.addChild(finish);

    this.body.anchor(0.5, 0.0);
    this.body.position(0.0, 3.0);
    this.board.anchor(0.5, 0.0);
    this.skater.addChild(this.board);
    this.skater.addChild(this.body);
    this.world.addChild(this.skater);
    this.shadow.anchor(0.5, 0.5);
    this.world.addChild(this.shadow);

    for (const label of [this.scoreLabel, this.bestLabel, this.comboLabel, this.multiplierLabel]) {
      label.z = 100.0;
      this.cam.addChild(label);
    }
    this.multiplierLabel.ink = Palette.yellow;
    this.lettersLabel.z = 100.0;
    this.cam.addChild(this.lettersLabel);
    this.pauseButton.z = 100.0;
    this.cam.addChild(this.pauseButton);
    this.comboMeter.anchor(0.0, 0.5);
    this.comboMeter.z = 100.0;
    this.comboMeter.isHidden = true;
    this.cam.addChild(this.comboMeter);
    this.banners.z = 150.0;
    this.cam.addChild(this.banners);
    this.tutorialBox.z = 120.0;
    this.cam.addChild(this.tutorialBox);
    this.overlay.z = 200.0;
    this.cam.addChild(this.overlay);

    Haptics.prepare();
    Sounds.prepare();
    this.updateLettersLabel();
    this.layoutScene();
    this.render();
    this.playMusic();
    if (this.level.goals.length > 0) this.showIntro();
    this.showTutorialStep();
  }

  /** The spot's song, from the top. */
  private playMusic(): void {
    const song = Music.song(this.level);
    if (song) Music.play(song);
  }

  override willResignActive(): void {
    // Web: a key held down as the page loses focus is let go, as a finger's touch is cancelled.
    if (!this.skateRun.isFinished && !this.isOnBreak) this.apply(this.keys.cancelled(this.clock ?? 0));
    this.stopGrindFeedback();
    if (!this.skateRun.isFinished && !this.isOnBreak) this.openPauseMenu();
  }

  /** The back button (Escape on the web): pauses a run, and on the pause or goals screen, leaves. */
  override back(): boolean {
    if (!this.skateRun.isFinished && !this.isOnBreak) this.openPauseMenu();
    else this.leave();
    return true;
  }

  override layoutScene(): void {
    if (!this.isShowing) return;
    // HUD positions are relative to the camera, at the middle of the screen.
    const safe = this.safeFrame.offsetBy(-this.size.width / 2, -this.size.height / 2);
    const line = PixelFont.glyphHeight + 3;
    this.scoreLabel.position(safe.minX, safe.maxY);
    this.placeBestLabel();
    this.lettersLabel.position(safe.minX, rounded(safe.minY + 1));
    this.pauseButton.position(rounded(safe.maxX - 8), rounded(safe.maxY - 6));
    // The combo (or a tip) gets the whole second line, centered in the room left of the pause button.
    const pauseLeft = this.pauseButton.frame.minX;
    const middle = Math.floor((safe.minX + pauseLeft - 2) / 2);
    this.comboLabel.position(middle, safe.maxY - line);
    this.multiplierLabel.position(middle, safe.maxY - line * 2);
    this.comboMeterX = middle - comboMeterWidth / 2;
    this.comboMeterY = safe.maxY - line * 3 + 1;
    this.tutorialBox.position(middle, rounded(safe.maxY - line * 3 - 5));
    for (const strip of this.strips) strip.layout(this.size.width);
  }

  private updateLettersLabel(): void {
    const found = this.progress.letters(this.city);
    const runs = this.city.letters.map(
      (letter, index): TextRun => [String(letter), found.has(index) ? Palette.yellow : new PixelColor(0xa8a8a8)],
    );
    this.lettersLabel.show(TextTextures.texture(runs));
  }

  // Touches

  override touchBegan(touch: Touch): void {
    const point: [number, number] = [touch.sceneX - this.cam.x, touch.sceneY - this.cam.y];
    if (this.isOnBreak || this.skateRun.isFinished) {
      this.overlayTouchStart = point;
      return;
    }
    // Web: a key held down counts as a finger down.
    if (this.activeTouch === undefined && !this.keys.isDown && this.pauseButton.hit(point[0], point[1])) {
      this.openPauseMenu();
      return;
    }
    if (this.activeTouch !== undefined || this.keys.isDown) return;
    this.activeTouch = touch.id;
    this.setUsingKeys(false);
    this.apply(this.gestures.began(new Point(touch.viewX, touch.viewY), touch.time));
  }

  override touchMoved(touch: Touch): void {
    if (touch.id !== this.activeTouch) return;
    this.apply(this.gestures.moved(new Point(touch.viewX, touch.viewY), touch.time));
  }

  override touchEnded(touch: Touch): void {
    const start = this.overlayTouchStart;
    if (start !== undefined) {
      this.overlayTouchStart = undefined;
      const px = touch.sceneX - this.cam.x;
      const py = touch.sceneY - this.cam.y;
      const button = this.overlayButtons.find((it) => it.hit(start[0], start[1]) && it.hit(px, py));
      if (button) {
        Sounds.play(Sound.Pop);
        Haptics.pop(false);
        button.action();
      }
      return;
    }
    if (touch.id !== this.activeTouch) return;
    this.activeTouch = undefined;
    this.apply(this.gestures.ended(new Point(touch.viewX, touch.viewY), touch.time));
  }

  override touchCancelled(touch: Touch): void {
    this.overlayTouchStart = undefined;
    if (touch.id !== this.activeTouch) return;
    this.activeTouch = undefined;
    this.apply(this.gestures.cancelled(touch.time));
  }

  // Web: keys

  /** Space and the arrows: gestures during a run, focus on the overlays. */
  override keyDown(key: GameKey, time: number): void {
    if (this.isOnBreak || this.skateRun.isFinished) {
      // A moment's grace before Space or Enter can press anything on a screen that
      // just came up, so mashing Space at the finish doesn't start the spot again.
      const shownAt = this.overlayShownAt;
      if ((key === 'action' || key === 'enter') && shownAt !== undefined && time - shownAt < 0.6) return;
      this.focusKey(key);
      return;
    }
    // A finger down counts as the keys being busy.
    if (this.activeTouch !== undefined) return;
    this.setUsingKeys(true);
    this.apply(this.keys.keyDown(key, time));
  }

  override keyUp(key: GameKey, time: number): void {
    if (this.isOnBreak || this.skateRun.isFinished || this.activeTouch !== undefined) return;
    this.apply(this.keys.keyUp(key, time));
  }

  /** The overlay's buttons, while there's an overlay up. */
  protected override focusables(): PixelButton[] {
    if (!this.isOnBreak && !this.skateRun.isFinished) return [];
    return this.overlayButtons.filter((it) => it.isEnabled && !it.isHidden && it.parent !== undefined);
  }

  /** Keyboard or touch wording for the tutorial and hints, redrawing the step when it changes. */
  private setUsingKeys(using: boolean): void {
    if (using === this.usingKeys) return;
    this.usingKeys = using;
    const tutorial = this.tutorial;
    // Not while NICE! is up: the next step comes along in a moment anyway.
    if (tutorial?.current !== undefined && !this.isOnBreak && !this.tutorialBox.hasActions) this.showTutorialStep();
  }

  /** The words for the input in use. */
  private words(text: string): string {
    return this.usingKeys ? (keyboardWords.get(text) ?? text) : text;
  }

  private apply(gestureEvents: readonly GestureEvent[]): void {
    for (const gesture of gestureEvents) this.process(this.skateRun.handle(gesture), 0.0);
  }

  /** Everything the run reports goes through here: goals, the tutorial, then sounds and pictures. */
  private process(events: readonly RunEvent[], dt: number): void {
    this.trackGoals(events, dt);
    this.trackTutorial(events);
    this.react(events);
  }

  // The loop

  override update(currentTime: number): void {
    const dt = Math.min(0.1, currentTime - (this.lastUpdate ?? currentTime));
    this.lastUpdate = currentTime;
    this.clock = currentTime;
    if (this.isOnBreak) return;
    this.apply(this.gestures.tick(currentTime));
    this.apply(this.keys.tick(currentTime));

    // Slow motion for a moment after something big.
    if (this.slowMoLeft > 0) {
      this.slowMoLeft -= dt;
      if (this.slowMoLeft <= 0) this.timeScale = 1.0;
    }
    this.shakeLeft = Math.max(0.0, this.shakeLeft - dt);

    // Fixed steps, so the run plays the same at any frame rate.
    this.stepTime += dt * this.timeScale;
    while (this.stepTime >= stepLength) {
      this.stepTime -= stepLength;
      this.process(this.skateRun.step(stepLength), stepLength);
    }
    this.sparkTimer += dt;
    // A safety net: whatever happened, no rumble or grind sound unless on a rail.
    if (this.grindFeedbackOn && !this.skateRun.isGrinding) this.stopGrindFeedback();
    this.setRollingSound(this.skateRun.state === SkaterState.Rolling && !this.skateRun.isFinished);
    this.render(dt);
  }

  private startGrindFeedback(): void {
    this.grindFeedbackOn = true;
    Haptics.startGrind();
    Sounds.play(Sound.Lock);
    this.playGrindLoop();
  }

  /** Metal on rails, a rasp on concrete and wood, a scrape for a boardslide. */
  private playGrindLoop(): void {
    const state = this.skateRun.state;
    if (state.kind !== 'grinding') return;
    let sound: Sound;
    if (state.trick === Trick.Boardslide) sound = Sound.Slide;
    else if (this.level.features[state.feature]!.kind === Feature.Kind.Rail) sound = Sound.Grind;
    else sound = Sound.Scrape;
    if (sound === this.grindLoop) return;
    if (this.grindLoop) Sounds.stopLoop(this.grindLoop);
    this.grindLoop = sound;
    Sounds.startLoop(sound);
  }

  /** Wheels on the pavement, while rolling. */
  private setRollingSound(on: boolean): void {
    if (on === this.rollingSoundOn) return;
    this.rollingSoundOn = on;
    if (on) Sounds.startLoop(Sound.Roll);
    else Sounds.stopLoop(Sound.Roll);
  }

  private stopGrindFeedback(): void {
    this.grindFeedbackOn = false;
    Haptics.stopGrind();
    if (this.grindLoop) Sounds.stopLoop(this.grindLoop);
    this.grindLoop = undefined;
  }

  // Pause and results

  /** A title across the top, one or two columns of lines, and buttons along the bottom. */
  private showOverlay(title: string, columns: readonly (readonly OverlayLine[])[], buttons: readonly OverlayButton[]): void {
    Music.setDucked(true);
    this.setRollingSound(false);
    this.overlay.removeAllChildren();
    this.overlayButtons.length = 0;
    // Web: the focus starts afresh, and Space or Enter waits a moment.
    this.setFocus(undefined);
    this.overlayShownAt = this.clock;
    this.setHudHidden(true);
    const dim = SpriteNode.rect(new PixelColor(0, 191), this.size.width + 4, this.size.height + 4);
    dim.z = -1.0;
    this.overlay.addChild(dim);

    const rows = columns.reduce((most, it) => Math.max(most, it.length), 0);
    const top = idiv(10 * (rows + 1), 2) + 10;
    this.addOverlayLabel(new OverlayLine(title, Palette.yellow), 0.0, top);
    const half = rounded(this.safeFrame.width / 4);
    columns.forEach((column, index) => {
      const x = columns.length === 1 ? 0.0 : index === 0 ? -half : half;
      column.forEach((line, row) => this.addOverlayLabel(line, x, top - 10 * (row + 1)));
    });
    const buttonY = top - 10 * (rows + 1) - 6;
    // Four buttons squeeze up a little to fit narrow screens.
    const spacing = buttons.length > 3 ? 49.0 : 52.0;
    const firstX = (-spacing * (buttons.length - 1)) / 2;
    buttons.forEach((spec, index) => {
      const button = new PixelButton(spec.text, buttons.length > 3 ? 44.0 : 46.0, spec.color, spec.action);
      button.position(rounded(firstX + index * spacing), rounded(buttonY));
      this.overlay.addChild(button);
      this.overlayButtons.push(button);
    });
  }

  private addOverlayLabel(line: OverlayLine, atX: number, atY: number): void {
    const px = rounded(atX);
    const py = rounded(atY);
    if (line.hopping) {
      // Each letter hops in turn, over and over.
      const width = PixelFont.width(line.text);
      let x = px - rounded(width / 2);
      [...line.text].forEach((letter, index) => {
        const label = new PixelLabel(0.0, 0.5);
        label.ink = index % 2 === 0 ? Palette.yellow : Palette.orange;
        label.text = letter;
        label.position(x, py);
        this.overlay.addChild(label);
        label.run(
          Action.sequence(
            Action.wait(index * 0.08),
            Action.repeatForever(
              Action.sequence(Action.moveBy(0.0, 3.0, 0.1), Action.moveBy(0.0, -3.0, 0.1), Action.wait(0.9)),
            ),
          ),
        );
        x += PixelFont.width(letter) + PixelFont.gap;
      });
      return;
    }
    const hint = line.hint;
    if (hint !== undefined) {
      // The text and its hint side by side, centered together.
      const textWidth = PixelFont.width(line.text);
      const total = textWidth + 6 + PixelFont.width(hint);
      const left = rounded(px - total / 2);
      for (const [text, ink, x] of [
        [line.text, line.color, left],
        [hint, new PixelColor(0x9c9c9c), left + textWidth + 6],
      ] as const) {
        const label = new PixelLabel(0.0, 0.5);
        label.ink = ink;
        label.text = text;
        label.position(x, py);
        this.overlay.addChild(label);
      }
      return;
    }
    const label = new PixelLabel(0.5, 0.5);
    label.ink = line.color;
    label.text = line.text;
    label.position(px, py);
    this.overlay.addChild(label);
    if (line.struck) {
      const width = PixelFont.width(line.text) + 2;
      const strike = SpriteNode.rect(line.color, width, 1.0);
      strike.position(px, py + 0.5);
      strike.z = 1.0;
      this.overlay.addChild(strike);
    }
  }

  /** The spot's goals, crossed out once done. With `hints`, a gap still to do says what it is. */
  private goalLines(hints = true): OverlayLine[] {
    const level = this.level;
    const doneCount = level.goals.filter((it) => this.goalsBefore.has(it.id) || this.goalsThisRun.has(it.id)).length;
    return [
      new OverlayLine(`GOALS ${doneCount}/${level.goals.length}`, Palette.yellow),
      ...level.goals.map((goal: Goal) => {
        if (this.goalsThisRun.has(goal.id)) return new OverlayLine(goal.text, Palette.yellow, true);
        if (this.goalsBefore.has(goal.id)) return new OverlayLine(goal.text, new PixelColor(0x8c8c8c), true);
        const kind = goal.kind;
        const gap = hints && kind.kind === 'gapNamed' ? level.gaps.find((it) => it.name === kind.name) : undefined;
        const gapHint = gap?.hint;
        return new OverlayLine(goal.text, Palette.white, false, false, gapHint !== undefined && gapHint.length > 0 ? gapHint : undefined);
      }),
    ];
  }

  /** Before the run: the spot's goals, so you know what to go for. */
  private showIntro(): void {
    this.isOnBreak = true;
    this.showOverlay(
      this.level.name,
      [this.goalLines()],
      [
        new OverlayButton('GO', new PixelColor(0x00a844), () => this.closePauseMenu()),
        new OverlayButton('SPOTS', new PixelColor(0x24308c), () => this.leave()),
      ],
    );
    this.addAudioToggles();
  }

  /** Music and sound on/off, in the top-left corner of the overlay. */
  private addAudioToggles(): void {
    const safe = this.safeFrame.offsetBy(-this.size.width / 2, -this.size.height / 2);
    const music = PixelButton.icon(texture(UIArt.musicIcon(Music.isOn)), undefined, () => {
      Music.isOn = !Music.isOn;
      this.refreshAudioToggles();
    });
    const sound = PixelButton.icon(texture(UIArt.soundIcon(!Sounds.isMuted)), undefined, () => {
      Sounds.isMuted = !Sounds.isMuted;
      this.refreshAudioToggles();
    });
    [music, sound].forEach((toggle, index) => {
      toggle.position(rounded(safe.minX + 9 + index * 16), rounded(safe.maxY - 8));
      this.overlay.addChild(toggle);
      this.overlayButtons.push(toggle);
    });
    this.musicToggle = music;
    this.soundToggle = sound;
  }

  private refreshAudioToggles(): void {
    this.musicToggle?.setIcon(texture(UIArt.musicIcon(Music.isOn)));
    this.soundToggle?.setIcon(texture(UIArt.soundIcon(!Sounds.isMuted)));
  }

  private openPauseMenu(): void {
    this.isOnBreak = true;
    this.activeTouch = undefined;
    this.gestures = new GestureReader();
    // Web: the keys start afresh too.
    this.keys = new KeyGestures();
    this.stopGrindFeedback();
    const tutorial = this.tutorial;
    const lines = tutorial
      ? [new OverlayLine(this.words(tutorial.current?.text ?? ''), Palette.white)]
      : this.goalLines();
    this.showOverlay(
      'PAUSED',
      [lines],
      [
        new OverlayButton('RESUME', new PixelColor(0x00a844), () => this.closePauseMenu()),
        new OverlayButton('QUIT', new PixelColor(0x24308c), () => this.leave()),
      ],
    );
    this.addAudioToggles();
  }

  /** The HUD steps aside while a menu or the results are up. */
  private setHudHidden(hidden: boolean): void {
    for (const node of [
      this.scoreLabel,
      this.bestLabel,
      this.comboLabel,
      this.multiplierLabel,
      this.lettersLabel,
      this.pauseButton,
      this.banners,
    ]) {
      node.alpha = hidden ? 0.0 : 1.0;
    }
  }

  private closePauseMenu(): void {
    Music.setDucked(false);
    this.isOnBreak = false;
    this.setHudHidden(false);
    this.overlay.removeAllChildren();
    this.overlayButtons.length = 0;
    // Web: no focus left on a button that's gone.
    this.setFocus(undefined);
    this.lastUpdate = undefined;
  }

  private leave(): void {
    this.stopGrindFeedback();
    this.router?.showMenu(this.tutorial === undefined ? MenuScene.Page.Spots(this.city) : MenuScene.Page.Title);
  }

  private showResults(score: number): void {
    const level = this.level;
    const city = this.city;
    const progress = this.progress;
    const run = this.skateRun;
    const isBest = this.tutorial === undefined && progress.record(score, level);
    const columnWidth = toInt(this.safeFrame.width / 2) - 6;
    const stats: OverlayLine[] = [
      new OverlayLine(`SCORE ${score}`, Palette.white),
      new OverlayLine(
        isBest ? 'NEW BEST!' : `BEST ${progress.bestScore(level)}`,
        isBest ? Palette.yellow : Palette.lightGrey,
      ),
    ];
    if (run.bestCombo > 0) {
      stats.push(new OverlayLine(`COMBO ${run.bestCombo}`, Palette.white));
      // As many of its last tricks as fit.
      const tricks = run.bestComboTricks.split(' + ').filter((it) => it !== '...');
      let shown = tricks.slice(-2).join(' + ');
      if (PixelFont.width(shown) > columnWidth) shown = tricks[tricks.length - 1] ?? '';
      stats.push(new OverlayLine(shown, Palette.lightGrey));
    }
    if (this.cityCompletedThisRun) {
      stats.push(new OverlayLine(city.name.replace(/ /g, ''), Palette.yellow, false, true));
      stats.push(new OverlayLine('PDX BOARD!', Palette.orange));
    } else {
      const foundHere = [...run.lettersFound]
        .sort((a, b) => a - b)
        .map((it) => String(city.letters[it]))
        .join(' ');
      if (foundHere.length > 0) stats.push(new OverlayLine(`FOUND ${foundHere}`, Palette.yellow));
    }

    const buttons: OverlayButton[] = [new OverlayButton('AGAIN', new PixelColor(0x00a844), () => this.router?.play(level, city))];
    const index = city.levels.indexOf(level);
    if (index >= 0 && index + 1 < city.levels.length) {
      const next = city.levels[index + 1]!;
      buttons.push(new OverlayButton('NEXT', new PixelColor(0x24308c), () => this.router?.play(next, city)));
    }
    buttons.push(new OverlayButton('SPOTS', new PixelColor(0x24308c), () => this.leave()));
    // Web: no tip jar on the web.
    if (Store.tipsOnSale) {
      buttons.push(
        new OverlayButton('TIP JAR', MenuScene.tipColor, () => {
          this.stopGrindFeedback();
          this.router?.showMenu(
            MenuScene.Page.Tips(this.tutorial === undefined ? MenuScene.Page.Spots(city) : MenuScene.Page.Title),
          );
        }),
      );
    }
    const columns = level.goals.length === 0 ? [stats] : [stats, this.goalLines(false)];
    // The run that ticks off the city's last goal gets fireworks: first the city's
    // name spelled out in them, then the results with more going off behind.
    const finishedCity = this.tutorial === undefined && !this.cityGoalsWereDone && progress.allGoalsDone(city);
    if (!finishedCity) {
      this.showOverlay('FINISH!', columns, buttons);
      return;
    }
    this.celebrateAllGoals(() => {
      this.showOverlay(`ALL ${city.name} GOALS!`, columns, buttons);
      this.fireworks();
    });
  }

  /** The screen dims, a rocket goes up, and it bursts into the city's name. `then`
   *  runs as the letters start to fall. */
  private celebrateAllGoals(then: () => void): void {
    this.showOverlay('', [], []);
    const show = new Node();
    show.z = -0.5;
    this.overlay.addChild(show);
    // Side bursts while the name is up.
    for (const [delay, side] of [
      [0.3, -1.0],
      [1.2, 1.0],
      [1.9, -1.0],
    ] as const) {
      show.run(
        Action.sequence(
          Action.wait(delay),
          Action.run(() => {
            const x = side * rounded(this.size.width / 2 - 24);
            const y = rounded(randomDouble(10.0, 24.0));
            this.launchFirework(show, x, y, randomItem([Palette.orange, new PixelColor(0x68c0f0), Palette.green]));
          }),
        ),
      );
    }
    const rise = 0.6;
    const rocket = SpriteNode.rect(Palette.white, 1.0, 2.0);
    rocket.position(0.0, -this.size.height / 2);
    show.addChild(rocket);
    rocket.run(Action.sequence(Action.moveTo(0.0, 8.0, rise), Action.removeFromParent()));
    Sounds.play(Sound.Pop);
    show.run(
      Action.sequence(
        Action.wait(rise),
        Action.run(() => {
          Sounds.play(Sound.Burst);
          Haptics.finish();
          this.spellInFireworks(this.city.name, show, 0.0, 8.0);
        }),
      ),
    );
    this.run(Action.sequence(Action.wait(rise + 2.6), Action.run(then)));
  }

  /** Sparks that fly out from the center into the letters of `text`, twinkle, then fall. */
  private spellInFireworks(text: string, show: Node, centerX: number, centerY: number): void {
    // Each letter pixel is a spark, spaced out so the letters read as fireworks.
    const spacing = [3, 2].find((it) => PixelFont.width(text) * it <= this.safeFrame.width - 8) ?? 1;
    const width = PixelFont.width(text) * spacing;
    const height = PixelFont.glyphHeight * spacing;
    const left = idiv(-width, 2);
    const bottom = toInt(centerY) - idiv(height, 2);
    const colors = [Palette.yellow, Palette.orange, new PixelColor(0xf878b8), new PixelColor(0x68c0f0)];
    let cursor = 0;
    [...text].forEach((character, letterIndex) => {
      const rows = PixelFont.glyph(character);
      const color = colors[letterIndex % colors.length]!;
      rows.forEach((line, row) => {
        [...line].forEach((pixel, column) => {
          if (pixel !== '#') return;
          const targetX = left + (cursor + column) * spacing;
          const targetY = bottom + (PixelFont.glyphHeight - 1 - row) * spacing;
          const dot = Math.max(1, spacing - 1);
          const spark = SpriteNode.rect(color, dot, dot);
          spark.anchor(0.0, 0.0);
          spark.position(centerX, centerY);
          show.addChild(spark);
          let flicker = 0;
          spark.run(
            Action.sequence(
              Action.wait(randomDouble(0.0, 0.15)),
              Action.moveTo(targetX, targetY, 0.7, Timing.EaseOut),
              Action.repeat(
                Action.sequence(
                  Action.wait(0.12, 0.08),
                  Action.run(() => {
                    flicker += 1;
                    spark.color = flicker % 3 === 0 ? Palette.white : color;
                  }),
                ),
                12,
              ),
              Action.group(Action.moveBy(0.0, -12.0, 0.7), Action.fadeOut(0.7)),
              Action.removeFromParent(),
            ),
          );
        });
      });
      cursor += rows[0]!.length + PixelFont.gap;
    });
  }

  /** Fireworks going off behind the results, over and over until you leave. */
  private fireworks(): void {
    Sounds.play(Sound.Perfect);
    Haptics.finish();
    const colors = [
      Palette.yellow,
      Palette.orange,
      new PixelColor(0xf878b8),
      new PixelColor(0x68c0f0),
      Palette.green,
      Palette.white,
    ];
    const show = new Node();
    show.z = -0.5;
    this.overlay.addChild(show);
    let burst = 0;
    show.run(
      Action.repeatForever(
        Action.sequence(
          Action.run(() => {
            const color = colors[burst % colors.length]!;
            burst += 1;
            // Somewhere across the top two thirds, left and right in turn.
            const side = burst % 2 === 0 ? -1.0 : 1.0;
            const x = rounded(side * randomDouble(20.0, Math.max(20.0001, this.size.width / 2 - 12)));
            const y = rounded(randomDouble(0.0, Math.max(0.0001, this.size.height / 2 - 14)));
            this.launchFirework(show, x, y, color);
            if (burst % 2 === 0) Sounds.play(Sound.Burst);
          }),
          Action.wait(0.45, 0.3),
        ),
      ),
    );
  }

  /** One rocket: a spark rising from the bottom, then a ring of sparks falling away. */
  private launchFirework(show: Node, x: number, y: number, color: PixelColor): void {
    const rocket = SpriteNode.rect(Palette.white, 1.0, 2.0);
    rocket.position(x, -this.size.height / 2);
    show.addChild(rocket);
    const rise = 0.5;
    rocket.run(Action.sequence(Action.moveTo(x, y, rise), Action.removeFromParent()));
    show.run(
      Action.sequence(
        Action.wait(rise),
        Action.run(() => {
          const count = 18;
          for (let index = 0; index < count; index++) {
            const angle = (index / count) * 2 * Math.PI;
            const reach = randomDouble(14.0, 20.0);
            const spark = SpriteNode.rect(index % 4 === 0 ? Palette.white : color, 1.0, 1.0);
            spark.position(x, y);
            show.addChild(spark);
            spark.run(
              Action.sequence(
                Action.moveBy(reach * Math.cos(angle), reach * Math.sin(angle), 0.5, Timing.EaseOut),
                Action.group(Action.moveBy(0.0, -6.0, 0.5), Action.fadeOut(0.5)),
                Action.removeFromParent(),
              ),
            );
          }
        }),
      ),
    );
  }

  // Tutorial

  private trackTutorial(events: readonly RunEvent[]): void {
    const tutorial = this.tutorial;
    if (!tutorial) return;
    if (tutorial.update(this.skateRun, events) === undefined) return;
    Sounds.play(Sound.Letter);
    Haptics.land(true);
    // NICE! in the box for a moment, then the next step.
    this.tutorialBox.removeAllChildren();
    const nice = new PixelLabel(0.5, 0.5);
    nice.ink = Palette.green;
    nice.text = 'NICE!';
    const back = SpriteNode.rect(new PixelColor(0, 153), nice.width + 8, nice.height + 3);
    back.z = -1.0;
    this.tutorialBox.addChild(back);
    this.tutorialBox.addChild(nice);
    this.tutorialBox.run(Action.sequence(Action.wait(0.8), Action.run(() => this.showTutorialStep())));
  }

  /** The step to do now, in a box under the score; or, once they're all done, the way out. */
  private showTutorialStep(): void {
    this.tutorialBox.removeAllChildren();
    const tutorial = this.tutorial;
    if (!tutorial) return;
    const step = tutorial.current;
    if (step === undefined) {
      this.isOnBreak = true;
      this.stopGrindFeedback();
      const buttons = [
        new OverlayButton('PLAY', new PixelColor(0x00a844), () => this.router?.play(Level.downtown, City.portland)),
        new OverlayButton('MENU', new PixelColor(0x24308c), () => this.leave()),
      ];
      // Web: no tip jar on the web.
      if (Store.tipsOnSale) {
        buttons.push(
          new OverlayButton('TIP JAR', MenuScene.tipColor, () =>
            this.router?.showMenu(MenuScene.Page.Tips(MenuScene.Page.Title)),
          ),
        );
      }
      this.showOverlay(
        "YOU'RE READY!",
        [
          [
            new OverlayLine('NOW GO SKATE PORTLAND', Palette.white),
            new OverlayLine('FIND THE LETTERS', Palette.lightGrey),
            new OverlayLine('AND DO THE GOALS', Palette.lightGrey),
          ],
        ],
        buttons,
      );
      return;
    }
    // One line, clear of the skater: the step number in grey, then what to do.
    const runs: TextRun[] = [
      [`${tutorial.index + 1}/${Tutorial.steps.length} `, Palette.lightGrey],
      [this.words(step.text), Palette.yellow],
    ];
    const text = new SpriteNode(TextTextures.texture(runs));
    const back = SpriteNode.rect(new PixelColor(0, 153), text.width + 8, text.height + 3);
    back.z = -1.0;
    this.tutorialBox.addChild(back);
    this.tutorialBox.addChild(text);
  }

  // Goals

  private trackGoals(events: readonly RunEvent[], dt: number): void {
    for (const goal of this.goalTracker.update(this.skateRun, events, dt)) {
      this.progress.complete(goal, this.level);
      this.goalsThisRun.add(goal.id);
      Sounds.play(Sound.Goal);
      Haptics.land(true);
      this.showBanner(goal.text, 'GOAL!', Palette.yellow);
    }
  }

  /** A banner across the top of the street for a moment: a goal done, or a gap. */
  private showBanner(text: string, title: string, color: PixelColor): void {
    const stack = this.banners.children.filter((it) => it.name === 'banner').length;
    const banner = new Node();
    banner.name = 'banner';
    const safe = this.safeFrame.offsetBy(-this.size.width / 2, -this.size.height / 2);
    const y = rounded(safe.maxY - 34 - stack * 11);
    const label = new PixelLabel(0.5, 0.5);
    label.ink = color;
    label.text = `${title} ${text}`;
    const back = SpriteNode.rect(new PixelColor(0, 140), label.width + 8, label.height + 3);
    back.z = -1.0;
    banner.addChild(back);
    banner.addChild(label);
    banner.position(0.0, y + 6);
    banner.alpha = 0.0;
    this.banners.addChild(banner);
    banner.run(
      Action.sequence(
        Action.group(Action.fadeIn(0.12), Action.moveBy(0.0, -6.0, 0.12)),
        Action.wait(1.4),
        Action.fadeOut(0.3),
        Action.removeFromParent(),
      ),
    );
  }

  // Big moments

  private slowMotion(seconds: number, scale = 0.35): void {
    if (!slowMotionOn) return;
    this.timeScale = scale;
    this.slowMoLeft = Math.max(this.slowMoLeft, seconds);
  }

  /** SICK!, GNARLY! and so on, once each as a combo grows. */
  private checkCallout(total: number): void {
    let tier = -1;
    callouts.forEach((callout, index) => {
      if (total >= callout[0]) tier = index;
    });
    if (tier < 0 || tier + 1 <= this.announcedTier) return;
    this.announcedTier = tier + 1;
    const label = new PixelLabel(0.5, 0.5);
    label.ink = [Palette.yellow, Palette.orange, new PixelColor(0xf878b8), Palette.white][Math.min(tier, 3)]!;
    label.text = callouts[tier]![1];
    label.setScale(2.0);
    label.position(0.0, 6.0);
    this.banners.addChild(label);
    label.run(
      Action.sequence(Action.moveBy(0.0, 4.0, 0.15), Action.wait(0.6), Action.fadeOut(0.3), Action.removeFromParent()),
    );
    Haptics.land(true);
    this.slowMotion(0.45);
  }

  /** The last letter of the city: the name hops in, letter by letter, and the reward shows. */
  private celebrateCity(): void {
    const name = this.city.name.replace(/ /g, '');
    const width = PixelFont.width(name) * 2;
    let x = -rounded(width / 2);
    const colors = [Palette.yellow, Palette.orange, new PixelColor(0xf878b8), Palette.white];
    [...name].forEach((letter, index) => {
      const label = new PixelLabel(0.0, 0.5);
      label.ink = colors[index % colors.length]!;
      label.text = letter;
      label.setScale(2.0);
      label.position(x, 4.0);
      label.alpha = 0.0;
      this.banners.addChild(label);
      let flash = 0;
      label.run(
        Action.sequence(
          Action.wait(0.1 * index),
          Action.group(Action.fadeIn(0.05), Action.sequence(Action.moveBy(0.0, 8.0, 0.1), Action.moveBy(0.0, -8.0, 0.12))),
          Action.repeat(
            Action.sequence(
              Action.wait(0.1),
              Action.run(() => {
                flash += 1;
                label.ink = colors[(index + flash) % colors.length]!;
              }),
            ),
            16,
          ),
          Action.fadeOut(0.3),
          Action.removeFromParent(),
        ),
      );
      x += (PixelFont.width(letter) + PixelFont.gap) * 2;
    });
    const reward = new PixelLabel(0.5, 0.5);
    reward.ink = Palette.white;
    reward.text = `${this.city.name} SPELLED! PDX BOARD`;
    reward.position(0.0, -14.0);
    reward.alpha = 0.0;
    this.banners.addChild(reward);
    reward.run(
      Action.sequence(Action.wait(0.9), Action.fadeIn(0.1), Action.wait(1.6), Action.fadeOut(0.3), Action.removeFromParent()),
    );
    for (let index = 0; index < 24; index++) this.spark(this.skater.z + 6);
    Sounds.play(Sound.Finish);
    Haptics.finish();
    this.slowMotion(0.8, 0.4);
  }

  // Reacting

  private react(events: readonly RunEvent[]): void {
    for (const event of events) {
      switch (event.kind) {
        case 'ollie':
          Sounds.play(Sound.Pop);
          Haptics.pop(event.charged);
          break;
        case 'popOff':
          Sounds.play(Sound.Pop);
          Haptics.pop(false);
          break;
        case 'launched':
          Sounds.play(Sound.Launch);
          Haptics.pop(true);
          break;
        case 'trickStarted':
          switch (event.trick) {
            case Trick.Kickflip:
            case Trick.Heelflip:
              Sounds.play(Sound.Flip);
              break;
            case Trick.ShoveIt:
            case Trick.ThreeSixtyFlip:
              Sounds.play(Sound.Spin);
              break;
            case Trick.Grab:
              Sounds.play(Sound.Grab);
              break;
            default:
              Sounds.play(Sound.Trick);
          }
          break;
        case 'grindStarted':
          this.startGrindFeedback();
          break;
        case 'grindSwitched':
          Haptics.tick();
          Sounds.play(Sound.Lock);
          this.playGrindLoop();
          break;
        case 'grindEnded':
          this.stopGrindFeedback();
          break;
        case 'landed':
          Sounds.play(event.perfect ? Sound.Perfect : Sound.Land);
          Haptics.land(event.perfect);
          if (event.perfect) this.popup('PERFECT!', Palette.yellow, 8.0);
          this.checkCallout(this.skateRun.combo.total);
          break;
        case 'landedTrick':
          break;
        case 'banked':
          this.checkCallout(event.points);
          this.announcedTier = 0;
          if (event.points > toInt(Trick.Ollie.basePoints)) {
            Sounds.play(Sound.Bank);
            this.popup(`+${event.points}`, Palette.white, 0.0);
          }
          break;
        case 'gapDone':
          Sounds.play(Sound.Gap);
          Haptics.land(true);
          this.showBanner(`+${event.points}`, event.name, Palette.orange);
          break;
        case 'bail':
          Sounds.play(event.reason === BailReason.Fell ? Sound.Fall : Sound.Bail);
          Haptics.bail();
          this.shakeLeft = 0.3;
          this.announcedTier = 0;
          this.popup(event.reason === BailReason.Fell ? 'MANHOLE!' : 'BAIL', Palette.orange, 0.0);
          break;
        case 'laneSwitch':
          Sounds.play(Sound.Lane);
          Haptics.tick();
          break;
        case 'cleared':
          Sounds.play(Sound.Clear);
          this.popup(`${event.style.displayName} +${event.points}`, Palette.yellow, 16.0);
          break;
        case 'letter': {
          Sounds.play(Sound.Letter);
          Haptics.land(true);
          const isNew = this.progress.collect(event.index, this.city);
          this.popup(isNew ? `${event.letter}!` : `${event.letter}`, Palette.yellow, 8.0);
          this.letterNodes.get(event.index)?.removeFromParent();
          this.letterNodes.delete(event.index);
          this.updateLettersLabel();
          if (isNew && !this.cityWasComplete && !this.cityCompletedThisRun && this.progress.isComplete(this.city)) {
            this.cityCompletedThisRun = true;
            this.celebrateCity();
          }
          break;
        }
        case 'finished':
          this.stopGrindFeedback();
          Sounds.play(Sound.Finish);
          Haptics.finish();
          this.showResults(event.score);
          break;
      }
    }
  }

  private popup(text: string, color: PixelColor, rise: number): void {
    const label = new PixelLabel(0.5, 0.0);
    label.ink = color;
    label.text = text;
    label.z = 60.0;
    label.position(this.skater.x, rounded(this.skater.y + 26 + rise));
    this.world.addChild(label);
    label.run(
      Action.sequence(
        Action.group(Action.moveBy(0.0, 10.0, 0.7), Action.sequence(Action.wait(0.4), Action.fadeOut(0.3))),
        Action.removeFromParent(),
      ),
    );
  }

  // Drawing

  private laneZ(lane: number): number {
    return 10 * (toInt(rounded(lane)) + 1);
  }

  private render(dt = 0.0): void {
    const run = this.skateRun;
    const size = this.size;
    const baseline = StreetArt.baseline(run.drawnLane);
    const z = this.laneZ(run.drawnLane);

    // Camera: the skater sits 30% in from the left, so you can see what's coming,
    // and the camera rises when a big jump would take their head off the top.
    const cameraLeft = rounded(run.x - size.width * this.cameraAnchor);
    const skaterTop = baseline + run.height + 26;
    const wantedLift = Math.max(0.0, skaterTop - size.height);
    this.cameraLift += (wantedLift - this.cameraLift) * Math.min(1.0, dt * 12);
    this.cam.position(cameraLeft + size.width / 2, size.height / 2 + rounded(this.cameraLift));
    if (this.shakeLeft > 0) {
      // A bail rattles the screen for a moment, settling as it goes.
      const amount = this.shakeLeft > 0.15 ? 2 : 1;
      this.cam.x += randomInt(-amount, amount + 1);
      this.cam.y += randomInt(-amount, amount + 1);
    }
    for (const strip of this.strips) strip.update(cameraLeft);

    // Moving things, and their walk cycles.
    const frame = toInt(run.time * 6) % 2;
    this.level.features.forEach((feature, index) => {
      if (!feature.isMoving) return;
      const [node, art] = this.featureNodes[index]!;
      const [featureLook, frames] = art;
      const x = run.position(index) + featureLook.offsetX;
      node.x = rounded(x);
      if (frames.length > 1 && x !== feature.x + featureLook.offsetX) node.texture = frames[frame];
    });

    this.skater.position(rounded(run.x), rounded(baseline + run.height));
    this.skater.z = z + 5;
    this.shadow.position(rounded(run.x), rounded(baseline));
    this.shadow.z = z - 0.5;

    this.renderSkater();
    if (run.state.kind === 'grinding' && this.sparkTimer > 0.04) {
      this.sparkTimer = 0.0;
      this.spark(z + 6);
    }
    this.renderHud();
  }

  private renderSkater(): void {
    const run = this.skateRun;
    const look = this.look;
    const board = this.board;
    const body = this.body;
    board.xScale = 1.0;
    board.position(0.0, 0.0);
    board.anchor(0.5, 0.0);
    board.z = 0.0;
    const trick = run.airTrick?.trick;
    const spinning = trick === Trick.ShoveIt || trick === Trick.ThreeSixtyFlip;
    if (!spinning) this.lastSpinStep = undefined;
    board.show(look.boardSide);
    body.position(0.0, 3.0);

    const state = run.state;
    switch (state.kind) {
      case 'rolling':
        body.show(look.roll);
        break;
      case 'airborne': {
        const airTrick = run.airTrick;
        if (airTrick !== undefined) {
          body.show(airTrick.trick === Trick.Grab ? look.grab : look.air);
          this.animateBoard(airTrick);
        } else {
          body.show(look.air);
        }
        break;
      }
      case 'grinding':
        if (state.trick === Trick.Boardslide) {
          // The board turned across the rail, its deck sitting on it and the near
          // wheels hanging down in front; arms out, wobbling to keep balance.
          body.show(look.slide[toInt(run.time * 4) % look.slide.length]);
          board.show(look.boardEndOn);
          board.position(0.0, -2.0);
          body.position(0.0, 2.0);
        } else {
          body.show(look.crouch);
        }
        break;
      case 'bailed':
        body.show(look.bail);
        body.position(-4.0, 0.0);
        board.show(look.boardWheelsUp);
        board.position(16.0, 0.0);
        break;
    }
  }

  private animateBoard(trick: AirTrick): void {
    const look = this.look;
    const progress = trick.progress;
    const kickflip = [look.boardSide, look.boardUnderside, look.boardWheelsUp, look.boardGrip];
    const heelflip = [look.boardSide, look.boardGrip, look.boardWheelsUp, look.boardUnderside];
    const frame = Math.min(3, toInt(progress * 4));
    switch (trick.trick) {
      case Trick.Kickflip:
        this.board.show(kickflip[frame]);
        break;
      case Trick.Heelflip:
        this.board.show(heelflip[frame]);
        break;
      case Trick.ShoveIt:
        // Half a turn, flat, grip tape up.
        this.spinBoard(toInt(rounded(progress * idiv(spinSteps, 2))), false, progress);
        return;
      case Trick.ThreeSixtyFlip:
        // A full turn, flipping over on the way: graphic and wheels up in the middle.
        this.spinBoard(toInt(rounded(progress * spinSteps)), frame === 1 || frame === 2, progress);
        return;
      default:
        return;
    }
    // The board floats up off the feet while it turns.
    this.board.position(0.0, rounded(4 * Math.sin(progress * Math.PI)));
  }

  /** The board spinning flat, out in front of the feet, leaving a fading trail behind. */
  private spinBoard(step: number, graphicUp: boolean, progress: number): void {
    const look = this.look;
    const board = this.board;
    const index = step % spinSteps;
    // Side-on at the start and end, so it leaves and comes back to the feet cleanly.
    // Centered just under the shoes, with the knees tucked up a little to make room.
    this.body.position(0.0, 3 + rounded(3 * Math.sin(progress * Math.PI)));
    board.z = 1.0;
    if (index === 0 || (!graphicUp && index === idiv(spinSteps, 2))) {
      board.show(look.boardSide);
    } else {
      board.show(graphicUp ? look.spinGraphicUp[index] : look.spinGripUp[index]);
      board.anchor(0.5, 0.5);
      board.position(0.0, 1.0);
    }
    const boardTexture = board.texture;
    if (index !== this.lastSpinStep && boardTexture !== undefined) {
      this.lastSpinStep = index;
      const ghost = new SpriteNode(boardTexture);
      ghost.anchor(board.anchorX, board.anchorY);
      ghost.alpha = 0.45;
      ghost.position(this.skater.x + board.x, this.skater.y + board.y);
      ghost.z = this.skater.z - 0.5;
      this.world.addChild(ghost);
      ghost.run(Action.sequence(Action.fadeOut(0.12), Action.removeFromParent()));
    }
  }

  private spark(z: number): void {
    const colors = [Palette.yellow, Palette.white, Palette.orange];
    const dot = SpriteNode.rect(randomItem(colors), 1.0, 1.0);
    dot.anchor(0.0, 0.0);
    dot.z = z;
    dot.position(this.skater.x - randomInt(2, 7), this.skater.y);
    this.world.addChild(dot);
    dot.run(
      Action.sequence(
        Action.group(Action.moveBy(-randomDouble(6.0, 14.0), randomDouble(1.0, 6.0), 0.2), Action.fadeOut(0.2)),
        Action.removeFromParent(),
      ),
    );
  }

  private renderHud(): void {
    const run = this.skateRun;
    this.scoreLabel.text = `SCORE ${run.score}`;
    const best = this.progress.bestScore(this.level);
    this.bestLabel.text = best > 0 ? `BEST ${best}` : '';
    this.placeBestLabel();
    // The combo, or on the tutorial spot a hint when there's no combo going.
    this.comboLabel.text = run.combo.isEmpty ? this.hint() : run.combo.text(2);
    this.multiplierLabel.text = run.combo.multiplier > 1 ? `X${run.combo.multiplier}  ${run.combo.total}` : '';
    const left = run.comboLinkLeft;
    if (left !== undefined) {
      this.comboMeter.isHidden = false;
      this.comboMeter.position(this.comboMeterX, this.comboMeterY);
      this.comboMeter.size(Math.max(1.0, rounded(comboMeterWidth * (left / Tuning.comboLinkTime))), 2.0);
      this.comboMeter.color = left < 0.4 ? Palette.orange : Palette.yellow;
    } else {
      this.comboMeter.isHidden = true;
    }
  }

  /** BEST sits on the score's line, just after the score. */
  private placeBestLabel(): void {
    this.bestLabel.position(this.scoreLabel.x + this.scoreLabel.width + 8, this.scoreLabel.y);
  }

  /** First-run help, shown along the start of the tutorial spot. */
  private hint(): string {
    if (!this.level.showsHints) return '';
    const x = this.skateRun.x;
    let text: string;
    if (x < 330) text = 'TAP TO OLLIE. HOLD: HIGHER';
    else if (x < 640) text = 'SWIPE UP/DOWN: LANES';
    else if (x < 950) text = 'SWIPE SIDEWAYS: KICKFLIP';
    else if (x < 1250) text = 'TAP IN THE AIR: GRAB';
    else if (x < 1550) text = 'AIR SWIPE UP/DOWN: SPINS';
    else if (x < 1800) text = 'TRICK AGAIN SOON: COMBO';
    else text = '';
    // Web: keyboard words when playing with the keys.
    return this.words(text);
  }

  // Debug

  /** The fireworks, on an empty results screen, for checking how they look
   *  (Android: `--ez fireworks true` on a debug build). Saves nothing. */
  showFireworksForTesting(): void {
    this.celebrateAllGoals(() => {
      this.showOverlay(`ALL ${this.city.name} GOALS!`, [this.goalLines(false)], []);
      this.fireworks();
    });
  }
}
