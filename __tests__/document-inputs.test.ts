import { describe, expect, test } from "vitest";

import { calculateDocument } from "../lib/index";
import type { DocumentInput, DocumentLineInput } from "../lib/index";
import { p, pct, q, tl } from "./support/units";

// What a program passes wrong is thrown where it was made (English, naming the field); what a
// user types wrong is an issue of the result (Turkish).

const DAY = "2026-11-12";

const line = (extra: Partial<DocumentLineInput> = {}): DocumentLineInput => ({
  quantity: q(1),
  unitPrice: p(100),
  vatRate: pct(20),
  ...extra,
});

const run =
  (input: Partial<DocumentInput>, ...lines: Partial<DocumentLineInput>[]) =>
  () =>
    calculateDocument({
      date: DAY,
      lines: lines.map((extra) => line(extra)),
      ...input,
    });

describe("calculateDocument: a program's mistakes are thrown", () => {
  test("a document that is not one, lines that are not a list", () => {
    expect(() => calculateDocument(null as never)).toThrow(
      new TypeError("calculateDocument: expected a document")
    );
    expect(run({ lines: "x" as never })).toThrow(
      new TypeError("calculateDocument: lines must be a list")
    );
    expect(run({ vatRounding: "kdv" as never })).toThrow(
      new RangeError(
        'calculateDocument: vatRounding must be "line" or "rateTotal"'
      )
    );
  });

  test("a date that is no calendar day, with or without a code to check on it", () => {
    for (const date of ["2026-02-30", "12.11.2026", "0000-01-01", ""]) {
      expect(run({ date }), date).toThrow(
        new TypeError(
          `calculateDocument: date must be a calendar day "YYYY-MM-DD", received ${JSON.stringify(date)}`
        )
      );
      expect(run({ date }, { exemptionCode: "301" }), date).toThrow(TypeError);
    }
    expect(run({ date: undefined as never })).toThrow(
      new TypeError(
        'calculateDocument: date must be a calendar day "YYYY-MM-DD", received undefined'
      )
    );
  });

  test("a hole in a list is a line, a rate or a tax that is not there", () => {
    expect(() =>
      // eslint-disable-next-line no-sparse-arrays
      calculateDocument({ date: DAY, lines: [line(), , line()] as never })
    ).toThrow(new TypeError("calculateDocument: lines[1] must be an object"));
    expect(
      // eslint-disable-next-line no-sparse-arrays
      run({}, { discountRates: [pct(10), , pct(10)] as never })
    ).toThrow(
      new TypeError(
        "calculateDocument: lines[0].discountRates[1] must be a safe integer, received undefined"
      )
    );
    expect(
      run(
        {},
        {
          // A list of two places with nothing in the second.
          otherTaxes: Object.assign(new Array(2), {
            0: { kind: "fixed", code: "8001", perUnit: p(1) },
          }) as never,
        }
      )
    ).toThrow(
      new TypeError(
        "calculateDocument: lines[0].otherTaxes[1] must be an object"
      )
    );
  });

  test("a list field that is not a list", () => {
    expect(run({}, { discountRates: "10" as never })).toThrow(
      new TypeError("calculateDocument: lines[0].discountRates must be a list")
    );
    expect(run({}, { otherTaxes: {} as never })).toThrow(
      new TypeError("calculateDocument: lines[0].otherTaxes must be a list")
    );
  });

  test("an other tax under a withholding's code: it is taken off what is paid, not added", () => {
    for (const code of ["9015", "4171", "601", " 825 ", "650"]) {
      expect(
        run({}, { otherTaxes: [{ kind: "percent", code, rate: pct(1) }] }),
        code
      ).toThrow(
        new RangeError(
          `calculateDocument: lines[0].otherTaxes[0].code ${code.trim()} is a withholding, which is taken off the amount paid, not added: use the line's withholding for VAT; this package withholds no other tax`
        )
      );
    }
  });

  test("an other tax of the wrong shape", () => {
    const tax = (value: unknown) => run({}, { otherTaxes: [value as never] });
    expect(tax(null)).toThrow(
      new TypeError(
        "calculateDocument: lines[0].otherTaxes[0] must be an object"
      )
    );
    expect(
      tax({ kind: "percent", code: "8001", rate: pct(1), inVatBase: 1 })
    ).toThrow(
      new TypeError(
        "calculateDocument: lines[0].otherTaxes[0].inVatBase must be a boolean"
      )
    );
    expect(tax({ kind: "fixed", code: "8001", perUnit: -1 })).toThrow(
      new RangeError(
        "calculateDocument: lines[0].otherTaxes[0].perUnit must be at least 0, received -1"
      )
    );
    expect(tax({ kind: "both", code: "8001" })).toThrow(
      new TypeError(
        'calculateDocument: lines[0].otherTaxes[0].kind must be "percent" or "fixed"'
      )
    );
  });

  test("an ÖTV of the wrong shape, a code that is no text, a rate below 1", () => {
    expect(run({}, { otv: { kind: "share" } as never })).toThrow(
      new TypeError(
        'calculateDocument: lines[0].otv.kind must be "percent" or "fixed"'
      )
    );
    expect(run({}, { otv: { kind: "fixed", perUnit: 1.5 } as never })).toThrow(
      new TypeError(
        "calculateDocument: lines[0].otv.perUnit must be a safe integer, received 1.5"
      )
    );
    expect(run({}, { exemptionCode: 301 as never })).toThrow(
      new TypeError("calculateDocument: a code must be a string or null")
    );
    expect(run({ currency: "USD", rate: 0 as never }, {})).toThrow(
      new RangeError("calculateDocument: rate must be at least 1, received 0")
    );
    expect(
      run({}, { withholding: { code: "601", numerator: 11, denominator: 10 } })
    ).toThrow(
      new RangeError(
        "calculateDocument: lines[0].withholding must not be above 1, received 11/10"
      )
    );
  });
});

