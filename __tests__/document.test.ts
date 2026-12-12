import { asKurus } from "@handijitcom/decimal";
import type { Pct2 } from "@handijitcom/decimal";
import { describe, expect, test } from "vitest";

import { calculateDocument } from "../lib/index";
import type { DocumentLineInput } from "../lib/index";
import { p, pct, q, rate, tl } from "./support/units";

const DAY = "2026-11-12";

/** A line at %20 VAT unless told otherwise. */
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

const codes = (result: { issues: readonly { code: string }[] }): string[] =>
  result.issues.map((issue) => issue.code);

describe("calculateDocument: the engine specification's scenarios", () => {
  test("scenario 1: two lines, a line discount, two rates", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(10, 125.5, { discountRates: [pct(10)] }),
        line(3, 80, { vatRate: pct(10) }),
      ],
    });
    expect(result.lines.map((x) => x.base)).toEqual([tl(1129.5), tl(240)]);
    expect(result.lines.map((x) => x.vat)).toEqual([tl(225.9), tl(24)]);
    expect(result).toMatchObject({
      currency: "TRY",
      minorDigits: 2,
      lineTotal: tl(1495),
      lineDiscountTotal: tl(125.5),
      discountTotal: tl(125.5),
      base: tl(1369.5),
      vatTotal: tl(249.9),
      grandTotal: tl(1619.4),
      payable: tl(1619.4),
      inBase: null,
      issues: [],
    });
    expect(result.taxes).toEqual([
      expect.objectContaining({
        type: "kdv",
        code: "0015",
        rate: pct(10),
        amount: tl(24),
      }),
      expect.objectContaining({
        type: "kdv",
        code: "0015",
        rate: pct(20),
        amount: tl(225.9),
      }),
    ]);
  });

  test("scenario 2: a withheld service, the share from GİB's code", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [line(1, 10_000, { withholding: { code: "602" } })],
    });
    expect(result).toMatchObject({
      vatTotal: tl(2000),
      withholdingTotal: tl(1800),
      grandTotal: tl(12_000),
      payable: tl(10_200),
      issues: [],
    });
    expect(result.lines[0]).toMatchObject({
      withholdingCode: "602",
      withholdingNumerator: 9,
      withholdingDenominator: 10,
    });
    expect(result.taxes[1]).toMatchObject({
      type: "tevkifat",
      code: "602",
      numerator: 9,
      denominator: 10,
      base: tl(2000),
      amount: tl(1800),
    });
  });

  test("scenario 2: without its code the document does not pass", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 10_000, {
          withholding: { code: " ", numerator: 9, denominator: 10 },
        }),
      ],
    });
    expect(result.payable).toBe(tl(10_200));
    expect(result.issues).toEqual([
      {
        code: "WITHHOLDING_CODE_REQUIRED",
        line: 0,
        field: "lines[0].withholding.code",
        message: "Tevkifatlı satıra tevkifat kodu girin.",
      },
    ]);
  });
});

