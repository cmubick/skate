# How the TypeScript follows the Kotlin

The web version is ported **file for file from the Android port** (`../android`),
which is itself ported line for line from the Swift. The Kotlin already copes with
the places Swift behaves unlike other languages (rounding, random numbers), so the
TypeScript follows the Kotlin, and the parity fixtures the Android tests use
(`../android/*/src/test/resources/parity/*.txt`, written from the Swift code) check
the TypeScript too.

## Layout

| Kotlin | TypeScript |
| --- | --- |
| `android/rules/src/main/kotlin/.../rules/X.kt` | `web/src/rules/X.ts` |
| `android/app/src/main/java/.../art/X.kt` | `web/src/art/X.ts` |
| `android/app/src/main/java/.../sound/X.kt` | `web/src/sound/X.ts` |
| `android/app/src/main/java/.../game/X.kt` | `web/src/game/X.ts` |
| tests | `web/test/*.test.ts` (Vitest) |

Same file names, same type and member names, same comments (reworded only where
they talk about Android). Imports are relative, without extensions
(`import { Run } from '../rules/Run'`).

## Language rules

- **Numbers.** Kotlin `Int` and `Double` are both `number`. Watch every place the
  Kotlin relies on `Int`:
  - Int division truncates: `a / b` on Ints is `idiv(a, b)` (or `Math.trunc(a / b)`).
  - `toInt()` truncates toward zero: `toInt(x)` / `Math.trunc(x)`, never `Math.round` or `| 0` on big values.
  - Int multiplication that can overflow 32 bits wraps in Kotlin: use `Math.imul(a, b)` and `| 0`.
  - `ushr`, `shr`, `shl`, `and`, `or`, `xor` → `>>>`, `>>`, `<<`, `&`, `|`, `^`.
  - `Float` (32-bit) → wrap results in `Math.fround(...)` where the Kotlin stores a Float.
  - `rounded()` (Swift rounding, halves away from zero) → `rounded(x)` from `rules/SwiftMath`.
    Never `Math.round`.
  - `Long`/`ULong` arithmetic → `bigint` (only `SeededGenerator` needs it).
- **Enums** → a class with a private constructor and static readonly instances,
  same (capitalised) names, plus `static readonly entries` in declaration order,
  and `name` (Kotlin's `name`) and `ordinal`:

  ```ts
  export class Lane {
    static readonly Back = new Lane('Back', 0, 0);
    static readonly Middle = new Lane('Middle', 1, 1);
    static readonly Front = new Lane('Front', 2, 2);
    static readonly entries: readonly Lane[] = [Lane.Back, Lane.Middle, Lane.Front];
    private constructor(readonly name: string, readonly ordinal: number, readonly raw: number) {}
    get up(): Lane | undefined { return Lane.entries.find((l) => l.raw === this.raw - 1); }
  }
  ```

  so `Trick.Kickflip.displayName` and `Lane.entries` read the same as the Kotlin
  and instances compare with `===`. `when (this)` becomes a `switch (this)`.
- **Sealed classes / interfaces** → a discriminated union on `kind`, plus a const
  object of constructors with the Kotlin names:

  ```ts
  export type GestureEvent =
    | { kind: 'press' } | { kind: 'hold' }
    | { kind: 'release'; held: number } | { kind: 'swipe'; direction: SwipeDirection };
  export const GestureEvent = {
    Press: { kind: 'press' } as GestureEvent,
    Hold: { kind: 'hold' } as GestureEvent,
    Release: (held: number): GestureEvent => ({ kind: 'release', held }),
    Swipe: (direction: SwipeDirection): GestureEvent => ({ kind: 'swipe', direction }),
  };
  ```

  `is GestureEvent.Release` → `e.kind === 'release'`. Kind names are the Kotlin
  names in lowerCamelCase (`RunEvent.GapDone` → `'gapDone'`).
- **Data classes** → classes with readonly fields and a `copy(changes)` method
  when the Kotlin calls `copy`. Kotlin `==` on data classes compares fields:
  where the Kotlin compares data classes with `==`, add an `equals` and call it.
- **`object Foo`** → `export const Foo = { ... }` or a class with static members;
  pick whichever keeps call sites the same (`Foo.bar()`).
- **Nullable** `T?` → `T | undefined` (prefer `undefined` over `null`, except
  where JSON needs `null`, such as an outfit with no hat).
- **Collections:** `List` → `readonly T[]`, `MutableList` → `T[]`, `Map` → `Map`,
  `Set` → `Set`. `IntArray`/`FloatArray`/`DoubleArray` → `Int32Array`/`Float32Array`/`Float64Array`.
- **Default and named arguments:** keep defaults as default parameters; where a
  Kotlin call uses several named arguments, use an options object.
- **Randomness that must match iOS** uses `SeededGenerator`. Randomness that's
  only for effects (`kotlin.random.Random` in the scenes) uses `Math.random()`.

## The parity fixtures

- `../android/rules/src/test/resources/parity/runs.txt`: a scripted player on every spot.
- `../android/app/src/test/resources/parity/art.txt`: every picture's SHA-256, as RGBA
  premultiplied bytes, top row first.
- `../android/app/src/test/resources/parity/sounds.txt`: every sound and song,
  summarised as sums and probes.

The tests read them where they are, so `sh android/tools/parity/make_fixtures.sh`
refreshes iOS, Android and web together.
