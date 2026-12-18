//
//  MenuScene.ts
//
//  The title screen, city picker, spot list, skater builder, full game screen
//  and tip jar, all in one scene that swaps pages. Ported from
//  android/.../game/MenuScene.kt (itself from skate/UI/Menus.swift).
//
//  Web: there are no payments on the web, so while `Store.tipsOnSale` is false
//  every TIP JAR button is left out (the tip jar page is still here, for the
//  debug switch). The menus also work with the keyboard: see PixelScene.
//

import { FeatureArt } from '../art/ObstacleArt';
import { Palette, PixelCanvas, PixelColor, type TextRun } from '../art/PixelArt';
import { StreetArt, ThemeArt } from '../art/ThemeArt';
import { UIArt } from '../art/UIArt';
import { Haptics } from '../haptics/Haptics';
import { ColorChoice, Outfit, SkaterKind } from '../rules/Characters';
import { City } from '../rules/Cities';
import { Lane, Level, Theme } from '../rules/Level';
import { PixelFont } from '../rules/PixelFont';
import { Rect, type Size } from '../rules/PixelLayout';
import type { Progress } from '../rules/Progress';
import { idiv, rounded, toInt } from '../rules/SwiftMath';
import { Music } from '../sound/Music';
import { Sound, Sounds } from '../sound/Sounds';
import { PurchaseOutcome, Store, type StoreProduct } from '../store/Store';
import { ParallaxStrip, PixelButton, PixelLabel, PixelScene, TextTextures } from './PixelScene';
import { Node, SpriteNode, texture, type Touch } from './Scene';
import { SkaterLook } from './SkaterLook';

/** The menu's pages (Kotlin: `MenuScene.Page`, a sealed interface). */
export type Page =
  | { readonly kind: 'title' }
  | { readonly kind: 'cities' }
  | { readonly kind: 'spots'; readonly city: City }
  | { readonly kind: 'builder' }
  /** The full game: coming soon, with a link to the tip jar. */
  | { readonly kind: 'fullGame' }
  /** The tip jar, and the page its BACK button returns to. */
  | { readonly kind: 'tips'; readonly back: Page };

export const Page = {
  Title: Object.freeze({ kind: 'title' }) as Page,
  Cities: Object.freeze({ kind: 'cities' }) as Page,
  Spots: (city: City): Page => ({ kind: 'spots', city }),
  Builder: Object.freeze({ kind: 'builder' }) as Page,
  FullGame: Object.freeze({ kind: 'fullGame' }) as Page,
  Tips: (back: Page): Page => ({ kind: 'tips', back }),
};

/** Web: whether to show keyboard hints (a mouse or trackpad, not a finger, is the main pointer). */
function showsKeyHints(): boolean {
  return typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches;
}

export class MenuScene extends PixelScene {
  static readonly Page = Page;

  /** The tip jar's color: loud on purpose. */
  static readonly tipColor = new PixelColor(0xe8508c);

  /** The three tips, always shown. Prices come from the store once it answers;
   *  until then they show the usual US prices. */
  static readonly tipLabels: readonly (readonly [string, string])[] = [
    ['SMALL', '$0.99'],
    ['GENEROUS', '$2.99'],
    ['BIG', '$4.99'],
  ];

  private readonly progress: Progress;
  private readonly store: Store;

  /** What the tip jar says after a purchase. */
  private tipMessage = '';

  private _page: Page;
  private readonly backdrop = new Node();
  private strips: ParallaxStrip[] = [];
  private readonly content = new Node();
  private readonly buttons: PixelButton[] = [];
  private scroll = 0.0;
  private lastUpdate: number | undefined = undefined;
  private touchStart: [number, number] | undefined = undefined;

  /** Which city the city picker is showing. */
  private cityIndex = 0;

  // Web: the keyboard. The button Space or Enter presses with nothing focused,
  // and where the focus goes on a new page; and the page last built.
  private primaryButton?: PixelButton;
  private builtPage?: Page;

