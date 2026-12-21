import { createHash } from "node:crypto";

import { describe, expect, test } from "vitest";

import { calculateDocument, TAX_TEXTS } from "../lib/index";
import type { DocumentInput, DocumentLineInput } from "../lib/index";
import { randomDocument } from "./support/random-document";
import { p, pct, q, rate, seeded, tl } from "./support/units";

// The special VAT base (özel matrah): KDV Kanunu madde 23/e and 23/f, KDV Genel Uygulama Tebliği
// III/A-4.2 and 4.9, and GİB's OZELMATRAH e-invoice rules (docs/SOURCES.md).

const DATE = "2026-12-22";

const document = (
  lines: readonly DocumentLineInput[],
  rest: Partial<DocumentInput> = {}
) => calculateDocument({ date: DATE, lines, ...rest });

/** One piece at a price, with a special base under a code. */
const piece = (
  price: number,
  base: number,
  code: string | null = "805",
  vatRate = 20
): DocumentLineInput => ({
  quantity: q(1),
  unitPrice: p(price),
  vatRate: pct(vatRate),
  exemptionCode: code,
  specialVatBase: tl(base),
});

const codesOf = (result: ReturnType<typeof calculateDocument>) =>
  result.issues.map((issue) => issue.code);

describe("a line with a special VAT base", () => {
  test("a bracelet: VAT only on what the bullion's value leaves", () => {
    const result = document([piece(50_000, 8_000)]);
    expect(result.issues).toEqual([]);
    expect(result.lines[0]).toMatchObject({
      base: tl(50_000),
      vatBase: tl(8_000),
      outsideVatBase: tl(42_000),
      vat: tl(1_600),
      total: tl(51_600),
      exemptionCode: "805",
    });
    expect(result.taxes).toEqual([
      {
        type: "kdv",
        code: "0015",
        rate: pct(20),
        numerator: null,
        denominator: null,
        exemptionCode: "805",
        base: tl(8_000),
        outsideVatBase: tl(42_000),
        amount: tl(1_600),
        adjustment: 0,
      },
    ]);
    expect(result.base).toBe(tl(50_000));
    expect(result.grandTotal).toBe(tl(51_600));
  });

  test("the tebliğ's second-hand vehicle (III/A-4.9, example 1)", () => {
    // Bought for 32.000 TL, sold for 40.000 TL before VAT: 8.000 × 0,18 = 1.440 TL.
    const result = document([piece(40_000, 40_000 - 32_000, "812", 18)]);
    expect(result.vatTotal).toBe(tl(1_440));
    expect(result.issues).toEqual([]);
  });

  test("with VAT inside the price the base is still the one given", () => {
    const result = document([piece(51_600, 8_000)], { pricesIncludeVat: true });
    expect(result.issues).toEqual([]);
    expect(result.lines[0]).toMatchObject({
      base: tl(50_000),
      vatBase: tl(8_000),
      outsideVatBase: tl(42_000),
      vat: tl(1_600),
      total: tl(51_600),
    });
  });

  test("zero is a base: the line has no VAT", () => {
    const result = document([piece(42_000, 0)]);
    expect(result.vatTotal).toBe(0);
    expect(result.taxes[0]).toMatchObject({
      base: 0,
      outsideVatBase: tl(42_000),
      exemptionCode: "805",
    });
    expect(result.issues).toEqual([]);
  });

  test("lines of one rate and code are one row, apart from the rate's other lines", () => {
    const ordinary = {
      quantity: q(1),
      unitPrice: p(100),
      vatRate: pct(20),
    };
    const result = document([
      piece(1_000, 200),
      ordinary,
      piece(500, 50),
      piece(300, 30, "808"),
      { ...ordinary, exemptionCode: "805" },
    ]);
    expect(
      result.taxes.map((row) => [
        row.exemptionCode,
        row.base,
        row.outsideVatBase,
        row.amount,
      ])
    ).toEqual([
      [null, tl(200), undefined, tl(40)],
      ["805", tl(250), tl(1_250), tl(50)],
      ["808", tl(30), tl(270), tl(6)],
    ]);
  });

  test("a foreign currency document converts its totals as any other", () => {
    const result = document([piece(500, 80)], {
      currency: "USD",
      rate: rate(40),
    });
    expect(result.inBase).toMatchObject({
      base: tl(20_000),
      vatTotal: tl(640),
      grandTotal: tl(20_640),
    });
  });
});

