import { asKurus, percentOf, sum } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";

import vatOfGross from "../modules/vat-of-gross";
import { PCT_WHOLE } from "./checks.helper";
import type { ReportIssue, Working } from "./document-line.helper";
import { exceeds, vatBaseOf } from "./document-split.helper";

/** What a line's VAT is taken on under rule 6: its VAT base, or its amount with VAT inside. */
const weightOf = (line: Working, pricesIncludeVat: boolean): number =>
  vatBaseOf(line, pricesIncludeVat) + (pricesIncludeVat ? line.vat : 0);

/** How far an ÖTV amount is from `round(base × rate)`, its breakdown row's own arithmetic. */
const otvGap = (amount: number, base: number, rate: number): number =>
  Math.abs(amount - percentOf(asKurus(base), rate as Pct2));

/**
 * Whether a VAT-inclusive line moves the per-rate kuruş (`step`: 1 for a kuruş more of VAT, −1
 * for a kuruş less) in its percent ÖTV instead of its base. Never at 0 % (no tax) nor below zero;
 * otherwise when its base has no kuruş to give, or when the ÖTV row ends nearer
 * `round(matrah × oran)` than a moved base would leave it: a kuruş of base moves that by about
 * the rate, a kuruş of ÖTV by one, so in practice it is the ÖTV from about 100 % on.
 */
const otvTakes = (line: Working, step: number): boolean => {
  const otv = line.otvInput;
  if (otv?.kind !== "percent" || otv.rate === 0 || line.otv - step < 0)
    return false;
  return (
    line.base - step < 0 ||
    otvGap(line.otv - step, line.base, otv.rate) <
      otvGap(line.otv, line.base - step, otv.rate)
  );
};

/**
 * Rule 6, `rateTotal`: each rate's VAT taken on the rate's total, the kuruş difference spread a
 * kuruş at a time over the lines whose rounding left them furthest from their exact VAT (largest
 * remainder): below it for a kuruş more, above it for a kuruş less; of equals the larger line,
 * then the later. A line of no amount has no remainder and is never chosen, and a line rounded
 * up has a kuruş to give, so no VAT goes below zero. With VAT-inclusive prices the amounts stay
 * as entered: the kuruş moves between the line's VAT and its base, a kuruş more of VAT to the
 * lines with base to give first; a base it puts below zero gets its ÖTV or other tax issue. A
 * percent ÖTV takes it instead when that is nearer its row's arithmetic (`otvTakes`). A percent
 * other tax outside the VAT base is taken again on the moved base: it is not in the price. The
 * lines of a special base are a group of their own per rate and code, as their breakdown row is.
 */
const adjustPerRate = (
  lines: Working[],
  pricesIncludeVat: boolean,
  issue: ReportIssue
): void => {
  const groups = new Map<string, Working[]>();
  for (const line of lines) {
    if (line.vatRate === 0) continue;
    const key =
      line.specialBase === null
        ? String(line.vatRate)
        : `${String(line.vatRate)}|${String(line.exemptionCode)}`;
    const group = groups.get(key) ?? [];
    group.push(line);
    groups.set(key, group);
  }
  for (const group of groups.values()) {
    const rate = (group[0] as Working).vatRate;
    const weights = group.map((line) => weightOf(line, pricesIncludeVat));
    const vat = sum(group.map((line) => line.vat));
    const total = asKurus(sum(weights));
    const expected = pricesIncludeVat
      ? vatOfGross(total, rate as Pct2)
      : percentOf(total, rate as Pct2);
    const difference = expected - vat;
    if (difference === 0) continue;
    // The exact VAT is weight × rate / divisor; the remainder of a line, scaled by the divisor,
    // is weight × rate − vat × divisor (positive: rounded down).
    const divisor = BigInt(pricesIncludeVat ? PCT_WHOLE + rate : PCT_WHOLE);
    const step = Math.sign(difference);
    const order = group
      .map((line, n) => ({
        line,
        weight: weights[n] as number,
        remainder:
          (BigInt(weights[n] as number) * BigInt(rate) -
            BigInt(line.vat) * divisor) *
          BigInt(step),
        n,
      }))
      .filter((entry) => entry.remainder > 0n)
      .sort((a, b) =>
        a.remainder === b.remainder
          ? b.weight - a.weight || b.n - a.n
          : a.remainder > b.remainder
            ? -1
            : 1
      );
    // With VAT inside, a line gives a kuruş more of VAT from its base or its percent ÖTV.
    const gives = (entry: (typeof order)[number]): boolean =>
      !pricesIncludeVat ||
      entry.line.base - step >= 0 ||
      otvTakes(entry.line, step);
    const chosen = [
      ...order.filter(gives),
      ...order.filter((entry) => !gives(entry)),
    ].slice(0, Math.abs(difference));
    for (const { line } of chosen) {
      const valid = line.base >= 0;
      line.vat += step;
      line.adjustment = step;
      if (!pricesIncludeVat) continue;
      if (otvTakes(line, step)) {
        line.otv -= step;
        continue;
      }
      line.base -= step;
      // A percent tax outside the VAT base comes on top of the price: it follows its base, so
      // its amount stays `round(matrah × oran)` (the line's total moves with it, the price not).
      line.otherAmounts = line.others.map((tax, n) =>
        tax.inVatBase || tax.rate === null
          ? (line.otherAmounts[n] as number)
          : percentOf(asKurus(line.base), tax.rate as Pct2)
      );
      if (valid && line.base < 0) exceeds(line, issue);
    }
  }
};

export { adjustPerRate };