  constructor(size: Size, page: Page, progress: Progress, store: Store) {
    super(size);
    this._page = page;
    this.progress = progress;
    this.store = store;
    if (page.kind === 'spots') {
      const index = City.all.indexOf(page.city);
      if (index >= 0) this.cityIndex = index;
    }
  }

  get page(): Page {
    return this._page;
  }

  protected override didMove(): void {
    const look = ThemeArt.look(Theme.Skidmore);
    this.backgroundColor = look.sky;
    this.addChild(this.backdrop);
    const groundTop = StreetArt.groundTop;
    this.strips = [
      ...look.layers.map(
        (layer, index) => new ParallaxStrip(texture(layer.canvas), layer.factor, groundTop + layer.lift, -30 + index * 10),
      ),
      new ParallaxStrip(texture(look.ground), 1.0, 0.0, -5.0),
      ...this.skidmorePlaza(),
    ];
    for (const strip of this.strips) this.backdrop.addChild(strip.node);
    this.content.z = 50.0;
    this.addChild(this.content);
    this.layoutScene();
  }

  /** Skidmore Fountain going by on the back of the plaza, and the MAX tracks along the front. */
  private skidmorePlaza(): ParallaxStrip[] {
    const fountain = FeatureArt.fountain(64);
    const spaced = new PixelCanvas(300, fountain.height);
    spaced.draw(fountain, 0, 0);
    const tracks = FeatureArt.tracks(60);
    return [
      new ParallaxStrip(texture(tracks), 1.0, StreetArt.baseline(Lane.Front.raw), -4.0),
      new ParallaxStrip(texture(spaced), 1.0, StreetArt.baseline(Lane.Back.raw), -3.0),
    ];
  }

  override update(currentTime: number): void {
    const dt = Math.min(0.1, currentTime - (this.lastUpdate ?? currentTime));
    this.lastUpdate = currentTime;
    // The street drifts by behind the menus.
    this.scroll += dt * 24;
    this.backdrop.x = -rounded(this.scroll);
    for (const strip of this.strips) strip.update(rounded(this.scroll));
  }

  show(page: Page): void {
    this._page = page;
    this.layoutScene();
    if (page.kind === 'tips' && this.store.state.tips.length === 0) this.store.refresh();
  }

  override layoutScene(): void {
    if (!this.isShowing) return;
    // Web: where the keyboard focus was, so it can be put back after the rebuild.
    const focusCenter = this.focusCenter();
    const pageChanged = this.builtPage !== this.page;
    this.builtPage = this.page;
    this.primaryButton = undefined;

    for (const strip of this.strips) strip.layout(this.size.width + 64);
    this.content.removeAllChildren();
    this.buttons.length = 0;
    const page = this.page;
    switch (page.kind) {
      case 'title':
        this.buildTitle();
        break;
      case 'cities':
        this.buildCities();
        break;
      case 'spots':
        this.buildSpots(page.city);
        break;
      case 'builder':
        this.buildBuilder();
        break;
      case 'fullGame':
        this.buildFullGame();
        break;
      case 'tips':
        this.buildTips(page.back);
        break;
    }

    // Web: on a new page the focus starts on its main button; on the same page it
    // stays on the button nearest where it was.
    this.restoreFocus(focusCenter, pageChanged ? this.primaryButton : undefined);
  }

  /** The back button (Escape on the web) goes back a page, as each page's BACK button does. */
  override back(): boolean {
    const page = this.page;
    switch (page.kind) {
      case 'title':
        return false;
      case 'cities':
      case 'builder':
        this.show(Page.Title);
        break;
      case 'spots':
      case 'fullGame':
        this.show(Page.Cities);
        break;
      case 'tips':
        this.show(page.back);
        break;
    }
    return true;
  }

  // Building blocks

  private label(
    text: string,
    x: number,
    y: number,
    options: { anchorX?: number; anchorY?: number; color?: PixelColor; scale?: number } = {},
  ): PixelLabel {
    const label = new PixelLabel(options.anchorX ?? 0.5, options.anchorY ?? 0.5);
    label.ink = options.color ?? Palette.white;
    label.text = text;
    label.setScale(options.scale ?? 1.0);
    label.position(rounded(x), rounded(y));
    this.content.addChild(label);
    return label;
  }

