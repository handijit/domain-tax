import { divideRounded } from "@handijitcom/decimal";

import { integer } from "./checks.helper";

// The most grosses tried; past it (a net under about 1/30.000 of its gross) it is thrown.
const SEARCH_LIMIT = 200_000;

const absolute = (value: bigint): bigint => (value < 0n ? -value : value);

/** Whether `candidate` beats `best`: closer to the net, or as close and smaller. */
const beats = (
  candidate: { gross: bigint; difference: bigint },
  best: { gross: bigint; difference: bigint }
): boolean => {
  const a = absolute(candidate.difference);
  const b = absolute(best.difference);
  return a < b || (a === b && candidate.gross < best.gross);
};

/**
 * The gross whose forward calculation gives `net`: the smallest that reaches it, else the closest
 * (the smaller of two as close), over every gross from zero. `per / whole` (above zero) is the
 * net per unit of gross; `halves` counts the net's rounded shares, each off by half a kuruş at
 * most, so every gross as close as the best is within `1 + halves × whole / per` of the estimate.
 * `whole` more gross is exactly `per` more net, so one period of remainders also covers them all:
 * the cheaper of the two is searched.
 */
const solveGross = (
  caller: string,
  net: number,
  whole: bigint,
  per: bigint,
  halves: number,
  forward: (gross: number) => number
): { gross: number; difference: number } => {
  if (per <= 0n) {
    throw new RangeError(
      `${caller}: the deductions take the whole gross; no gross gives a net`
    );
  }
  const target = BigInt(net);
  // Every gross as close as the estimate's is within half a kuruş plus `halves × whole / per` of
  // the exact gross, which is within half a kuruş of the estimate: so within this many kuruş.
  const reach = 1n + (BigInt(halves) * whole) / per;
  const around = 2n * reach + 1n;
  let best = { gross: 0n, difference: target - BigInt(forward(0)) };
  if (around <= whole && around <= SEARCH_LIMIT) {
    const estimate = divideRounded(target * whole, per);
    for (let gross = estimate - reach; gross <= estimate + reach; gross += 1n) {
      if (gross < 0n) continue;
      const candidate = {
        gross,
        difference: target - BigInt(forward(Number(gross))),
      };
      if (beats(candidate, best)) best = candidate;
    }
  } else if (whole <= SEARCH_LIMIT) {
    for (let remainder = 0n; remainder < whole; remainder += 1n) {
      // `times` periods more give `times × per` more net: the two counts around the rest.
      const rest = target - BigInt(forward(Number(remainder)));
      const below = rest > 0n ? rest / per : 0n;
      for (const times of [below, below + 1n]) {
        const candidate = {
          gross: remainder + times * whole,
          difference: rest - times * per,
        };
        if (beats(candidate, best)) best = candidate;
      }
    }
  } else {
    throw new RangeError(
      `${caller}: the deductions leave too little of the gross for it to be found exactly`
    );
  }
  return { gross: Number(best.gross), difference: Number(best.difference) };
};

/** The greatest common divisor of a numerator and a denominator above zero. */
const greatestDivisor = (a: number, b: number): number =>
  b === 0 ? a : greatestDivisor(b, a % b);

/** Whether the input names the gross or the net, and which amount. */
const givenAmount = (
  caller: string,
  input: { gross?: unknown; net?: unknown }
): { kind: "gross" | "net"; amount: number } => {
  const hasGross = "gross" in input && input.gross !== undefined;
  const hasNet = "net" in input && input.net !== undefined;
  if (hasGross === hasNet) {
    throw new TypeError(
      `${caller}: give either gross or net, not both or neither`
    );
  }
  return hasGross
    ? { kind: "gross", amount: integer(caller, "gross", input.gross) }
    : { kind: "net", amount: integer(caller, "net", input.net) };
};

export { givenAmount, greatestDivisor, solveGross };