describe("calculateDocument: no amount is a negative zero", () => {
  test("a -0 ÖTV rate, quantity or per-unit amount comes back as 0", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line({ otv: { kind: "percent", rate: -0 as never, code: "0074" } }),
        line({
          quantity: -0 as never,
          otv: { kind: "fixed", perUnit: -0 as never, code: "0073" },
          otherTaxes: [{ kind: "fixed", code: "8001", perUnit: -0 as never }],
        }),
      ],
    });
    const negativeZero = JSON.stringify(result, (_key, value: unknown) =>
      Object.is(value, -0) ? "-0" : value
    ).includes('"-0"');
    expect(negativeZero).toBe(false);
    expect(result.taxes.find((row) => row.code === "0074")?.rate).toBe(0);
    expect(result.grandTotal).toBe(tl(120));
  });
});

describe("calculateDocument: rateTotal moves a percent other tax outside the VAT base with its base", () => {
  test("a kuruş less of base takes the tax's share again, the price unchanged", () => {
    // 0,26 TL at %20 with VAT inside: 4,33 → 4 of VAT each; three lines 78 → 13 against 12, a
    // kuruş more of VAT, so one base gives a kuruş and its 10 % tax on top is taken again.
    const tax = { kind: "percent" as const, code: "4080", rate: pct(10) };
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [1, 2, 3].map(() =>
        line({ unitPrice: p(0.26), otherTaxes: [tax] })
      ),
    });
    expect(result.lines.map((x) => [x.base, x.vat, x.otherTax])).toEqual([
      [22, 4, 2],
      [22, 4, 2],
      [21, 5, 2],
    ]);
    const big = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [1, 2, 3].map(() =>
        line({
          unitPrice: p(1.46),
          otherTaxes: [
            { ...tax, rate: pct(50) },
            { kind: "fixed", code: "8001", perUnit: 1 as never },
          ],
        })
      ),
    });
    for (const x of big.lines) {
      expect(x.base + x.vat).toBe(x.net);
      expect(x.otherTaxes[0]?.amount).toBe(Math.round(x.base / 2));
    }
  });
});

describe("calculateDocument: rateTotal can push a base with nothing to give below zero", () => {
  test("three 0,08 TL lines whose fixed ÖTV takes all but the VAT: the issue comes with the kuruş", () => {
    // Each line: VAT 1 (1,33), ÖTV 7, base 0. The rate's VAT on 0,24 TL is 4, the lines hold
    // 3: a kuruş more, and no line has base to give, so the last takes it below zero.
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [1, 2, 3].map(() =>
        line({
          unitPrice: p(0.08),
          otv: { kind: "fixed", perUnit: p(0.07), code: "0073" },
        })
      ),
    });
    expect(result.lines.map((x) => [x.base, x.otv, x.vat])).toEqual([
      [0, 7, 1],
      [0, 7, 1],
      [-1, 7, 2],
    ]);
    expect(result.issues.map((x) => [x.code, x.line])).toEqual([
      ["OTV_EXCEEDS_AMOUNT", 2],
    ]);
  });
});
