//
//  SwiftMath.ts
//
//  Small pieces of arithmetic that Swift and JavaScript do differently. The iOS
//  code relies on Swift's versions, so the port uses these to come out the same.
//  Ported from android/rules/.../SwiftMath.kt.
//

/**
 * Swift's `rounded()`: halves round away from zero (2.5 is 3, -2.5 is -3).
 * JavaScript's `Math.round` rounds halves up (-2.5 is -2), which would move some pixels.
 */
export function rounded(value: number): number {
  const whole = Math.trunc(value);
  return Math.abs(value - whole) >= 0.5 ? whole + Math.sign(value) : whole;
}

/**
 * Swift's `stride(from:to:by:)` and `stride(from:through:by:)` for decimals:
 * each value is `start + n * step`, worked out afresh rather than added up, so
 * small errors don't build.
 */
export function* strideDoubles(from: number, to: number, by: number, through = false): Generator<number> {
  for (let n = 0; ; n++) {
    const value = from + n * by;
    const more = by > 0 ? (through ? value <= to : value < to) : through ? value >= to : value > to;
    if (!more) return;
    yield value;
  }
}

/** Kotlin's (and Swift's) whole-number division: rounds toward zero. */
export function idiv(a: number, b: number): number {
  return Math.trunc(a / b);
}

/** Kotlin's `Int` from a `Double` (`toInt()`): rounds toward zero. */
export function toInt(value: number): number {
  return Math.trunc(value);
}