describe("discounts", () => {
  test("the base is given after the line's own discounts", () => {
    const result = document([
      { ...piece(50_000, 5_500), discountRates: [pct(5)] },
    ]);
    expect(result.lines[0]).toMatchObject({
      net: tl(47_500),
      vatBase: tl(5_500),
      outsideVatBase: tl(42_000),
      vat: tl(1_100),
    });
  });

  test("a document discount comes off the base whole: the bullion's value stays", () => {
    const result = document([piece(50_000, 8_000)], {
      documentDiscount: { amount: tl(1_000) },
    });
    expect(result.issues).toEqual([]);
    expect(result.lines[0]).toMatchObject({
      base: tl(49_000),
      vatBase: tl(7_000),
      outsideVatBase: tl(42_000),
      vat: tl(1_400),
    });
  });

  test("the same with VAT inside the price", () => {
    const result = document([piece(51_600, 8_000)], {
      pricesIncludeVat: true,
      documentDiscount: { amount: tl(1_200) },
    });
    expect(result.lines[0]).toMatchObject({
      base: tl(49_000),
      vatBase: tl(7_000),
      outsideVatBase: tl(42_000),
      vat: tl(1_400),
      total: tl(50_400),
    });
  });

  test("a document discount above the base is an issue, never a negative base", () => {
    const result = document([piece(50_000, 800)], {
      documentDiscount: { amount: tl(1_000) },
    });
    expect(codesOf(result)).toEqual(["SPECIAL_BASE_DISCOUNT_TOO_LARGE"]);
    expect(result.lines[0]).toMatchObject({ vatBase: 0, vat: 0 });
  });
});

describe("refusals", () => {
  test("a base above the line's amount", () => {
    const result = document([piece(100, 100.01)]);
    expect(result.issues).toEqual([
      {
        code: "SPECIAL_BASE_TOO_LARGE",
        line: 0,
        field: "lines[0].specialVatBase",
        message: TAX_TEXTS.issues.SPECIAL_BASE_TOO_LARGE,
      },
    ]);
    expect(result.lines[0]?.vatBase).toBe(tl(100));
  });

  test("with VAT inside, a base that fits the price only without its VAT", () => {
    const over = document([piece(120, 100.01)], { pricesIncludeVat: true });
    expect(codesOf(over)).toEqual(["SPECIAL_BASE_TOO_LARGE"]);
    expect(over.lines[0]).toMatchObject({ base: tl(100), vat: tl(20) });
    const whole = document([piece(120, 100)], { pricesIncludeVat: true });
    expect(codesOf(whole)).toEqual([]);
  });

  test("a negative or fractional base is thrown", () => {
    const line = piece(100, 10);
    expect(() => document([{ ...line, specialVatBase: -1 as never }])).toThrow(
      RangeError
    );
    expect(() => document([{ ...line, specialVatBase: 1.5 as never }])).toThrow(
      TypeError
    );
  });

  test("no code, another group's code, an unknown code", () => {
    expect(codesOf(document([piece(100, 10, null)]))).toEqual([
      "SPECIAL_BASE_CODE_REQUIRED",
    ]);
    expect(codesOf(document([piece(100, 10, "555")]))).toEqual([
      "SPECIAL_BASE_CODE_REQUIRED",
    ]);
    expect(codesOf(document([piece(100, 10, "999")]))).toEqual([
      "EXEMPTION_UNKNOWN",
    ]);
  });

  test("withholding, which GİB's OZELMATRAH invoice may not hold", () => {
    const line = piece(100, 10);
    expect(
      codesOf(document([{ ...line, withholding: { code: "601" } }]))
    ).toEqual(["SPECIAL_BASE_WITH_WITHHOLDING"]);
  });

  test("ÖTV and another tax in the VAT base; one outside it goes", () => {
    const line = piece(100, 10);
    const other = { kind: "percent", rate: pct(1), code: "8001" } as const;
    expect(
      codesOf(
        document([
          { ...line, otv: { kind: "percent", rate: pct(20), code: "0074" } },
        ])
      )
    ).toEqual(["SPECIAL_BASE_WITH_TAX"]);
    expect(
      codesOf(
        document([{ ...line, otherTaxes: [{ ...other, inVatBase: true }] }])
      )
    ).toEqual(["SPECIAL_BASE_WITH_TAX"]);
    const outside = document([{ ...line, otherTaxes: [other] }]);
    expect(outside.issues).toEqual([]);
    expect(outside.lines[0]).toMatchObject({ otherTax: tl(1), vat: tl(2) });
  });
});

