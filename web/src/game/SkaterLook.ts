//
//  SkaterLook.ts
//
//  Every picture for one skater in one outfit, ready to draw. Ported from
//  android/.../game/SkaterLook.kt (itself from `SkaterLook` in skate/UI/CharacterArt.swift).
//

import { CharacterArt } from '../art/CharacterArt';
import type { Outfit } from '../rules/Characters';
import { texture, type Texture } from './Scene';

export class SkaterLook {
  readonly roll: Texture;
  readonly crouch: Texture;
  readonly air: Texture;
  readonly grab: Texture;
  readonly bail: Texture;
  readonly boardSide: Texture;
  readonly boardWheelsUp: Texture;
  readonly boardUnderside: Texture;
  readonly boardGrip: Texture;

  /** Boardsliding: arms out for balance (two frames, wobbling), and the board
   *  turned across the rail, seen end-on with its near wheels hanging down. */
  readonly slide: readonly Texture[];
  readonly boardEndOn: Texture;

  /** One picture of them standing on their board, for menus. */
  readonly standing: Texture;

  /** The board seen a little from above, turned through a full circle in
   *  `CharacterArt.spinSteps` steps: grip tape up, then graphic up (wheels showing). */
  readonly spinGripUp: readonly Texture[];
  readonly spinGraphicUp: readonly Texture[];

  constructor(outfit: Outfit) {
    const poses = CharacterArt.poses(outfit);
    const board = CharacterArt.board(outfit);
    this.roll = texture(poses.roll.canvas());
    this.crouch = texture(poses.crouch.canvas());
    this.air = texture(poses.air.canvas());
    this.grab = texture(poses.grab.canvas());
    this.bail = texture(poses.bail.canvas());
    this.boardSide = texture(board.side.canvas());
    this.boardWheelsUp = texture(board.wheelsUp.canvas());
    this.boardUnderside = texture(board.underside.canvas());
    this.boardGrip = texture(board.grip.canvas());
    this.slide = poses.slide.map((sprite) => texture(sprite.canvas()));
    this.boardEndOn = texture(board.endOn.canvas());
    this.standing = texture(CharacterArt.standing(outfit));
    const steps = Array.from({ length: CharacterArt.spinSteps }, (_, step) => step);
    this.spinGripUp = steps.map((step) => texture(CharacterArt.spin(outfit, step, false)));
    this.spinGraphicUp = steps.map((step) => texture(CharacterArt.spin(outfit, step, true)));
  }
}
