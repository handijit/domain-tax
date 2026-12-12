import { asKurus, percentOf } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import { calculateDocument, vatOfGross } from "../lib/index";
import type { DocumentLineInput } from "../lib/index";
import { p, pct, q, seeded } from "./support/units";

// With VAT inside the price, a percent ÖTV takes the rounding's remainder, so its row (base,
// rate, amount) can miss `round(base × rate)` by a few kuruş: one kuruş of base moves the price
// by 1 + ÖTV rate (+ the rates in the VAT base) kuruş before VAT. In `rateTotal` the kuruş that
// moves between a line's VAT and the rest goes to the ÖTV of a percent-ÖTV line, not its base,
// so the gap grows by one kuruş at most instead of by the ÖTV rate.

const DAY = "2026-11-12";

/** The bound on |ÖTV − round(base × rate)| with VAT inside (README, rule 7). */
const bound = (rateInside: number, roundedShares: number, rateTotal: boolean) =>
  Math.floor((2 * 10_000 + rateInside + roundedShares * 10_000) / 20_000) +
  (rateTotal ? 1 : 0);

describe("a percent ÖTV's row with VAT inside", () => {
  const car = (price: number): DocumentLineInput => ({
    quantity: q(1),
    unitPrice: p(price),
    vatRate: pct(20),
    otv: { kind: "percent", rate: pct(220), code: "0073" },
  });
  const plain = (price: number): DocumentLineInput => ({
    quantity: q(1),
    unitPrice: p(price),
    vatRate: pct(20),
  });

  test("the reported case: 1,41 TL at 220 % next to two plain lines, rateTotal: the ÖTV takes the kuruş", () => {
    // 1,41 TL: 23,5 → 24 kuruş of VAT, 117 left, base round(117 ÷ 3,2) = 37, ÖTV 80. The rate's
    // total wants a kuruş less of VAT here; it went to the base (38, where round(38 × 2,2) = 84
    // against an ÖTV of 80) and now goes to the ÖTV: base 37, ÖTV 81, round(37 × 2,2) = 81.
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [car(1.41), plain(0.01), plain(0.03)],
    });
    expect(result.lines[0]).toMatchObject({
      base: 37,
      otv: 81,
      vat: 23,
      vatAdjustment: -1,
      total: 141,
    });
    expect(result.taxes.find((x) => x.type === "otv")).toMatchObject({
      base: 37,
      rate: pct(220),
      amount: 81,
    });
    expect(result.issues).toEqual([]);
  });

  test("a kuruş more of VAT comes off the ÖTV, and off the base when the ÖTV has none", () => {
    // 1,46 TL: 24,33 → 24 of VAT, 122 left, base 38, ÖTV 84. Three such lines: 438 → 73 of VAT
    // where the lines have 72, so one gives a kuruş of ÖTV.
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [car(1.46), car(1.46), car(1.46)],
    });
    expect(result.lines.map((x) => [x.base, x.otv, x.vat])).toEqual([
      [38, 84, 24],
      [38, 84, 24],
      [38, 83, 25],
    ]);
    // ÖTV 0 % has no ÖTV to give: the base gives it, as before.
    const zero = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [1, 2, 3].map(() => ({
        ...plain(0.34),
        otv: { kind: "percent" as const, rate: 0 as Pct2, code: "0071" },
      })),
    });
    // 0,34 TL: 5,67 → 6 of VAT; three: 102 → 17 of VAT against 18, a kuruş less: a 0 % ÖTV is
    // no tax and never takes it, so the base does (28 → 29).
    expect(zero.lines.map((x) => [x.base, x.otv, x.vat])).toEqual([
      [28, 0, 6],
      [28, 0, 6],
      [29, 0, 5],
    ]);
    const more = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [1, 2, 3].map(() => ({
        ...plain(0.26),
        otv: { kind: "percent" as const, rate: 0 as Pct2, code: "0071" },
      })),
    });
    // 0,26 TL: 4,33 → 4 of VAT; three: 78 → 13 against 12, a kuruş more: no ÖTV to give, the
    // base does.
    expect(more.lines.map((x) => [x.base, x.otv, x.vat])).toEqual([
      [22, 0, 4],
      [22, 0, 4],
      [21, 0, 5],
    ]);
    expect(more.issues).toEqual([]);
  });

  test("random documents with ÖTV up to 500 %: the row's gap stays within its bound", () => {
    const random = seeded(2_026_111_207);
    let worstLine = 0;
    let worstRateTotal = 0;
    for (let n = 0; n < 2000; n += 1) {
      const lines = Array.from({ length: random.int(1, 6) }, () => {
        const withOtv = random.int(0, 3) !== 0;
        const withTax = random.int(0, 2) === 0;
        const otvRate =
          random.int(0, 3) === 0
            ? 22_000
            : random.int(0, 1) === 0
              ? random.int(0, 3000)
              : random.int(0, 50_000);
        return {
          quantity: q(random.int(1, 3)),
          unitPrice: p(
            random.int(0, 1) === 0
              ? random.int(0, 500) / 100
              : random.int(0, 2_000_000) / 100
          ),
          vatRate: random.pick([pct(1), pct(10), pct(20)]),
          ...(withOtv
            ? {
                otv: {
                  kind: "percent" as const,
                  rate: otvRate as Pct2,
                  code: "0073",
                },
              }
            : {}),
          ...(withTax
            ? {
                otherTaxes: [
                  {
                    kind: "percent" as const,
                    code: "8001",
                    rate: random.int(0, 2000) as Pct2,
                    inVatBase: true,
                  },
                ],
              }
            : {}),
        };
      });
      const documentDiscount =
        random.int(0, 3) === 0 ? { rate: random.int(0, 3000) as Pct2 } : null;
      for (const vatRounding of ["line", "rateTotal"] as const) {
        const result = calculateDocument({
          date: DAY,
          pricesIncludeVat: true,
          vatRounding,
          documentDiscount,
          lines,
        });
        const perLine = calculateDocument({
          date: DAY,
          pricesIncludeVat: true,
          documentDiscount,
          lines,
        });
        result.lines.forEach((x, i) => {
          const input = lines[i] as (typeof lines)[number];
          const inVat = x.otherTaxes[0]?.amount ?? 0;
          // The price holds the line as entered, and nothing goes below zero.
          expect(x.base + x.otv + inVat + x.vat).toBe(
            x.net - x.allocatedDiscount
          );
          expect(x.base).toBeGreaterThanOrEqual(0);
          expect(x.otv).toBeGreaterThanOrEqual(0);
          if (input.otv === undefined) return;
          const taxRate = input.otherTaxes?.[0]?.rate ?? 0;
          const gap = Math.abs(
            x.otv - percentOf(asKurus(x.base), input.otv.rate)
          );
          const limit = bound(
            input.otv.rate + taxRate,
            input.otherTaxes === undefined ? 0 : 1,
            vatRounding === "rateTotal"
          );
          expect(gap).toBeLessThanOrEqual(limit);
          if (input.otv.rate === 22_000 && input.otherTaxes === undefined) {
            if (vatRounding === "line") worstLine = Math.max(worstLine, gap);
            else worstRateTotal = Math.max(worstRateTotal, gap);
          }
          // The kuruş moves in the ÖTV or in the base, never both. A 0 % ÖTV never takes it;
          // another takes it only when its row ends nearer round(matrah × oran) than a moved
          // base would leave it, or when the base has no kuruş to give.
          const before = perLine.lines[i] as (typeof perLine.lines)[number];
          const step = x.vatAdjustment;
          if (input.otv.rate === 0) expect(x.otv).toBe(0);
          if (x.otv === before.otv) {
            expect(x.base).toBe(before.base - step);
          } else {
            expect(x.otv).toBe(before.otv - step);
            expect(x.base).toBe(before.base);
            const otvRate = input.otv.rate;
            const gapOf = (otv: number, base: number): number =>
              Math.abs(otv - percentOf(asKurus(base), otvRate));
            expect(
              before.base - step < 0 ||
                gapOf(x.otv, x.base) < gapOf(before.otv, before.base - step)
            ).toBe(true);
          }
        });
        if (vatRounding === "rateTotal") {
          for (const rate of new Set(result.lines.map((x) => x.vatRate))) {
            if (rate === 0) continue;
            const group = result.lines.filter((x) => x.vatRate === rate);
            const total = group.reduce(
              (all, x) =>
                all + x.base + x.otv + (x.otherTaxes[0]?.amount ?? 0) + x.vat,
              0
            );
            expect(group.reduce((all, x) => all + x.vat, 0)).toBe(
              vatOfGross(asKurus(total), rate)
            );
          }
        }
        const otvRows = result.taxes.filter((x) => x.type === "otv");
        expect(otvRows.reduce((all, x) => all + x.amount, 0)).toBe(
          result.otvTotal
        );
        expect(result.issues).toEqual([]);
      }
    }
    expect(worstLine).toBeLessThanOrEqual(2);
    expect(worstRateTotal).toBeLessThanOrEqual(3);
    expect(worstRateTotal).toBeGreaterThan(worstLine - 1);
  });
});
