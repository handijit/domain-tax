// Amounts written as people read them, as the scaled integers of the data contract: 12,50 TL is
// tl(12.5) = 1250 kuruş, %20 is pct(20) = 2000, 1,5 units is q(1.5) = 15000. Each reads the
// number's shortest decimal form (`fromNumber`), so 0.1 is one tenth and not the double's
// binary expansion.
import {
  asKurus,
  asPct2,
  asPrice4,
  asQty4,
  asRate6,
  fromNumber,
} from "@handijitcom/decimal";
import type { Kurus, Pct2, Price4, Qty4, Rate6 } from "@handijitcom/decimal";

const tl = (value: number): Kurus => asKurus(fromNumber(value, 2));
const pct = (value: number): Pct2 => asPct2(fromNumber(value, 2));
const q = (value: number): Qty4 => asQty4(fromNumber(value, 4));
const p = (value: number): Price4 => asPrice4(fromNumber(value, 4));
const rate = (value: number): Rate6 => asRate6(fromNumber(value, 6));

/** A seeded random source (mulberry32), so a random test fails the same way every run. */
const seeded = (
  seed: number
): {
  int: (min: number, max: number) => number;
  pick: <T>(list: readonly T[]) => T;
} => {
  let state = seed | 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (min: number, max: number): number =>
    min + Math.floor(next() * (max - min + 1));
  return {
    int,
    pick: <T>(list: readonly T[]): T => list[int(0, list.length - 1)] as T,
  };
};

export { p, pct, q, rate, seeded, tl };
