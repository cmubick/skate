//
//  CharacterArt.ts
//
//  Pat, Sammy and Angie, drawn from little pixel templates. Some letters in the
//  templates stand for outfit colors (shirt, pants, hat, board), so one set of
//  drawings makes every outfit. Ported from android/.../art/CharacterArt.kt
//  (itself from skate/UI/CharacterArt.swift).
//
//  Template letters:
//    c hat   k hat brim (left out with no hat)   h hair   s skin   o outline   e eye
//    t shirt (Angie's bandana)   l print on the shirt   p pants   q pants in shadow
//    n shoes, or Angie's black fur   m Angie's grey fur   w soles, or a bright eye
//    r tongue
//

import { ColorChoice, Outfit, SkaterKind } from '../rules/Characters';
import { rounded } from '../rules/SwiftMath';
import { Palette, PixelCanvas, PixelColor, PixelSprite } from './PixelArt';

export class Poses {
  constructor(
    readonly roll: PixelSprite,
    readonly crouch: PixelSprite,
    readonly air: PixelSprite,
    readonly grab: PixelSprite,
    readonly bail: PixelSprite,
    /** Two frames of balancing on a boardslide. */
    readonly slide: readonly PixelSprite[],
  ) {}
}

export class Board {
  constructor(
    readonly side: PixelSprite,
    readonly wheelsUp: PixelSprite,
    readonly underside: PixelSprite,
    readonly grip: PixelSprite,
    /** Turned 90 degrees, across a rail: short, with the near truck's wheels either side. */
    readonly endOn: PixelSprite,
  ) {}
}

// Kids

const patHead: readonly string[] = [
  '......cccccc......',
  '.....cccccccc.....',
  '..kkkccccccccc....',
  '....ohhhsssss.....',
  '....ohhssssess....',
  '....ohsossssss....',
  '....ossssssos.....',
  '.....sssssss......',
  '.......sss........',
];

/** Sammy has longer hair, down to the collar at the back. */
const sammyHead: readonly string[] = [
  '......cccccc......',
  '.....cccccccc.....',
  '..kkkccccccccc....',
  '...hhhhhhssss.....',
  '...hhhhhssssess...',
  '...hhhhhossssss...',
  '...hhhhsssssos....',
  '....hhhssssss.....',
  '.......sss........',
];

const kidRoll: readonly string[] = [
  '.....tttttttt.....',
  '...tttttttttttt...',
  '..s.tttllttttt.s..',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '.....ppppqppp.....',
  '....pppp..pppp....',
  '....ppp....ppp....',
  '...nnnn....nnnn...',
  '...wwww....wwww...',
];

const kidCrouch: readonly string[] = [
  '.....tttttttt.....',
  '...tttttttttttt...',
  '..s.tttllttttt.s..',
  '.....pppppppp.....',
  '....ppppppppqp....',
  '...ppp......ppp...',
  '..nnnn......nnnn..',
  '..wwww......wwww..',
];

const kidAir: readonly string[] = [
  '.s...tttttttt...s.',
  '.stttttttttttttts.',
  '.....tttllttt.....',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '....ppppppppqp....',
  '...pppp....pppp...',
  '...nnnn....nnnn...',
  '...wwww....wwww...',
];

const kidGrab: readonly string[] = [
  '.s...tttttttt.....',
  '.sttttttttttttt...',
  '.....tttllttttt...',
  '.....tttttttt.s...',
  '.....pppppppp.s...',
  '....ppppppppqps...',
  '...pppp....pppps..',
  '...nnnn....nnnns..',
  '...wwww....wwww...',
];

/** Boardsliding: knees out, feet together on the turned board, arms out level. */
const kidSlideLevel: readonly string[] = [
  'ss...tttttttt...ss',
  '.sssttttttttttsss.',
  '.....tttllttt.....',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '....ppppqppppp....',
  '....ppp....ppp....',
  '.....nnnnnnnn.....',
  '.....wwwwwwww.....',
];

/** The wobble: the back arm up, the front one down. */
const kidSlideTilt: readonly string[] = [
  'ss...tttttttt.....',
  '.sssttttttttttsss.',
  '.....tttllttt...ss',
  '.....tttttttt.....',
  '.....pppppppp.....',
  '....ppppqppppp....',
  '....ppp....ppp....',
  '.....nnnnnnnn.....',
  '.....wwwwwwww.....',
];

const kidBail: readonly string[] = [
  '...........kcccc..',
  '..........cccccccc',
  'nnppppppttttohssss',
  'nnppppppttttohsses',
  'wwpp..ppttttosssss',
  '.......ss..s.ssss.',
];

// Angie

/** A black and grey doodle with curly fur, riding with her head up front. */
const dogTop: readonly string[] = [
  '...........ccc....',
  '.........kkcccc...',
  '..........nnmnnn..',
  '.........mnnnnwnn.',
  'm........mnnnnnnnn',
  'nm.......mnnnnnrr.',
  '.nm......ttttttt..',
  '..nnmnnnnnttttnn..',
  '..nmnnnmnnnnnmnn..',
  '..nnnnmnnnnmnnnn..',
  '...nnmnnnmnnnnn...',
];