  private button(
    text: string,
    x: number,
    y: number,
    options: { minWidth?: number; color?: PixelColor },
    action: () => void,
  ): PixelButton {
    const button = new PixelButton(text, options.minWidth ?? 0.0, options.color ?? new PixelColor(0x24308c), action);
    button.position(rounded(x), rounded(y));
    this.content.addChild(button);
    this.buttons.push(button);
    return button;
  }

  private panel(rect: Rect): void {
    const panel = new SpriteNode(texture(UIArt.panel(toInt(rect.width), toInt(rect.height))));
    panel.anchor(0.0, 0.0);
    panel.position(rounded(rect.minX), rounded(rect.minY));
    panel.z = -1.0;
    this.content.addChild(panel);
  }

  private skaterPreview(x: number, y: number, scale: number): void {
    const preview = new SpriteNode(new SkaterLook(this.progress.outfit).standing);
    preview.anchor(0.5, 0.0);
    preview.setScale(scale);
    preview.position(rounded(x), rounded(y));
    this.content.addChild(preview);
    const shadow = new SpriteNode(texture(StreetArt.shadow(20)));
    shadow.setScale(scale);
    shadow.position(rounded(x), rounded(y));
    shadow.z = -0.5;
    this.content.addChild(shadow);
  }

  /** The city's letters, found ones in gold and the rest in grey. */
  private letterRuns(city: City): TextRun[] {
    const found = this.progress.letters(city);
    return city.letters.map(
      (letter, index): TextRun => [String(letter), found.has(index) ? Palette.yellow : new PixelColor(0x9c9c9c)],
    );
  }

  private runsLabel(runs: readonly TextRun[], x: number, y: number, anchorX: number, anchorY: number): void {
    const node = new SpriteNode(TextTextures.texture(runs));
    node.anchor(anchorX, anchorY);
    node.position(rounded(x), rounded(y));
    this.content.addChild(node);
  }

  // Pages

  private buildTitle(): void {
    const safe = this.safeFrame;
    // The skater on the left; the name and buttons in a column on the right.
    this.skaterPreview(safe.minX + safe.width * 0.25, StreetArt.baseline(1.0), 2.0);
    const buttonX = safe.minX + safe.width * 0.68;
    this.label('SKATE', buttonX, safe.maxY - 10, { color: Palette.yellow, scale: 2.0 });
    this.label('TUESDAY GAMES', buttonX, safe.maxY - 25, { color: Palette.white });
    this.primaryButton = this.button('PLAY', buttonX, 58.0, { minWidth: 64.0, color: new PixelColor(0x00a844) }, () =>
      this.show(Page.Cities),
    );
    // Web: with no tip jar, the buttons under PLAY move up into its place.
    let rowY = 42.0;
    if (Store.tipsOnSale) {
      // The tip jar, right under PLAY, with a jar of coins beside it.
      this.button('TIP JAR', buttonX, 42.0, { minWidth: 64.0, color: MenuScene.tipColor }, () => this.openTips(Page.Title));
      const jar = new SpriteNode(texture(UIArt.tipJar()));
      jar.anchor(1.0, 0.5);
      jar.position(rounded(buttonX - 36), 42.0);
      this.content.addChild(jar);
      rowY = 26.0;
    }
    this.button('TUTORIAL', buttonX, rowY, { minWidth: 64.0 }, () => this.router?.play(Level.tutorial, City.portland));
    this.button('SKATER', buttonX, rowY - 16, { minWidth: 64.0 }, () => this.show(Page.Builder));
    this.addAudioToggles(safe.minX + 9, safe.maxY - 8);
    // Web: on a computer, the keys, along the bottom where the last button was.
    if (!Store.tipsOnSale && showsKeyHints()) {
      this.label('SPACE: OLLIE  ARROWS: SWIPE', safe.midX, 10.0, { color: new PixelColor(0x9c9c9c) });
    }
  }

