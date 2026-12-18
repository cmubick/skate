//
//  Store.ts
//
//  In-app purchases, as the game sees them. Ported from android/.../store/Store.kt
//  (itself from skate/UI/Store.swift).
//
//  Web: there are no payments on the web. The game only ever has `NoStore`: the
//  menus leave out the tip jar (`Store.tipsOnSale`), and the full game page says
//  coming soon (`Store.fullGameOnSale`). The types stay so the menus port line for line.
//

/** Something that can be bought, as the store describes it. `price` is already formatted, such as "$2.99". */
export class StoreProduct {
  constructor(
    readonly id: string,
    readonly name: string,
    readonly price: string,
  ) {}
}

export class PurchaseOutcome {
  static readonly Success = new PurchaseOutcome('Success', 0);

  /** Waiting on something outside the app, such as a parent's approval or a cash payment. */
  static readonly Pending = new PurchaseOutcome('Pending', 1);
  static readonly Cancelled = new PurchaseOutcome('Cancelled', 2);
  static readonly Failed = new PurchaseOutcome('Failed', 3);
  static readonly entries: readonly PurchaseOutcome[] = [
    PurchaseOutcome.Success,
    PurchaseOutcome.Pending,
    PurchaseOutcome.Cancelled,
    PurchaseOutcome.Failed,
  ];

  private constructor(
    readonly name: string,
    readonly ordinal: number,
  ) {}
}

/** Everything the screens need to know about the store at one moment. */
export class StoreState {
  /** The full game, once the store has answered and it's on sale. */
  readonly fullGame: StoreProduct | undefined;
  /** Tip products, cheapest first. */
  readonly tips: readonly StoreProduct[];
  /** True once the product list has been requested, whether or not anything came back. */
  readonly hasLoaded: boolean;
  /** Whether the store says the full game is owned. */
  readonly isUnlocked: boolean;
  /** One line describing what the store currently knows, for when the tips don't appear. */
  readonly diagnostics: string;

  constructor(
    options: {
      fullGame?: StoreProduct;
      tips?: readonly StoreProduct[];
      hasLoaded?: boolean;
      isUnlocked?: boolean;
      diagnostics?: string;
    } = {},
  ) {
    this.fullGame = options.fullGame;
    this.tips = options.tips ?? [];
    this.hasLoaded = options.hasLoaded ?? false;
    this.isUnlocked = options.isUnlocked ?? false;
    this.diagnostics = options.diagnostics ?? '';
  }
}

export interface Store {
  readonly state: StoreState;

  /** Called whenever products or the unlock change, so the screen can redraw. */
  onChange: () => void;

  /** Connects to the store, then loads products and what is owned. */
  start(): void;

  /** Asks the store again: a purchase can be made or refunded while the app is in the background. */
  refresh(): void;

  /**
   * Buys a product. `done` is called once.
   * Web: no `host` parameter; there's no payment sheet to show over.
   */
  buy(product: StoreProduct, done: (outcome: PurchaseOutcome) => void): void;
}

export const Store = {
  /** Product identifiers, the same as on the App Store and Google Play. */
  fullGameID: 'skate.fullgame',
  tipIDs: ['skate.tip.small', 'skate.tip.medium', 'skate.tip.large'] as readonly string[],

  /** Off until the other cities are ready. While off, the full game is never loaded or sold. */
  fullGameOnSale: false as boolean,

  /** Web: there are no payments on the web, so no tip jar: every TIP JAR button,
   *  and the way into the tip jar page, is left out while this is false. */
  tipsOnSale: false as boolean,

  /** What the full game will cost, for the coming-soon screen. */
  fullGamePrice: '$4.99',

  /** The products to ask the store for right now. */
  get productIDs(): readonly string[] {
    return [...(Store.fullGameOnSale ? [Store.fullGameID] : []), ...Store.tipIDs];
  },
};

/** A store with nothing for sale. The web version's only store, and the tests'. */
export class NoStore implements Store {
  readonly state: StoreState;
  onChange: () => void = () => {};

  constructor(unlocked = false) {
    this.state = new StoreState({ hasLoaded: true, isUnlocked: unlocked });
  }

  start(): void {}
  refresh(): void {}
  buy(_product: StoreProduct, done: (outcome: PurchaseOutcome) => void): void {
    done(PurchaseOutcome.Failed);
  }
}