describe("random documents", () => {
  test("special lines balance in both VAT modes and roundings, with a document discount", () => {
    const { int, pick } = seeded(805);
    for (let round = 0; round < 4_000; round++) {
      const pricesIncludeVat = pick([true, false]);
      const lines = Array.from({ length: int(1, 5) }, () => {
        const amount = int(200, 5_000_000);
        const line = {
          quantity: q(1),
          unitPrice: p(amount / 100),
          vatRate: pct(pick([1, 10, 20])),
          exemptionCode: null,
        };
        return pick([true, true, false])
          ? {
              ...line,
              exemptionCode: pick(["805", "808", "812"]),
              specialVatBase: tl(int(0, Math.floor(amount / 1.3)) / 100),
            }
          : line;
      });
      const result = document(lines, {
        pricesIncludeVat,
        vatRounding: pick(["line", "rateTotal"]),
        documentDiscount: pick([null, { rate: pct(1) }]),
      });
      const refused = new Set(result.issues.map((issue) => issue.line));
      for (const issue of result.issues)
        expect(issue.code).toBe("SPECIAL_BASE_DISCOUNT_TOO_LARGE");
      result.lines.forEach((line, n) => {
        const given = (lines[n] as DocumentLineInput).specialVatBase;
        expect(line.total).toBe(line.base + line.vat);
        expect(line.vatBase).toBeGreaterThanOrEqual(0);
        expect(Math.abs(line.vatAdjustment)).toBeLessThanOrEqual(1);
        if (given === undefined || given === null) {
          expect(line).not.toHaveProperty("outsideVatBase");
          expect(line.vatBase).toBe(line.base);
          return;
        }
        expect((line.outsideVatBase as number) + line.vatBase).toBe(line.base);
        if (!pricesIncludeVat && !refused.has(n))
          expect(line.vatBase).toBe(given - line.allocatedDiscount);
        if (line.allocatedDiscount === 0 && line.vatAdjustment === 0)
          expect(line.vatBase).toBe(given);
        if (pricesIncludeVat)
          expect(line.total).toBe(line.net - line.allocatedDiscount);
      });
      if (result.vatRounding === "rateTotal" && !pricesIncludeVat)
        for (const row of result.taxes)
          expect(row.amount).toBe(
            Math.round((row.base * (row.rate as number)) / 10_000)
          );
    }
  });

  test("a document without a special base answers bit for bit as 1.1.0 did", () => {
    // The digest of the published 1.1.0's answers to these 3.000 documents: amounts, codes,
    // issues, the order and the set of the fields.
    const random = seeded(20_261_222);
    const digest = createHash("sha256");
    for (let round = 0; round < 3_000; round++)
      digest.update(JSON.stringify(calculateDocument(randomDocument(random))));
    expect(digest.digest("hex")).toBe(
      "e87f40d4a87f9ce849dccabd02c270523358442375a46748cd2fc03b78b93f93"
    );
  });

  test("a null base is none", () => {
    const line = {
      quantity: q(3),
      unitPrice: p(9.99),
      vatRate: pct(20),
      exemptionCode: "805",
    };
    expect(document([{ ...line, specialVatBase: null }])).toEqual(
      document([line])
    );
  });
});