  /** Music and sound on/off, side by side, starting at (x, y) (the first one's center). */
  private addAudioToggles(x: number, y: number): void {
    [true, false].forEach((isMusic, index) => {
      const on = isMusic ? Music.isOn : !Sounds.isMuted;
      const icon = isMusic ? UIArt.musicIcon(on) : UIArt.soundIcon(on);
      const toggle = PixelButton.icon(texture(icon), undefined, () => {
        if (isMusic) Music.isOn = !Music.isOn;
        else Sounds.isMuted = !Sounds.isMuted;
        this.layoutScene();
      });
      toggle.position(rounded(x + index * 16), rounded(y));
      this.content.addChild(toggle);
      this.buttons.push(toggle);
    });
  }

  private buildCities(): void {
    const safe = this.safeFrame;
    const city = City.all[this.cityIndex]!;
    this.panel(new Rect(safe.minX, safe.minY + 2, safe.width, safe.height - 2));
    this.label('CHOOSE A CITY', safe.midX, safe.maxY - 8);
    this.label(`${this.cityIndex + 1}/${City.all.length}`, safe.maxX - 4, safe.maxY - 8, {
      anchorX: 1.0,
      color: new PixelColor(0x9c9c9c),
    });

    // As big as fits between the arrows, up to double size.
    const nameWidth = PixelFont.width(city.name);
    const nameScale = PixelFont.fittingScale(nameWidth, safe.width - 44, 2.0, this.screenPixelsPerPixel);
    // Line the left edge up with a screen pixel, so every letter stays sharp.
    const nameLeft = this.snapToScreen(safe.midX - (nameWidth * nameScale) / 2);
    const name = this.label(city.name, 0.0, 0.0, {
      anchorX: 0.0,
      color: city.isOpen ? Palette.white : new PixelColor(0x9c9c9c),
      scale: nameScale,
    });
    name.position(nameLeft, safe.midY + 10);
    this.button('<', safe.minX + 12, safe.midY + 10, {}, () => this.changeCity(-1));
    this.button('>', safe.maxX - 12, safe.midY + 10, {}, () => this.changeCity(1));

    if (city.isOpen) {
      this.runsLabel(this.letterRuns(city), safe.midX, safe.midY - 6, 0.5, 0.5);
      this.label('FREE', safe.midX, safe.midY - 17, { color: Palette.green });
      this.primaryButton = this.button('GO', safe.maxX - 26, safe.minY + 12, { minWidth: 40.0, color: new PixelColor(0x00a844) }, () =>
        this.show(Page.Spots(city)),
      );
    } else {
      // Locked: part of the full game, which isn't out yet.
      const lock = new SpriteNode(texture(UIArt.padlock()));
      lock.anchor(1.0, 0.5);
      const comingWidth = PixelFont.width('COMING SOON');
      lock.position(rounded(safe.midX - comingWidth / 2 - 4), safe.midY - 8);
      this.content.addChild(lock);
      this.label('COMING SOON', safe.midX, safe.midY - 8, { color: Palette.yellow });
      this.label('IN THE FULL GAME', safe.midX, safe.midY - 19, { color: new PixelColor(0x9c9c9c) });
      this.primaryButton = this.button(
        'FULL GAME',
        safe.maxX - 34,
        safe.minY + 12,
        { minWidth: 56.0, color: new PixelColor(0x8c38c8) },
        () => this.show(Page.FullGame),
      );
    }
    this.button('BACK', safe.minX + 20, safe.minY + 12, {}, () => this.show(Page.Title));
    // Web: no tip jar on the web.
    if (Store.tipsOnSale) {
      this.button('TIP JAR', rounded(safe.midX - 6), safe.minY + 12, { minWidth: 44.0, color: MenuScene.tipColor }, () =>
        this.openTips(Page.Cities),
      );
    }
  }

  // Full game and tips