describe("calculateDocument: discounts", () => {
  test("sequential line discounts multiply exactly and round once, then take the amount off", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 100, {
          discountRates: [pct(10), pct(5)],
          discountAmount: tl(0.5),
        }),
        line(1, 33.33, { discountRates: [pct(10), pct(10)] }),
      ],
    });
    // 100 × 0,9 × 0,95 = 85,50 − 0,50; 33,33 × 0,81 = 26,9973 → 27,00 (not 27,00 by two roundings
    // of 29,997 → 30,00 and 27,00 by luck).
    expect(result.lines.map((x) => x.net)).toEqual([tl(85), tl(27)]);
    expect(result.lines.map((x) => x.lineDiscount)).toEqual([tl(15), tl(6.33)]);
  });

  test("a document discount goes to the lines by their nets, the kuruş difference to the largest", () => {
    const result = calculateDocument({
      date: DAY,
      documentDiscount: { amount: tl(1) },
      lines: [line(1, 33.33), line(1, 33.34), line(1, 33.33)],
    });
    expect(result.lines.map((x) => x.allocatedDiscount)).toEqual([
      tl(0.33),
      tl(0.34),
      tl(0.33),
    ]);
    expect(result).toMatchObject({
      documentDiscount: tl(1),
      discountTotal: tl(1),
      base: tl(99),
    });
  });

  test("a document discount rate is taken of the nets' total once", () => {
    const result = calculateDocument({
      date: DAY,
      documentDiscount: { rate: pct(10) },
      lines: [line(1, 50), line(1, 30), line(1, 20)],
    });
    expect(result.documentDiscount).toBe(tl(10));
    expect(result.lines.map((x) => x.allocatedDiscount)).toEqual([
      tl(5),
      tl(3),
      tl(2),
    ]);
    expect(result.vatTotal).toBe(tl(18));
  });

  test("a discount larger than what it is taken from stops at zero, with an issue", () => {
    const tooMuchOnLine = calculateDocument({
      date: DAY,
      lines: [line(1, 10, { discountAmount: tl(20) }), line(1, 5)],
    });
    expect(tooMuchOnLine.lines[0]).toMatchObject({ net: 0, base: 0, vat: 0 });
    expect(codes(tooMuchOnLine)).toEqual(["LINE_DISCOUNT_TOO_LARGE"]);

    const tooMuchOnDocument = calculateDocument({
      date: DAY,
      documentDiscount: { amount: tl(50) },
      lines: [line(1, 10), line(1, 5)],
    });
    expect(tooMuchOnDocument).toMatchObject({
      documentDiscount: tl(15),
      base: 0,
      grandTotal: 0,
    });
    expect(codes(tooMuchOnDocument)).toEqual(["DOCUMENT_DISCOUNT_TOO_LARGE"]);
  });

  test("no discount: zero amount, an empty document, a null discount", () => {
    expect(
      calculateDocument({
        date: DAY,
        documentDiscount: { amount: asKurus(0) },
        lines: [line(1, 5)],
      }).lines[0]?.allocatedDiscount
    ).toBe(0);
    expect(
      calculateDocument({ date: DAY, documentDiscount: null, lines: [] })
    ).toMatchObject({ lineTotal: 0, grandTotal: 0, taxes: [], issues: [] });
  });
});

describe("calculateDocument: ÖTV and VAT", () => {
  test("a percent ÖTV is part of the VAT base", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 100, { otv: { kind: "percent", rate: pct(25), code: "0073" } }),
      ],
    });
    expect(result.lines[0]).toMatchObject({
      base: tl(100),
      otv: tl(25),
      vatBase: tl(125),
      vat: tl(25),
      total: tl(150),
    });
    expect(result.otvTotal).toBe(tl(25));
    expect(result.taxes[1]).toMatchObject({
      type: "otv",
      code: "0073",
      rate: pct(25),
    });
  });

  test("a fixed ÖTV is the quantity times the amount", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [line(3, 10, { otv: { kind: "fixed", perUnit: p(2.5) } })],
    });
    expect(result.lines[0]).toMatchObject({
      base: tl(30),
      otv: tl(7.5),
      vat: tl(7.5),
      total: tl(45),
    });
    expect(result.taxes[1]).toMatchObject({
      type: "otv",
      code: null,
      rate: null,
    });
  });

  test("VAT-inclusive prices: the VAT inside is rounded, the base and ÖTV are what is left", () => {
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      lines: [
        line(1, 150, { otv: { kind: "percent", rate: pct(25) } }),
        line(3, 15, { otv: { kind: "fixed", perUnit: p(2.5) } }),
        line(3, 10),
      ],
    });
    expect(result.lines.map(({ base, otv, vat }) => [base, otv, vat])).toEqual([
      [tl(100), tl(25), tl(25)],
      [tl(30), tl(7.5), tl(7.5)],
      [tl(25), 0, tl(5)],
    ]);
    expect(result.grandTotal).toBe(tl(225));
  });

  test("a fixed ÖTV above a VAT-inclusive amount is an issue", () => {
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      lines: [
        line(1, 1, { otv: { kind: "fixed", perUnit: p(5), code: "0073" } }),
      ],
    });
    expect(result.lines[0]).toMatchObject({ vat: 17, otv: tl(5), base: -417 });
    expect(codes(result)).toEqual(["OTV_EXCEEDS_AMOUNT"]);
  });

  test("rateTotal: each rate's VAT on its total base, the difference on its last line", () => {
    const lines = [
      line(1, 1.03, { vatRate: pct(18) }),
      line(1, 1.03, { vatRate: pct(18) }),
      line(1, 5, { vatRate: pct(10) }),
      line(1, 1.03, { vatRate: pct(18) }),
      line(1, 2, { vatRate: 0 as Pct2, exemptionCode: "301" }),
    ];
    const perLine = calculateDocument({ date: DAY, lines });
    expect(perLine.vatTotal).toBe(57 + 50);
    const perRate = calculateDocument({
      date: DAY,
      vatRounding: "rateTotal",
      lines,
    });
    expect(perRate.lines.map((x) => [x.vat, x.vatAdjustment])).toEqual([
      [19, 0],
      [19, 0],
      [50, 0],
      [18, -1],
      [0, 0],
    ]);
    expect(perRate).toMatchObject({
      vatRounding: "rateTotal",
      vatTotal: 56 + 50,
    });
    expect(perRate.taxes.find((x) => x.rate === pct(18))).toMatchObject({
      base: 309,
      amount: 56,
      adjustment: -1,
    });
  });

  test("rateTotal with VAT-inclusive prices moves the difference into the base", () => {
    const result = calculateDocument({
      date: DAY,
      pricesIncludeVat: true,
      vatRounding: "rateTotal",
      lines: [
        line(1, 1.03, { vatRate: pct(18) }),
        line(1, 1.03, { vatRate: pct(18) }),
        line(1, 1.03, { vatRate: pct(18) }),
      ],
    });
    expect(result.lines.map((x) => [x.base, x.vat])).toEqual([
      [87, 16],
      [87, 16],
      [88, 15],
    ]);
    expect(result).toMatchObject({ vatTotal: 47, grandTotal: 309 });
  });

  test("rule 9: a zero rate needs a valid exemption code", () => {
    const zero = 0 as Pct2;
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 1, { vatRate: zero }),
        line(1, 1, { vatRate: zero, exemptionCode: "  " }),
        line(1, 1, { vatRate: zero, exemptionCode: "9999" }),
        line(1, 1, { vatRate: zero, exemptionCode: "301" }),
        line(1, 1, { vatRate: zero, exemptionCode: "302" }),
      ],
    });
    expect(result.issues.map((x) => [x.code, x.line])).toEqual([
      ["EXEMPTION_REQUIRED", 0],
      ["EXEMPTION_REQUIRED", 1],
      ["EXEMPTION_UNKNOWN", 2],
    ]);
    // A zero-rate VAT row per exemption code, as the e-document's tax subtotals.
    expect(result.taxes.map((x) => x.exemptionCode)).toEqual([
      null,
      "301",
      "302",
      "9999",
    ]);
  });
});

