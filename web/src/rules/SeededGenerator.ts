//
//  SeededGenerator.ts
//
//  The same "random" numbers every launch, so generated art and sounds don't
//  change. Ported from android/rules/.../SeededGenerator.kt (itself from the
//  bottom of skate/UI/PixelArt.swift).
//
//  The art asks for random numbers the way Swift's standard library hands them
//  out (`Int.random(in:using:)`, `Bool.random(using:)`, `randomElement(using:)`),
//  so this copies those methods exactly, in 64-bit BigInt arithmetic. Then the
//  same seed draws the same buildings, people and drips as on iOS (the parity
//  tests check).
//

const MASK64 = (1n << 64n) - 1n;
const MASK32 = 0xffff_ffffn;
const GOLDEN = 0x9e37_79b9_7f4a_7c15n;

/** The full 128-bit product, as [high, low]: Swift's `multipliedFullWidth(by:)`. */
function multiplyFull(a: bigint, b: bigint): [bigint, bigint] {
  const product = a * b;
  return [(product >> 64n) & MASK64, product & MASK64];
}

export class SeededGenerator {
  private state: bigint;

  constructor(seed: number | bigint) {
    this.state = (BigInt.asUintN(64, BigInt(seed)) + GOLDEN) & MASK64;
  }

  /** SplitMix64, as on iOS. */
  next(): bigint {
    this.state = (this.state + GOLDEN) & MASK64;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * 0xbf58_476d_1ce4_e5b9n) & MASK64;
    z = ((z ^ (z >> 27n)) * 0x94d0_49bb_1331_11ebn) & MASK64;
    return z ^ (z >> 31n);
  }

  /** Swift's `next(upperBound:)`: Lemire's nearly divisionless method. */
  nextBelow(upperBound: bigint): bigint {
    if (upperBound === 0n) throw new Error('upperBound must not be zero');
    let [high, low] = multiplyFull(this.next(), upperBound);
    if (low < upperBound) {
      const threshold = ((MASK64 + 1n - upperBound) & MASK64) % upperBound;
      while (low < threshold) {
        [high, low] = multiplyFull(this.next(), upperBound);
      }
    }
    return high;
  }

  /** `Int.random(in: lower..<upper, using:)`. */
  intUntil(lower: number, upper: number): number {
    if (!(lower < upper)) throw new Error(`empty range ${lower}..<${upper}`);
    const delta = BigInt(upper) - BigInt(lower);
    return Number(BigInt(lower) + this.nextBelow(delta));
  }

  /** `Int.random(in: lower...upper, using:)`. */
  int(lower: number, upper: number): number {
    if (!(lower <= upper)) throw new Error(`empty range ${lower}...${upper}`);
    const delta = BigInt(upper) - BigInt(lower);
    return Number(BigInt(lower) + this.nextBelow(delta + 1n));
  }

  /** `Bool.random(using:)`. */
  bool(): boolean {
    return ((this.next() >> 17n) & 1n) === 0n;
  }

  /** `Double.random(in: lower...upper, using:)`. */
  double(lower: number, upper: number): number {
    const maxSignificand = 1n << 53n;
    const random = this.nextBelow(maxSignificand + 1n);
    if (random === maxSignificand) return upper;
    const unit = Number(random) * (Number.EPSILON / 2);
    return (upper - lower) * unit + lower;
  }

  /** `randomElement(using:)`: undefined for an empty list, without drawing a number. */
  element<T>(list: readonly T[]): T | undefined {
    return list.length === 0 ? undefined : list[this.intUntil(0, list.length)];
  }
}

// Kept for anyone porting code that splits the product by hand.
export const _internal = { MASK32, multiplyFull };