  private buildFullGame(): void {
    const safe = this.safeFrame;
    this.panel(new Rect(safe.minX, safe.minY + 2, safe.width, safe.height - 2));
    this.label('FULL GAME', safe.midX, safe.maxY - 8, { color: Palette.yellow });
    const lines: readonly (readonly [string, PixelColor])[] = [
      ['8 MORE CITIES TO SKATE:', Palette.white],
      ['SAN FRANCISCO, LOS ANGELES,', new PixelColor(0xbcbcbc)],
      ['NEW YORK, FRESNO, SACRAMENTO,', new PixelColor(0xbcbcbc)],
      ['AUSTIN, SEATTLE AND ASTORIA', new PixelColor(0xbcbcbc)],
    ];
    lines.forEach((line, index) => this.label(line[0], safe.midX, safe.maxY - 22 - index * 10, { color: line[1] }));
    const state = this.store.state;
    const fullGame = state.fullGame;
    if (Store.fullGameOnSale && fullGame !== undefined && !state.isUnlocked) {
      this.primaryButton = this.button(
        `BUY ${fullGame.price}`,
        safe.midX,
        safe.minY + 30,
        { minWidth: 64.0, color: new PixelColor(0x00a844) },
        () => this.buy(fullGame),
      );
    } else if (state.isUnlocked) {
      this.label('YOU HAVE IT. THANK YOU!', safe.midX, safe.minY + 30, { color: Palette.green });
    } else {
      this.label(`COMING SOON FOR ${Store.fullGamePrice}`, safe.midX, safe.minY + 30, { color: Palette.yellow });
    }
    const back = this.button('BACK', safe.minX + 20, safe.minY + 12, {}, () => this.show(Page.Cities));
    this.primaryButton ??= back;
    // Web: no tip jar on the web.
    if (Store.tipsOnSale) {
      this.button('TIP JAR', safe.maxX - 30, safe.minY + 12, { minWidth: 48.0, color: MenuScene.tipColor }, () =>
        this.openTips(Page.FullGame),
      );
    }
  }

  private openTips(page: Page): void {
    this.tipMessage = '';
    this.show(Page.Tips(page));
  }

  private buildTips(back: Page): void {
    const safe = this.safeFrame;
    this.panel(new Rect(safe.minX, safe.minY + 2, safe.width, safe.height - 2));
    this.label('TIP JAR', safe.midX, safe.maxY - 8, { color: Palette.yellow });
    this.label('TIPS ARE OPTIONAL AND', safe.midX, safe.maxY - 22, { color: new PixelColor(0xbcbcbc) });
    this.label("DON'T UNLOCK ANYTHING.", safe.midX, safe.maxY - 32, { color: new PixelColor(0xbcbcbc) });
    const state = this.store.state;
    const products = state.tips;
    const rowY = safe.midY - 4;
    const spacing = Math.min(64.0, (safe.width - 20) / 3);
    MenuScene.tipLabels.forEach((tip, index) => {
      const x = safe.midX + (index - 1) * spacing;
      const product = products[index];
      this.button(product?.price ?? tip[1], x, rowY, { minWidth: 48.0, color: MenuScene.tipColor }, () => {
        if (product !== undefined) {
          this.buy(product);
        } else {
          this.tipMessage = this.store.state.hasLoaded ? "TIPS AREN'T SET UP YET" : 'ONE MOMENT...';
          this.layoutScene();
        }
      });
      this.label(tip[0], x, rowY - 13, { color: new PixelColor(0x9c9c9c) });
    });
    if (this.tipMessage.length > 0) this.label(this.tipMessage, safe.midX, safe.minY + 28, { color: Palette.yellow });
    const jar = new SpriteNode(texture(UIArt.tipJar()));
    jar.position(rounded(safe.midX - 34), rounded(safe.maxY - 8));
    this.content.addChild(jar);
    this.primaryButton = this.button('BACK', safe.minX + 20, safe.minY + 12, {}, () => this.show(back));
  }

  private buy(product: StoreProduct): void {
    // Web: no payment sheet to show over, so no host.
    this.store.buy(product, (outcome) => {
      switch (outcome) {
        case PurchaseOutcome.Success:
          this.tipMessage = product.id === Store.fullGameID ? '' : 'THANK YOU!';
          break;
        case PurchaseOutcome.Pending:
          this.tipMessage = 'WAITING FOR APPROVAL';
          break;
        case PurchaseOutcome.Cancelled:
          this.tipMessage = '';
          break;
        case PurchaseOutcome.Failed:
          this.tipMessage = "THAT DIDN'T WORK. TRY AGAIN?";
          break;
      }
      if (outcome === PurchaseOutcome.Success) Sounds.play(Sound.Finish);
      this.layoutScene();
    });
  }

