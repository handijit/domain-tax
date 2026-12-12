import { asKurus, asPct2, asPrice4, asQty4 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import { addVat, calculateDocument, removeVat, vatOfGross } from "../lib/index";
import { seeded } from "./support/units";

// Parity with Stok Takip Programı 1.0 (programs/stok-takip-programi at 7b03140, "chore(release):
// 1.0.0"), whose documents migrate to this calculation. Its scales were older: quantities in
// thousandths (`quantity_milli`), prices and amounts in kuruş, VAT rates as whole percents; the
// data contract's migration (§10.2) multiplies quantities by 10 and prices by 100, which leaves
// every product the same (qty4 × price4 / 10⁶ = qtyMilli × kuruş / 10³).

type StokLine = {
  enteredMilli: number;
  unitPrice: number | null;
  vatRate: number | null;
};

/**
 * Stok Takip 1.0's document totals, copied from `src/main/engine/services/document.service.ts`
 * (`totalsOf`) and `src/renderer/src/helpers/document.helper.ts` (`computeTotals`), which round
 * alike: the line's amount, then each line's VAT; with prices that include VAT the VAT comes out
 * of the gross and the subtotal is what is left.
 */
const stokTotals = (lines: readonly StokLine[], pricesIncludeVat: boolean) => {
  let subtotal = 0;
  let vat = 0;
  for (const line of lines) {
    if (line.unitPrice === null) continue;
    const amount = Math.round((line.enteredMilli * line.unitPrice) / 1000);
    const rate = line.vatRate ?? 0;
    if (pricesIncludeVat) {
      const lineVat = Math.round((amount * rate) / (100 + rate));
      subtotal += amount - lineVat;
      vat += lineVat;
    } else {
      subtotal += amount;
      vat += Math.round((amount * rate) / 100);
    }
  }
  return { subtotal, vat, grand: subtotal + vat };
};

/** Stok Takip's price helpers (`src/shared/helpers/price.helper.ts`), kuruş and whole percents. */
const withVat = (net: number, vatRate: number): number =>
  Math.round((net * (100 + vatRate)) / 100);
const netUnitPrice = (
  unitPrice: number,
  vatRate: number,
  includesVat: boolean
): number =>
  includesVat ? Math.round((unitPrice * 100) / (100 + vatRate)) : unitPrice;

/** The same lines through `calculateDocument`, in the contract's scales; unpriced lines left out. */
const ours = (lines: readonly StokLine[], pricesIncludeVat: boolean) => {
  const result = calculateDocument({
    date: "2026-11-12",
    pricesIncludeVat,
    lines: lines
      .filter((line) => line.unitPrice !== null)
      .map((line) => ({
        quantity: asQty4(line.enteredMilli * 10),
        unitPrice: asPrice4((line.unitPrice as number) * 100),
        vatRate: asPct2((line.vatRate ?? 0) * 100),
        exemptionCode: line.vatRate ? null : "351",
      })),
  });
  return {
    subtotal: result.base,
    vat: result.vatTotal,
    grand: result.grandTotal,
  };
};

const both = (lines: readonly StokLine[], pricesIncludeVat = false) => {
  expect(ours(lines, pricesIncludeVat)).toEqual(
    stokTotals(lines, pricesIncludeVat)
  );
  return ours(lines, pricesIncludeVat);
};

describe("parity with Stok Takip 1.0: its own test cases", () => {
  test("tests/unit/engine/document-vat.test.ts: prices before VAT by default", () => {
    expect(
      both([{ enteredMilli: 3000, unitPrice: 1000, vatRate: 20 }])
    ).toEqual({
      subtotal: 3000,
      vat: 600,
      grand: 3600,
    });
  });

  test("document-vat.test.ts: VAT taken out of the gross amount", () => {
    expect(
      both(
        [
          { enteredMilli: 3000, unitPrice: 1000, vatRate: 20 },
          { enteredMilli: 1000, unitPrice: 999, vatRate: 8 },
        ],
        true
      )
    ).toEqual({ subtotal: 3425, vat: 574, grand: 3999 });
  });

  test("document-vat.test.ts: one line before VAT and with VAT", () => {
    const one = [{ enteredMilli: 1000, unitPrice: 1200, vatRate: 20 }];
    expect(both(one)).toMatchObject({ subtotal: 1200, grand: 1440 });
    expect(both(one, true)).toMatchObject({ subtotal: 1000, grand: 1200 });
  });

  test("tests/unit/document.helper.test.ts: amount per line, then VAT per line, a half kuruş up", () => {
    expect(
      both([
        { enteredMilli: 3333, unitPrice: 333, vatRate: 20 },
        { enteredMilli: 1000, unitPrice: 1, vatRate: 50 },
        { enteredMilli: 1000, unitPrice: null, vatRate: 20 },
      ])
    ).toEqual({ subtotal: 1111, vat: 223, grand: 1334 });
  });

  test("document.helper.test.ts: a zero rate with prices that include VAT", () => {
    expect(
      both([{ enteredMilli: 3000, unitPrice: 1000, vatRate: 0 }], true)
    ).toEqual({
      subtotal: 3000,
      vat: 0,
      grand: 3000,
    });
  });

  test("tests/unit/purchase.helper.test.ts: 2,5 × 12,34 at %10", () => {
    expect(
      both([{ enteredMilli: 2500, unitPrice: 1234, vatRate: 10 }])
    ).toEqual({
      subtotal: 3085,
      vat: 309,
      grand: 3394,
    });
  });

  test("tests/unit/engine/purchase.test.ts: an order of two lines", () => {
    expect(
      both([
        { enteredMilli: 10_000, unitPrice: 1500, vatRate: 20 },
        { enteredMilli: 5000, unitPrice: 2000, vatRate: 20 },
      ])
    ).toEqual({ subtotal: 25_000, vat: 5000, grand: 30_000 });
  });

  test("tests/unit/engine/card-price-vat.test.ts: the price helpers", () => {
    expect(addVat(asKurus(10_000), asPct2(2000))).toBe(withVat(10_000, 20));
    expect(addVat(asKurus(10_000), asPct2(2000))).toBe(12_000);
    expect(addVat(asKurus(999), asPct2(1800))).toBe(1179);
    expect(removeVat(asPrice4(1_200_000), asPct2(2000))).toBe(1_000_000);
    expect(removeVat(asKurus(12_000), asPct2(2000))).toBe(
      netUnitPrice(12_000, 20, true)
    );
    // A box of 12 at 132,00 TL with %10 VAT: 120,00 TL net (card-price-vat.test.ts).
    expect(removeVat(asKurus(13_200), asPct2(1000))).toBe(12_000);
    // cardPriceFor(450, 1000, 20, true) and the 12-piece box, 5.400 net → 6.480.
    expect(addVat(asKurus(450), asPct2(2000))).toBe(540);
    expect(addVat(asKurus(5400), asPct2(2000))).toBe(6480);
    expect(vatOfGross(asKurus(3000), asPct2(2000))).toBe(500);
  });
});

describe("parity with Stok Takip 1.0: any document", () => {
  const RATES = [0, 1, 8, 10, 18, 20, 50];

  test("2.000 random documents give the same subtotal, VAT and total in both modes", () => {
    const random = seeded(20_261_112);
    for (let n = 0; n < 2000; n += 1) {
      const lines = Array.from({ length: random.int(1, 6) }, () => ({
        enteredMilli: random.int(0, 250_000),
        unitPrice: random.pick([
          null,
          random.int(0, 9),
          random.int(0, 2_500_000),
        ]),
        vatRate: random.pick(RATES),
      }));
      both(lines, false);
      both(lines, true);
    }
  });

  test("the price helpers agree on every amount and rate tried", () => {
    const random = seeded(7346);
    for (let n = 0; n < 5000; n += 1) {
      const amount = random.int(0, 10_000_000);
      const rate = random.pick(RATES);
      expect(addVat(asKurus(amount), asPct2(rate * 100))).toBe(
        withVat(amount, rate)
      );
      expect(removeVat(asKurus(amount), asPct2(rate * 100))).toBe(
        netUnitPrice(amount, rate, true)
      );
    }
  });
});