describe("calculateDocument: withholding and stopaj", () => {
  test("a share given with its code must be the code's", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 100, {
          withholding: { code: "602", numerator: 5, denominator: 10 },
        }),
        line(1, 100, {
          withholding: { code: "602", numerator: 90, denominator: 100 },
        }),
        line(1, 100, { withholding: { code: "602" } }),
      ],
    });
    expect(result.lines.map((x) => x.withholding)).toEqual([
      tl(10),
      tl(18),
      tl(18),
    ]);
    expect(codes(result)).toEqual(["WITHHOLDING_FRACTION_MISMATCH"]);
    // 5/10 and 9/10 under one code are two rows; 90/100 is its own spelling of 9/10.
    expect(
      result.taxes.filter((x) => x.type === "tevkifat").map((x) => x.numerator)
    ).toEqual([5, 9, 90]);
  });

  test("an unknown code without a share withholds nothing, with an issue; no VAT, no withholding", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 100, { withholding: { code: "999" } }),
        line(1, 100, {
          vatRate: 0 as Pct2,
          exemptionCode: "301",
          withholding: { code: "602" },
        }),
        line(1, 100, { withholding: null }),
      ],
    });
    expect(result.withholdingTotal).toBe(0);
    expect(codes(result)).toEqual([
      "WITHHOLDING_UNKNOWN",
      "WITHHOLDING_WITHOUT_VAT",
    ]);
  });

  test("stopaj is taken on the base, under its code", () => {
    const result = calculateDocument({
      date: DAY,
      lines: [
        line(1, 1000, { vatRate: pct(20), stopajRate: pct(20) }),
        line(1, 500, { stopajRate: pct(20), stopajCode: "0011" }),
        line(1, 100, { stopajRate: null }),
      ],
    });
    expect(result.lines.map((x) => x.stopaj)).toEqual([tl(200), tl(100), 0]);
    expect(result).toMatchObject({
      stopajTotal: tl(300),
      grandTotal: tl(1920),
      payable: tl(1620),
    });
    expect(
      result.taxes.filter((x) => x.type === "stopaj").map((x) => x.code)
    ).toEqual(["0003", "0011"]);
  });
});