  private changeCity(step: number): void {
    this.cityIndex = (this.cityIndex + step + City.all.length) % City.all.length;
    Sounds.play(Sound.Lane);
    Haptics.tick();
    this.layoutScene();
  }

  private buildSpots(city: City): void {
    const safe = this.safeFrame;
    this.panel(new Rect(safe.minX, safe.minY + 2, safe.width, safe.height - 2));
    const headerY = safe.maxY - 8;
    const back = this.button('BACK', safe.minX + 20, headerY, {}, () => this.show(Page.Cities));
    // Web: no tip jar on the web, so the name has the room up to the safe edge on the right.
    let rightEdge = safe.maxX;
    if (Store.tipsOnSale) {
      const tip = this.button('TIP JAR', safe.maxX - 26, headerY, { minWidth: 44.0, color: MenuScene.tipColor }, () =>
        this.openTips(Page.Spots(city)),
      );
      rightEdge = tip.frame.minX;
    }
    // The city's name between the two buttons, smaller if it has to be.
    const roomForName = 2 * Math.min(safe.midX - back.frame.maxX, rightEdge - safe.midX) - 6;
    const nameWidth = PixelFont.width(city.name);
    const nameScale = PixelFont.fittingScale(nameWidth, roomForName, 1.0, this.screenPixelsPerPixel);
    const name = this.label(city.name, 0.0, 0.0, { anchorX: 0.0, color: Palette.yellow, scale: nameScale });
    name.position(this.snapToScreen(safe.midX - (nameWidth * nameScale) / 2), headerY);

    // The list fills the rest of the panel: shrunk to fit if it has to be, with
    // the letters, goal dots and best scores lined up on the right.
    const list = new SpotsList(city, this.progress, (level) => this.router?.play(level, city));
    const area = new Rect(safe.minX + 2, safe.minY + 5, safe.width - 5, safe.maxY - 17 - (safe.minY + 5));
    const scale = Math.min(
      PixelFont.fittingScale(list.naturalWidth, area.width, 1.0, this.screenPixelsPerPixel),
      PixelFont.fittingScale(list.naturalHeight, area.height, 1.0, this.screenPixelsPerPixel),
    );
    list.build(toInt(Math.floor(area.width / scale)));
    list.setScale(scale);
    list.position(this.snapToScreen(area.minX), this.snapToScreen(area.maxY));
    this.content.addChild(list);
    this.buttons.push(...list.buttons);
    // Web: Enter on the spot list plays the first spot.
    this.primaryButton = list.buttons[0] ?? back;
  }

  /** The nearest screen pixel, so anything scaled down still lands sharp. */
  private snapToScreen(value: number): number {
    const step = 1.0 / Math.max(1, this.screenPixelsPerPixel);
    return rounded(value / step) * step;
  }

