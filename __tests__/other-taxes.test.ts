import { describe, expect, test } from "vitest";

import { calculateDocument } from "../lib/index";
import type { DocumentLineInput, OtherTaxInput } from "../lib/index";
import { p, pct, q, tl } from "./support/units";

// The engine specification's extension point (on-muhasebe-ve-finans §4.8, item 7): a package may
// define a new kind of tax, but not change the order of the calculation. A line's other taxes
// (`otherTaxes`, the breakdown's `diger`) are taken after its ÖTV, on its base, before its VAT;
// each says whether it enters the VAT base. Withholding stays on the VAT, stopaj on the base.

const DAY = "2026-11-12";

const line = (
  otherTaxes: readonly OtherTaxInput[],
  extra: Partial<DocumentLineInput> = {}
): DocumentLineInput => ({
  quantity: q(10),
  unitPrice: p(100),
  vatRate: pct(20),
  otherTaxes,
  ...extra,
});

describe("other taxes: a new kind of tax in the fixed order", () => {
  test("a percent tax outside the VAT base and a fixed one inside it", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(
          [
            { kind: "percent", code: "4080", rate: pct(7.5) },
            {
              kind: "fixed",
              code: "8001",
              perUnit: p(0.5),
              inVatBase: true,
            },
          ],
          { otv: { kind: "percent", rate: pct(10), code: "0074" } }
        ),
      ],
    });
    // Base 1.000; ÖTV 100; 4080: 75 on the base, not in the VAT base; 8001: 10 × 0,50 = 5, in
    // it. VAT on 1.000 + 100 + 5 = 1.105 → 221.
    expect(result.lines[0]).toMatchObject({
      base: tl(1000),
      otv: tl(100),
      otherTax: tl(80),
      vatBase: tl(1105),
      vat: tl(221),
      total: tl(1401),
      otherTaxes: [
        {
          code: "4080",
          rate: pct(7.5),
          inVatBase: false,
          base: tl(1000),
          amount: tl(75),
        },
        {
          code: "8001",
          rate: null,
          inVatBase: true,
          base: tl(1000),
          amount: tl(5),
        },
      ],
    });
    expect(result).toMatchObject({
      otherTaxTotal: tl(80),
      grandTotal: tl(1401),
      payable: tl(1401),
    });
    expect(
      result.taxes.map((x) => [x.type, x.code, x.rate, x.base, x.amount])
    ).toEqual([
      ["kdv", "0015", pct(20), tl(1105), tl(221)],
      ["otv", "0074", pct(10), tl(1000), tl(100)],
      ["diger", "4080", pct(7.5), tl(1000), tl(75)],
      ["diger", "8001", null, tl(1000), tl(5)],
    ]);
  });

  test("withholding stays on the VAT and stopaj on the base, whatever else a line carries", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(
          [{ kind: "percent", code: "4080", rate: pct(10), inVatBase: true }],
          {
            withholding: { code: "602" },
            stopajRate: pct(20),
          }
        ),
      ],
    });
    expect(result.lines[0]).toMatchObject({
      base: tl(1000),
      otherTax: tl(100),
      vat: tl(220),
      withholding: tl(198),
      stopaj: tl(200),
      total: tl(1320),
      payable: tl(922),
    });
  });

  test("VAT-inclusive prices hold the VAT, the ÖTV and the taxes inside the VAT base", () => {
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      lines: [
        {
          quantity: q(1),
          unitPrice: p(1320),
          vatRate: pct(20),
          otherTaxes: [
            { kind: "percent", code: "4080", rate: pct(10), inVatBase: true },
            { kind: "percent", code: "8004", rate: pct(2) },
          ],
        },
        {
          quantity: q(1),
          unitPrice: p(1206),
          vatRate: pct(20),
          otv: { kind: "fixed", perUnit: p(5) },
          otherTaxes: [
            { kind: "fixed", code: "8001", perUnit: p(0.5), inVatBase: true },
          ],
        },
        {
          quantity: q(1),
          unitPrice: p(1452),
          vatRate: pct(20),
          otv: { kind: "percent", rate: pct(10) },
          otherTaxes: [
            { kind: "percent", code: "4080", rate: pct(10), inVatBase: true },
          ],
        },
      ],
    });
    // 1.320 = (base + 10 % of it) × 1,2: VAT 220, base 1.000, 4080 100; 8004's 2 % on top.
    expect(result.lines[0]).toMatchObject({
      vat: tl(220),
      base: tl(1000),
      otherTax: tl(120),
      vatBase: tl(1100),
      total: tl(1340),
    });
    // 1.206: VAT 201; 1.005 = base + 5 ÖTV + 0,50 → base 999,50.
    expect(result.lines[1]).toMatchObject({
      vat: tl(201),
      otv: tl(5),
      otherTax: tl(0.5),
      base: tl(999.5),
      vatBase: tl(1005),
    });
    // 1.452: VAT 242; 1.210 = base × (1 + 10 % ÖTV + 10 % 4080) → base 1.008,33, 4080 100,83,
    // ÖTV the rest, 100,84.
    expect(result.lines[2]).toMatchObject({
      vat: tl(242),
      base: tl(1008.33),
      otherTax: tl(100.83),
      otv: tl(100.84),
      total: tl(1452),
    });
  });

  test("an other tax above a VAT-inclusive amount is an issue, as a fixed ÖTV is", () => {
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      lines: [
        {
          quantity: q(1),
          unitPrice: p(1),
          vatRate: pct(20),
          otherTaxes: [
            { kind: "fixed", code: "8001", perUnit: p(5), inVatBase: true },
          ],
        },
      ],
    });
    expect(result.issues.map((x) => [x.code, x.field])).toEqual([
      ["OTHER_TAX_EXCEEDS_AMOUNT", "lines[0].otherTaxes"],
    ]);
  });

  test("lira totals carry the other taxes", () => {
    const result = calculateDocument({
      date: DAY,
      currency: "EUR",
      rate: 40_000_000 as never,
      lines: [line([{ kind: "percent", code: "4080", rate: pct(5) }])],
    });
    expect(result.inBase).toMatchObject({
      otherTaxTotal: tl(2000),
      // 1.000 € of base, 50 € of 4080 and 200 € of VAT at 40 TL.
      grandTotal: tl(40_000 + 2000 + 8000),
    });
  });

  test("the built-in kinds cannot be passed as other taxes, nor an other tax of the wrong shape", () => {
    const run = (tax: unknown) => () =>
      calculateDocument({
        date: DAY,
        lines: [line([tax as OtherTaxInput])],
      });
    for (const code of ["0015", "0003", "0011", "0071", "0074", "9077"]) {
      expect(run({ kind: "percent", code, rate: pct(1) })).toThrow(
        new RangeError(
          `calculateDocument: lines[0].otherTaxes[0].code ${code} is a built-in tax: use the line's vatRate, otv or stopajRate`
        )
      );
    }
    expect(run({ kind: "percent", code: " ", rate: pct(1) })).toThrow(
      /otherTaxes\[0\]\.code must be a non-empty string/
    );
    expect(run({ kind: "percent", code: 4080, rate: pct(1) })).toThrow(
      TypeError
    );
    expect(run({ kind: "share", code: "4080" })).toThrow(
      /otherTaxes\[0\]\.kind must be "percent" or "fixed"/
    );
    expect(run({ kind: "percent", code: "4080", rate: 10_001 })).toThrow(
      RangeError
    );
    expect(run({ kind: "fixed", code: "4080", perUnit: -1 })).toThrow(
      RangeError
    );
    expect(
      run({ kind: "percent", code: "4080", rate: 1, inVatBase: "yes" })
    ).toThrow(/inVatBase must be a boolean/);
    expect(run(null)).toThrow(/otherTaxes\[0\] must be an object/);
    expect(() =>
      calculateDocument({
        date: DAY,
        lines: [{ ...line([]), otherTaxes: "4080" as never }],
      })
    ).toThrow(/otherTaxes must be a list/);
  });

  test("a line without other taxes has none and the totals are as before", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [{ quantity: q(1), unitPrice: p(100), vatRate: pct(20) }],
    });
    expect(result.lines[0]).toMatchObject({ otherTaxes: [], otherTax: 0 });
    expect(result).toMatchObject({ otherTaxTotal: 0, grandTotal: tl(120) });
    expect(result.taxes.map((x) => x.type)).toEqual(["kdv"]);
  });
});
