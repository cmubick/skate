//
//  Tuning.ts
//
//  Every number that sets how the game feels, in one place. Ported from
//  android/rules/.../Tuning.kt (itself from skate/Rules/Tuning.swift): keep them the same.
//
//  World units are game pixels (a phone shows about 218 x 100 of them) and seconds.
//

export const Tuning = {
  // Input

  /** A touch held longer than this is a hold, not a tap. */
  holdThreshold: 0.12,
  /** How far a finger has to move, in points (CSS pixels on the web), to count as a swipe. */
  swipeDistance: 30.0,
  /** An up or down swipe this soon after an ollie popped, by the same finger, takes the
   *  ollie back and changes lanes instead: the swipe started with a press, which popped. */
  ollieCancelWindow: 0.15,

  // Jumping

  gravity: 440.0,
  /** How high a tapped ollie goes. */
  ollieHeight: 20.0,
  /** How high an ollie goes with the finger kept down until the top. */
  chargedOllieHeight: 38.0,
  /** Gravity is this much lighter while the finger that popped an ollie stays down and
   *  the board is still rising, so holding carries it up to `chargedOllieHeight`. */
  get heldOllieGravityScale(): number {
    return Tuning.ollieHeight / Tuning.chargedOllieHeight;
  },
  /** The little hop when you pop off a rail or ledge. */
  popOffHeight: 14.0,
  /** The bump up when you roll off the end of a rail. */
  railEndVelocity: 45.0,

  // Speed

  startSpeed: 85.0,
  maxSpeed: 120.0,
  /** The speed you get up again at after a bail. */
  speedAfterBail: 70.0,
  speedPerLanding: 3.0,
  speedPerPerfectLanding: 5.0,

  // Lanes

  /** Height on screen between one lane and the next. */
  laneSpacing: 15.0,
  laneSwitchTime: 0.12,

  // Landing and grinding

  /** Half the skater's width, for bumping into things. */
  skaterHalfWidth: 7.0,
  /** How far above a rail you can be when coming down and still lock onto it. */
  grindSnap: 8.0,
  /** A little give below a rail's top, so landing a frame late still grinds. */
  grindSnapBelow: 3.0,
  /** Finishing a trick this close to touching down is a perfect landing. */
  perfectWindow: 0.08,
  /** A perfect landing adds this share of the combo on top. */
  perfectBonus: 0.2,

  /** Things this low (curbs, train tracks) don't stop you rolling; you can only grind them. */
  lowFeatureHeight: 5.0,
  /** Moving things start moving when you're this close, just before they come on screen. */
  movingStartDistance: 200.0,

  // Letters

  /** How close along the street you have to be to pick up a letter. */
  letterReachX: 8.0,
  /** How far above your board you can reach a letter. Higher letters need an ollie. */
  letterReachUp: 16.0,
  letterPoints: 100,

  // Combos

  /** After a clean landing the combo stays open this long while you roll. Another trick
   *  keeps it going; run out of time, or land with nothing new, and it banks. */
  comboLinkTime: 1.2,

  // Quarter pipes

  /** How high the lip of a quarter pipe is. */
  quarterPipeLip: 10.0,
  /** How high above the ground you fly off a quarter pipe. */
  quarterPipeAir: 46.0,

  // Clearing things

  /** Points for getting over something in the air: a base, plus some for every pixel
   *  of height and length. A cone is worth about 65, a car about 110. */
  clearBase: 20.0,
  clearPerHeight: 3.0,
  clearPerLength: 1.0,
  /** Moving things are worth at least this many times more... */
  clearMovingBase: 1.5,
  /** ...and another 1x for every this many pixels per second they're going. */
  clearMovingSpeedPerStep: 100.0,

  // Bails

  bailTime: 0.9,
  bailSlideSpeed: 40.0,
} as const;