  private buildBuilder(): void {
    const safe = this.safeFrame;
    const outfit = this.progress.outfit;
    this.panel(new Rect(safe.minX + safe.width * 0.34, safe.minY + 2, safe.width * 0.66, safe.height - 2));
    this.label('YOUR SKATER', safe.minX + safe.width * 0.67, safe.maxY - 8, { color: Palette.yellow });
    this.skaterPreview(safe.minX + safe.width * 0.17, StreetArt.baseline(1.0), 2.0);

    const labelX = safe.minX + safe.width * 0.37;
    const leftArrowX = safe.minX + safe.width * 0.66;
    const rightArrowX = safe.maxX - 8;
    const valueX = (leftArrowX + rightArrowX) / 2;
    const rowHeight = 12.0;

    const rows: readonly Row[] = [
      new Row('SKATER', outfit.kind.displayName, true, (o, step) =>
        o.switchingSkater(Outfit.cycle(o.kind, SkaterKind.entries, step)),
      ),
      new Row(outfit.kind.isDog ? 'BANDANA' : 'SHIRT', outfit.shirt.displayName, true, (o, step) =>
        o.copy({ shirt: Outfit.cycle(o.shirt, ColorChoice.clothes, step) }),
      ),
      new Row('PANTS', outfit.kind.wearsPants ? outfit.pants.displayName : '-', outfit.kind.wearsPants, (o, step) =>
        o.copy({ pants: Outfit.cycle(o.pants, ColorChoice.clothes, step) }),
      ),
      new Row('HAT', outfit.hat?.displayName ?? 'NONE', true, (o, step) =>
        o.copy({ hat: Outfit.cycle(o.hat, Outfit.hatChoices, step) }),
      ),
      new Row('BOARD', outfit.board.displayName, true, (o, step) =>
        o.copy({ board: Outfit.cycle(o.board, ColorChoice.boards(this.progress.hasPDXBoard), step) }),
      ),
    ];
    rows.forEach((row, index) => {
      const y = safe.maxY - 24 - index * rowHeight;
      this.label(row.title, labelX, y, { anchorX: 0.0, color: row.enabled ? Palette.white : new PixelColor(0x7c7c7c) });
      this.label(row.value, valueX, y, { color: row.enabled ? Palette.yellow : new PixelColor(0x7c7c7c) });
      for (const [step, x] of [
        [-1, leftArrowX],
        [1, rightArrowX],
      ] as const) {
        const arrow = this.button(step < 0 ? '<' : '>', x, y, {}, () => {
          this.progress.outfit = row.change(this.progress.outfit, step);
          Sounds.play(Sound.Lane);
          Haptics.tick();
          this.layoutScene();
        });
        arrow.isEnabled = row.enabled;
      }
    });
    this.primaryButton = this.button(
      'DONE',
      safe.minX + safe.width * 0.17,
      safe.minY + 10,
      { minWidth: 44.0, color: new PixelColor(0x00a844) },
      () => this.show(Page.Title),
    );
  }

  // Touches

  override touchBegan(touch: Touch): void {
    this.touchStart = [touch.sceneX, touch.sceneY];
  }

  override touchEnded(touch: Touch): void {
    const start = this.touchStart;
    if (!start) return;
    this.touchStart = undefined;
    const px = touch.sceneX;
    const py = touch.sceneY;
    // Swipe sideways through the cities.
    if (
      this.page.kind === 'cities' &&
      Math.abs(px - start[0]) > 12 &&
      Math.abs(px - start[0]) > Math.abs(py - start[1])
    ) {
      this.changeCity(px < start[0] ? 1 : -1);
      return;
    }
    const button = this.buttons.find((it) => it.hitInScene(start[0], start[1]) && it.hitInScene(px, py));
    if (button) {
      Sounds.play(Sound.Pop);
      Haptics.pop(false);
      button.action();
    }
  }

  override touchCancelled(_touch: Touch): void {
    this.touchStart = undefined;
  }

  // Web: the keyboard

  /** The buttons the arrow keys move between: the page's main one first. */
  protected override focusables(): PixelButton[] {
    const usable = this.buttons.filter((it) => it.isEnabled && !it.isHidden && it.parent !== undefined);
    const primary = this.primaryButton;
    if (primary && usable.includes(primary)) return [primary, ...usable.filter((it) => it !== primary)];
    return usable;
  }
}

class Row {
  constructor(
    readonly title: string,
    readonly value: string,
    readonly enabled: boolean,
    readonly change: (outfit: Outfit, step: number) => Outfit,
  ) {}
}

/** A city's spots, one row each: the spot's button on the left, then its letters,
 *  a dot per goal and the best score, lined up in columns on the right. It's laid
 *  out in whole game pixels from its top-left corner; the menu scales it down to
 *  fit if the screen is short or narrow, so nothing ever overlaps. */
export class SpotsList extends Node {
  static readonly rowPitch = 14;
  static readonly buttonHeight = PixelFont.glyphHeight + 6;
  static readonly nameGap = 6;
  static readonly columnGap = 4;

