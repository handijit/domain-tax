import { asKurus } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import { calculateDocument, vatOfGross } from "../lib/index";
import type { DocumentLineInput, DocumentResult } from "../lib/index";
import { p, pct, q, seeded, tl } from "./support/units";

// Rule 6 with `vatRounding: "rateTotal"`: each rate's VAT is taken on the rate's total, and the
// kuruş difference to the lines' own VAT goes, a kuruş at a time, to the lines whose rounding was
// furthest from their exact VAT (the later of equals). A line never gets VAT without a base, VAT
// below zero, or an amount it was not entered with.

const DAY = "2026-11-12";

const line = (
  quantity: number,
  price: number,
  extra: Partial<DocumentLineInput> = {}
): DocumentLineInput => ({
  quantity: q(quantity),
  unitPrice: p(price),
  vatRate: pct(20),
  ...extra,
});

const perRate = (
  lines: DocumentLineInput[],
  pricesIncludeVat = false
): DocumentResult =>
  calculateDocument({
    date: DAY,
    vatRounding: "rateTotal",
    pricesIncludeVat,
    lines,
  });

describe("rateTotal: the difference never lands on a line it does not fit", () => {
  test("three 0,03 TL lines at %10 and a free line: the free line keeps no VAT", () => {
    const result = perRate([
      line(1, 0.03, { vatRate: pct(10) }),
      line(1, 0.03, { vatRate: pct(10) }),
      line(1, 0.03, { vatRate: pct(10) }),
      line(1, 0.03, { vatRate: pct(10), discountRates: [pct(100)] }),
    ]);
    expect(result.lines.map((x) => [x.base, x.vat])).toEqual([
      [3, 0],
      [3, 0],
      [3, 1],
      [0, 0],
    ]);
    expect(result.vatTotal).toBe(1);
  });

  test("ten 0,03 TL lines at %20 and a line of zero quantity: no VAT below zero", () => {
    const result = perRate([
      ...Array.from({ length: 10 }, () => line(1, 0.03)),
      line(0, 0.03),
    ]);
    expect(result.vatTotal).toBe(6);
    expect(result.lines.map((x) => x.vat)).toEqual([
      1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0,
    ]);
    expect(result.lines.every((x) => x.vat >= 0)).toBe(true);
    expect(result.lines[10]).toMatchObject({ vat: 0, vatAdjustment: 0 });
  });

  test("VAT-inclusive: a line of zero amount keeps a zero base and zero VAT", () => {
    const result = perRate(
      [...Array.from({ length: 10 }, () => line(1, 0.03)), line(0, 0.03)],
      true
    );
    expect(result.lines[10]).toMatchObject({
      base: 0,
      vat: 0,
      total: 0,
      vatAdjustment: 0,
    });
    expect(result.vatTotal).toBe(vatOfGross(asKurus(30), pct(20)));
    expect(result.lines.every((x) => x.base >= 0 && x.vat >= 0)).toBe(true);
    expect(result.lines.every((x) => x.total === 3 || x.index === 10)).toBe(
      true
    );
  });

  test("the difference goes to the line whose rounding was furthest, not to the last", () => {
    // 1,03 at %18 is 18,54 kuruş (rounded up by 0,46); 0,97 is 17,46 (rounded down by 0,46).
    // 1,05 is 18,9 (up by 0,1). The rate's total 3,05 gives 54,9 → 55, the lines 19 + 17 + 19
    // = 55: no difference. Add 1,03 again: 4,08 gives 73,44 → 73, the lines 74: -1 goes to a
    // 1,03 line (up by 0,46), the later one, not to the 1,05 line that came last.
    const result = perRate([
      line(1, 1.03, { vatRate: pct(18) }),
      line(1, 0.97, { vatRate: pct(18) }),
      line(1, 1.03, { vatRate: pct(18) }),
      line(1, 1.05, { vatRate: pct(18) }),
    ]);
    expect(result.lines.map((x) => [x.vat, x.vatAdjustment])).toEqual([
      [19, 0],
      [17, 0],
      [18, -1],
      [19, 0],
    ]);
  });
});

describe("rateTotal: properties over random documents", () => {
  test("each rate's VAT is the total's; each line within a kuruş of its exact VAT; no VAT on nothing", () => {
    const random = seeded(20_261_112);
    const rates = [pct(1), pct(8), pct(10), pct(18), pct(20)];
    for (let n = 0; n < 1500; n += 1) {
      const inclusive = random.int(0, 1) === 1;
      const lines = Array.from({ length: random.int(1, 12) }, () =>
        line(random.int(0, 3), random.int(0, 500) / 100, {
          vatRate: random.pick(rates),
          ...(random.int(0, 5) === 0 ? { discountRates: [pct(100)] } : {}),
        })
      );
      const result = perRate(lines, inclusive);
      const byRate = new Map<number, typeof result.lines>();
      for (const x of result.lines)
        byRate.set(x.vatRate, [...(byRate.get(x.vatRate) ?? []), x]);
      for (const [rate, group] of byRate) {
        const vat = group.reduce((total, x) => total + x.vat, 0);
        const amount = group.reduce(
          (total, x) => total + (inclusive ? x.total : x.vatBase),
          0
        );
        const exact = inclusive
          ? (amount * rate) / (10_000 + rate)
          : (amount * rate) / 10_000;
        expect(Math.abs(vat - exact)).toBeLessThanOrEqual(0.5);
        for (const x of group) {
          const own = inclusive
            ? (x.total * rate) / (10_000 + rate)
            : (x.vatBase * rate) / 10_000;
          expect(Math.abs(x.vat - own)).toBeLessThan(1);
          expect(Math.abs(x.vatAdjustment)).toBeLessThanOrEqual(1);
          expect(x.vat).toBeGreaterThanOrEqual(0);
          expect(x.base).toBeGreaterThanOrEqual(0);
          if ((inclusive ? x.total : x.vatBase) === 0) {
            expect(x.vat).toBe(0);
            expect(x.vatAdjustment).toBe(0);
          }
        }
      }
      // The amounts entered stay as they were: only the split between base and VAT moves.
      if (inclusive) {
        const perLine = calculateDocument({
          date: DAY,
          pricesIncludeVat: true,
          lines,
        });
        expect(result.lines.map((x) => x.total)).toEqual(
          perLine.lines.map((x) => x.total)
        );
      }
    }
  });

  test("a zero rate takes no part", () => {
    const result = perRate([
      line(1, 0.03, { vatRate: 0 as Pct2, exemptionCode: "301" }),
      line(1, 0.03),
    ]);
    expect(result.lines.map((x) => x.vatAdjustment)).toEqual([0, 0]);
    expect(result.vatTotal).toBe(tl(0.01));
  });
});