describe("calculateDocument: currencies", () => {
  test("a foreign document is in its currency's minor unit, with lira totals at its rate", () => {
    const result = calculateDocument({
      date: DAY,
      currency: "USD",
      rate: rate(34.5),
      lines: [line(1, 100)],
    });
    expect(result).toMatchObject({ grandTotal: 12_000, minorDigits: 2 });
    expect(result.inBase).toEqual({
      rate: rate(34.5),
      base: tl(3450),
      otvTotal: 0,
      otherTaxTotal: 0,
      vatTotal: tl(690),
      withholdingTotal: 0,
      stopajTotal: 0,
      grandTotal: tl(4140),
      payable: tl(4140),
    });
  });

  test("digits come from tr-codes: yen in whole units, gold without a minor unit", () => {
    expect(
      calculateDocument({
        date: DAY,
        currency: "JPY",
        rate: rate(0.22),
        lines: [line(3, 1250)],
      }).lineTotal
    ).toBe(3750);
    expect(
      calculateDocument({
        date: DAY,
        currency: "XAU",
        rate: rate(1),
        lines: [line(1, 7)],
      }).minorDigits
    ).toBe(0);
  });

  test("an unknown currency and a missing rate are issues", () => {
    const unknown = calculateDocument({
      date: DAY,
      currency: "ZZZ",
      lines: [line(1, 1)],
    });
    expect(unknown).toMatchObject({ minorDigits: 2, inBase: null });
    expect(codes(unknown)).toEqual(["CURRENCY_UNKNOWN"]);
    const noRate = calculateDocument({
      date: DAY,
      currency: "EUR",
      lines: [line(1, 1)],
    });
    expect(codes(noRate)).toEqual(["RATE_REQUIRED"]);
    expect(
      codes(
        calculateDocument({ date: DAY, currency: "EUR", rate: null, lines: [] })
      )
    ).toEqual(["RATE_REQUIRED"]);
  });

  test("a program's own words", () => {
    const result = calculateDocument(
      { date: DAY, lines: [line(1, 1, { vatRate: 0 as Pct2 })] },
      { texts: { issues: { EXEMPTION_REQUIRED: "İstisna?" } } }
    );
    expect(result.issues[0]?.message).toBe("İstisna?");
  });
});

describe("calculateDocument: numbers of the wrong kind are thrown", () => {
  const bad = (document: unknown, message: RegExp) =>
    expect(() => calculateDocument(document as never)).toThrow(message);

  test("the document's shape", () => {
    bad(null, /expected a document/);
    bad({ date: DAY, lines: {} }, /lines must be a list/);
    bad({ date: DAY, lines: [], vatRounding: "rate" }, /vatRounding/);
    bad({ date: DAY, lines: [null] }, /lines\[0\] must be an object/);
    bad(
      { date: DAY, currency: "USD", rate: 0, lines: [] },
      /rate must be at least 1/
    );
  });

  test("the lines' numbers", () => {
    bad(
      { date: DAY, lines: [{ ...line(1, 1), quantity: 1.5 }] },
      /quantity must be a safe integer/
    );
    bad(
      { date: DAY, lines: [{ ...line(1, 1), unitPrice: -1 }] },
      /unitPrice must be at least 0/
    );
    bad(
      { date: DAY, lines: [{ ...line(1, 1), vatRate: 10_001 }] },
      /at most 10000/
    );
    bad(
      { date: DAY, lines: [line(1, 1, { discountRates: ["5" as never] })] },
      /received string/
    );
    bad(
      { date: DAY, lines: [line(1, 1, { otv: { kind: "x" } as never })] },
      /otv.kind/
    );
    bad(
      {
        date: DAY,
        lines: [line(1, 1, { otv: { kind: "fixed", perUnit: -1 } as never })],
      },
      /perUnit/
    );
    bad(
      { date: DAY, lines: [line(1, 1, { exemptionCode: 301 as never })] },
      /a code must be a string/
    );
    bad(
      {
        date: DAY,
        lines: [
          line(1, 1, {
            withholding: { code: "602", numerator: 11, denominator: 10 },
          }),
        ],
      },
      /must not be above 1/
    );
    bad(
      {
        date: DAY,
        lines: [
          line(1, 1, {
            withholding: { code: "602", numerator: 1, denominator: 0 },
          }),
        ],
      },
      /denominator must be at least 1/
    );
    bad(
      { date: DAY, documentDiscount: { rate: 10_001 }, lines: [] },
      /documentDiscount.rate/
    );
  });
});
