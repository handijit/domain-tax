import { describe, expect, test } from "vitest";

import { calculateDocument } from "../lib/index";
import type { DocumentLineInput, DocumentResult } from "../lib/index";
import { p, pct, q, seeded, tl } from "./support/units";

// Rule 3: the document discount is spread over the lines' nets and the kuruş difference goes to
// the largest lines (`@handijitcom/decimal`'s `allocate`, `largestShare`: the largest of those
// whose share does not divide evenly first), but never past a line's own amount: what does not fit goes to the next
// largest lines with room, so no line's base, VAT or total goes below zero.

const DAY = "2026-11-12";

const line = (price: number, quantity = 1): DocumentLineInput => ({
  quantity: q(quantity),
  unitPrice: p(price),
  vatRate: pct(20),
});

const discounted = (
  lines: DocumentLineInput[],
  amount: number
): DocumentResult =>
  calculateDocument({
    date: DAY,
    documentDiscount: { amount: tl(amount) },
    lines,
  });

/** Every share within its line, nothing below zero, the whole discount spread. */
const balanced = (result: DocumentResult): void => {
  for (const one of result.lines) {
    expect(
      one.allocatedDiscount,
      `line ${String(one.index)}`
    ).toBeLessThanOrEqual(one.net);
    expect(one.base).toBeGreaterThanOrEqual(0);
    expect(one.vat).toBeGreaterThanOrEqual(0);
    expect(one.total).toBeGreaterThanOrEqual(0);
  }
  expect(result.lines.reduce((s, x) => s + x.allocatedDiscount, 0)).toBe(
    result.documentDiscount
  );
};

describe("document discount: the kuruş difference never passes a line's amount", () => {
  test("30 lines of 1.000 TL and one of 1.500 TL, the discount 1,00 TL short of the total", () => {
    const lines = [...Array.from({ length: 30 }, () => line(1000)), line(1500)];
    const result = discounted(lines, 31_500 - 1);
    balanced(result);
    // Each exact share is 0,99996825… of its line: 999,96 TL of each 1.000 TL line and 1.499,95
    // of the 1.500 TL one, rounded down; the 25 kuruş left go one each to the largest lines that
    // did not divide evenly, the 1.500 TL line first, then the first 24 of the others.
    expect(result.lines.map((x) => x.allocatedDiscount)).toEqual([
      ...Array.from({ length: 24 }, () => 99_997),
      ...Array.from({ length: 6 }, () => 99_996),
      149_996,
    ]);
    expect(result.issues).toEqual([]);
    expect(result.base).toBe(tl(1));
    // A kuruş of VAT on each line's 3 or 4 kuruş: VAT by line rounds each one up.
    expect(result.vatTotal).toBe(31);
  });

  test("five 0,01 TL lines and one of 1,00 TL, a discount of 1,04 TL", () => {
    const result = discounted(
      [line(0.01), line(0.01), line(0.01), line(0.01), line(0.01), line(1)],
      1.04
    );
    balanced(result);
    expect(result.lines.map((x) => x.allocatedDiscount)).toEqual([
      1, 1, 1, 1, 0, 100,
    ]);
    expect(result.lines.map((x) => x.base)).toEqual([0, 0, 0, 0, 1, 0]);
    expect(result.base).toBe(1);
  });

  test("a discount that fits: the kuruş left to the largest line that does not divide evenly", () => {
    // 10 TL over 10, 20 and 30 TL: 1,666…, 3,333… and exactly 5,00. The 30 TL line's share
    // divides evenly, so the kuruş goes to the 20 TL line and no share is a kuruş off its part.
    const result = discounted([line(10), line(20), line(30)], 10);
    expect(result.lines.map((x) => x.allocatedDiscount)).toEqual([
      tl(1.66),
      tl(3.34),
      tl(5),
    ]);
    // Without an even share the largest lines take them: 10 TL over 10, 20 and 40 TL is
    // 1,428…, 2,857… and 5,714…, two kuruş left, to the 40 TL and then the 20 TL line.
    const uneven = discounted([line(10), line(20), line(40)], 10);
    expect(uneven.lines.map((x) => x.allocatedDiscount)).toEqual([
      tl(1.42),
      tl(2.86),
      tl(5.72),
    ]);
  });

  test("random documents with discounts up to the whole: no share past its line", () => {
    const { int } = seeded(42);
    for (let run = 0; run < 300; run += 1) {
      const lines = Array.from({ length: int(1, 12) }, () =>
        line(int(0, 3) === 0 ? int(0, 5) / 100 : int(1, 200_000) / 100)
      );
      const total = calculateDocument({ date: DAY, lines }).base;
      const amount = Math.max(0, total - int(0, lines.length * 3));
      const result = discounted(lines, amount / 100);
      balanced(result);
      expect(result.base).toBe(total - amount);
    }
  });
});