  readonly buttons: PixelButton[] = [];

  constructor(
    private readonly city: City,
    private readonly progress: Progress,
    private readonly play: (level: Level) => void,
  ) {
    super();
  }

  private get titles(): string[] {
    return this.city.levels.map((level, index) => `${index + 1} ${level.name}`);
  }

  private get nameColumn(): number {
    return this.titles.reduce((most, it) => Math.max(most, PixelFont.width(it) + 8), 0);
  }

  private get lettersColumn(): number {
    return this.city.levels.reduce(
      (most, level) =>
        Math.max(most, PixelFont.width(level.letters.map((it) => String(this.city.letters[it.index])).join(''))),
      0,
    );
  }

  private get dotsColumn(): number {
    const most = this.city.levels.reduce((goals, it) => Math.max(goals, it.goals.length), 0);
    return Math.max(0, most * 3 - 1);
  }

  /** Room for a five-digit score at least, so the columns don't jump about as scores go up. */
  private get scoreColumn(): number {
    return Math.max(
      PixelFont.width('00000'),
      ...this.city.levels.map((it) => PixelFont.width(`${this.progress.bestScore(it)}`)),
    );
  }

  /** The narrowest the list can be with nothing touching. */
  get naturalWidth(): number {
    return (
      this.nameColumn +
      SpotsList.nameGap +
      this.lettersColumn +
      SpotsList.columnGap +
      this.dotsColumn +
      SpotsList.columnGap +
      this.scoreColumn
    );
  }

  get naturalHeight(): number {
    return Math.max(0, this.city.levels.length * SpotsList.rowPitch - 1);
  }

  /** Lay the rows out across `width` game pixels (at least `naturalWidth`); any
   *  extra room goes between the names and the columns. */
  build(width: number): void {
    this.removeAllChildren();
    this.buttons.length = 0;
    const fullWidth = Math.max(width, this.naturalWidth);
    const scoreRight = fullWidth;
    const dotsLeft = scoreRight - this.scoreColumn - SpotsList.columnGap - this.dotsColumn;
    const lettersRight = dotsLeft - SpotsList.columnGap;
    const found = this.progress.letters(this.city);
    const titles = this.titles;
    const buttonHeight = SpotsList.buttonHeight;

    this.city.levels.forEach((level, row) => {
      const boxTop = -row * SpotsList.rowPitch;
      const boxBottom = boxTop - buttonHeight;
      // The text inside a button sits two pixels up from its bottom; the columns match it.
      const textY = boxBottom + 2;

      const title = titles[row]!;
      const button = new PixelButton(title, 0.0, undefined, () => this.play(level));
      const buttonWidth = PixelFont.width(title) + 8;
      // A button's box hangs half its size either side of its position.
      button.position(idiv(buttonWidth, 2), boxBottom + idiv(buttonHeight, 2));
      this.addChild(button);
      this.buttons.push(button);

      const runs = level.letters
        .map((it) => it.index)
        .map((it): TextRun => [String(this.city.letters[it]), found.has(it) ? Palette.yellow : new PixelColor(0x9c9c9c)]);
      if (runs.length > 0) {
        const letters = new SpriteNode(TextTextures.texture(runs));
        letters.anchor(1.0, 0.0);
        letters.position(lettersRight, textY);
        this.addChild(letters);
      }

      // A dot for each goal: yellow once it's done.
      const doneGoals = this.progress.goalsDone(level);
      level.goals.forEach((goal, index) => {
        const dot = SpriteNode.rect(doneGoals.has(goal.id) ? Palette.yellow : new PixelColor(0x5c5c5c), 2.0, 2.0);
        dot.anchor(0.0, 0.0);
        dot.position(dotsLeft + index * 3, boxBottom + 5);
        this.addChild(dot);
      });

      const best = this.progress.bestScore(level);
      if (best > 0) {
        const score = new PixelLabel(1.0, 0.0);
        score.text = `${best}`;
        score.position(scoreRight, textY);
        this.addChild(score);
      }
    });
  }
}