const dogLegs: readonly string[] = ['...nn.nn...nn.nn..'];
const dogPaws: readonly string[] = ['...mm.mm...mm.mm..'];

const dogBail: readonly string[] = [
  '...mm.mm...mm.mm..',
  '...nn.nn...nn.nn..',
  '..nnnnmnnnnmnnnn..',
  'm.nmnnnmnnnnnmnnnn',
  'nnnnmnnnnnttttnnwn',
  '..........ccc.kk..',
];

export const CharacterArt = {
  // Colors

  colors(outfit: Outfit): Map<string, PixelColor> {
    const shirt = new PixelColor(outfit.shirt);
    const colors = new Map<string, PixelColor>([
      ['e', Palette.black],
      ['t', shirt],
      ['l', outfit.shirt.isLight ? Palette.black : Palette.white],
      ['p', new PixelColor(outfit.pants)],
      ['q', new PixelColor(outfit.pants).darker()],
      ['n', new PixelColor(0x1c1c1c)],
      ['w', Palette.white],
      ['m', new PixelColor(0x8c8c8c)],
      ['r', new PixelColor(0xf878a0)],
    ]);
    switch (outfit.kind) {
      case SkaterKind.Pat:
        colors.set('s', Palette.skin);
        colors.set('h', Palette.hair);
        colors.set('o', Palette.outline);
        break;
      case SkaterKind.Sammy:
        colors.set('s', new PixelColor(0x9c5c34));
        colors.set('h', new PixelColor(0x1c1008));
        colors.set('o', new PixelColor(0x4c2410));
        break;
      case SkaterKind.Angie:
        break;
    }
    const hat = outfit.hat;
    if (hat != null) {
      colors.set('c', new PixelColor(hat));
      colors.set('k', new PixelColor(hat).darker());
    } else if (!outfit.kind.isDog) {
      // No hat: the top of the head is hair, and there's no brim.
      const hair = colors.get('h');
      if (hair !== undefined) colors.set('c', hair);
    }
    return colors;
  },

  // Kids

  patHead,

  /** Sammy has longer hair, down to the collar at the back. */
  sammyHead,

  poses(outfit: Outfit): Poses {
    const colors = CharacterArt.colors(outfit);
    const sprite = (rows: readonly string[]) => new PixelSprite(rows, colors);
    switch (outfit.kind) {
      case SkaterKind.Angie: {
        const standing = sprite([...dogTop, ...dogLegs, ...dogPaws]);
        const tucked = sprite([...dogTop, ...dogPaws]);
        return new Poses(standing, tucked, tucked, tucked, sprite(dogBail), [tucked, standing]);
      }
      default: {
        // Pat and Sammy.
        const head = outfit.kind === SkaterKind.Sammy ? sammyHead : patHead;
        return new Poses(
          sprite([...head, ...kidRoll]),
          sprite([...head, ...kidCrouch]),
          sprite([...head, ...kidAir]),
          sprite([...head, ...kidGrab]),
          sprite(kidBail),
          [sprite([...head, ...kidSlideLevel]), sprite([...head, ...kidSlideTilt])],
        );
      }
    }
  },

  /** Angie on foot, without her board: two frames of a walk. */
  walkingDog(frame: number): PixelSprite {
    const outfit = new Outfit(SkaterKind.Angie, ColorChoice.Red, ColorChoice.Khaki, null, ColorChoice.Brown);
    const legs = frame === 0 ? [...dogLegs, ...dogPaws] : ['..nn..nn..nn..nn..', '..mm..mm..mm..mm..'];
    return new PixelSprite([...dogTop, ...legs], CharacterArt.colors(outfit));
  },

  /** Every template, for checking they're all the same width. */
  get allTemplates(): readonly (readonly string[])[] {
    return [
      patHead, sammyHead, kidRoll, kidCrouch, kidAir, kidGrab, kidBail, kidSlideLevel, kidSlideTilt,
      dogTop, dogLegs, dogPaws, dogBail,
    ];
  },

  // Boards

  board(outfit: Outfit): Board {
    const deck = new PixelColor(outfit.board);
    const colors = new Map<string, PixelColor>([
      ['d', deck],
      ['o', deck],
      ['y', outfit.board.isLight ? Palette.black : Palette.yellow],
      ['m', Palette.grey],
      ['w', Palette.white],
      ['k', Palette.darkGrey],
    ]);
    // The PDX carpet: little orange, purple and blue shapes scattered on teal.
    const carpet = outfit.board === ColorChoice.Pdx;
    if (carpet) {
      colors.set('a', new PixelColor(0xe86838));
      colors.set('b', new PixelColor(0x7c48b8));
      colors.set('c', new PixelColor(0x68c0f0));
    }
    const underside = carpet
      ? [
          '.oooooooooooooooooo.',
          'oaooocoobooaoocooboo',
          'ooboooaoocooboooaoco',
          'ocooboooaoocooboooao',
          '.oooooooooooooooooo.',
        ]
      : [
          '.oooooooooooooooooo.',
          'oyyyoooooyyoooooyyyo',
          'oyyyooooyyyyooooyyyo',
          'oyyyoooooyyoooooyyyo',
          '.oooooooooooooooooo.',
        ];
    return new Board(
      // side
      new PixelSprite(
        [
          'dd................dd',
          '.dddddddddddddddddd.',
          '...mmm........mmm...',
          '...ww..........ww...',
        ],
        colors,
      ),
      // wheelsUp
      new PixelSprite(
        [
          '...ww..........ww...',
          '...mmm........mmm...',
          '.dddddddddddddddddd.',
          'dd................dd',
        ],
        colors,
      ),
      new PixelSprite(underside, colors),
      // grip
      new PixelSprite(
        [
          '.kkkkkkkkkkkkkkkkkk.',
          'kkkkkkkkkkkkkkkkkkkk',
          'kkkkkkkkkkkkkkkkkkkk',
          'kkkkkkkkkkkkkkkkkkkk',
          '.kkkkkkkkkkkkkkkkkk.',
        ],
        colors,
      ),
      // endOn: wider than the feet, so its curled-up edges show either side of the shoes.
      new PixelSprite(
        [
          'dk..........kd',
          '.dkkkkkkkkkkd.',
          '..dddddddddd..',
          '.....mmmm.....',
          '...www..www...',
        ],
        colors,
      ),
    );
  },

  /** How many pictures make a full turn of a spinning board. */
  spinSteps: 16,

  /** The board spinning flat, as if seen from a little above: a long thin board side-on,
   *  a short fat one end-on, and everything between. `step` 0 is side-on, nose right. */
  spin(outfit: Outfit, step: number, graphicUp: boolean): PixelCanvas {
    const width = 22;
    const height = 12;
    const length = 20.0;
    const deckWidth = 6.0;
    const squash = 0.45;
    const angle = (step / CharacterArt.spinSteps) * 2 * Math.PI;
    const deck = new PixelColor(outfit.board);
    const edge = deck.darker();
    const top = graphicUp ? deck : new PixelColor(0x2c2c2c);
    const stripe = outfit.board.isLight ? Palette.black : Palette.yellow;
    const canvas = new PixelCanvas(width, height);
    const centerX = width / 2;
    const centerY = 6.0;

    // Where a canvas pixel lands on the board: along it, and across it.
    const boardPoint = (px: number, py: number, lift: number): [number, number] => {
      const dx = px + 0.5 - centerX;
      const dy = (py + 0.5 - centerY - lift) / squash;
      return [dx * Math.cos(angle) + dy * Math.sin(angle), -dx * Math.sin(angle) + dy * Math.cos(angle)];
    };
    const inside = (u: number, v: number, inset = 0.0): boolean => {
      const half = length / 2 - inset;
      const side = deckWidth / 2 - inset;
      const straight = half - side;
      if (Math.abs(u) <= straight) return Math.abs(v) <= side;
      const du = Math.abs(u) - straight;
      return du * du + v * v <= side * side;
    };
    // The deck's edge, a pixel thick, then the top surface on it.
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const below = boardPoint(px, py, 0.0);
        const onTop = boardPoint(px, py, 1.0);
        if (inside(onTop[0], onTop[1])) {
          const rim = !inside(onTop[0], onTop[1], 0.9);
          let color = rim ? deck : top;
          if (graphicUp && !rim) {
            if (outfit.board === ColorChoice.Pdx) {
              // The carpet's little shapes, scattered across the deck.
              const cell = (rounded(onTop[0] + 20) * 3 + rounded(onTop[1] + 10) * 5) % 9;
              if (cell === 0) color = new PixelColor(0xe86838);
              if (cell === 4) color = new PixelColor(0x7c48b8);
              if (cell === 7) color = new PixelColor(0x68c0f0);
            } else if (Math.abs(onTop[0]) < 1.2) {
              color = stripe;
            }
          }
          canvas.set(px, py, color);
        } else if (inside(below[0], below[1])) {
          canvas.set(px, py, edge);
        }
      }
    }
    // Graphic up means wheels up: four of them over the trucks.
    if (graphicUp) {
      for (const [u, v] of [
        [-6.0, -2.5],
        [-6.0, 2.5],
        [6.0, -2.5],
        [6.0, 2.5],
      ] as const) {
        const dx = u * Math.cos(angle) - v * Math.sin(angle);
        const dy = (u * Math.sin(angle) + v * Math.cos(angle)) * squash;
        canvas.set(Math.floor(centerX + dx), Math.floor(centerY + 1 + dy + 1), Palette.white);
      }
    }
    return canvas;
  },

  /** The skater standing on their board, as one picture. */
  standing(outfit: Outfit, mirrored = false): PixelCanvas {
    const body = CharacterArt.poses(outfit).roll;
    const board = CharacterArt.board(outfit).side;
    const canvas = new PixelCanvas(board.width, body.height + 3);
    canvas.draw(board, 0, 0, mirrored);
    canvas.draw(body, 1, 3, mirrored);
    return canvas;
  },
};
