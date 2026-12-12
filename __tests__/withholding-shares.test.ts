import { WITHHOLDING_SHARES } from "@handijitcom/tr-codes";
import { describe, expect, test } from "vitest";

import { calculateDocument, validateTaxRule } from "../lib/index";
import type { DocumentLineInput, TaxRule } from "../lib/index";
import { p, pct, q, tl } from "./support/units";

// The shares a withholding code may carry are GİB's schematron's (`WithholdingTaxTypeWithPercent`),
// read from @handijitcom/tr-codes' `WITHHOLDING_SHARES`, the one copy an e-document writer is to
// read too. Neither the schematron nor the code list dates a share. A code must also be in the
// code list (`WithholdingTaxType`), which 650 is not: GİB refuses it whatever its share.

const withheld = (
  code: string,
  numerator?: number,
  denominator?: number
): DocumentLineInput => ({
  quantity: q(1),
  unitPrice: p(1000),
  vatRate: pct(20),
  withholding: {
    code,
    ...(numerator === undefined ? {} : { numerator }),
    ...(denominator === undefined ? {} : { denominator }),
  },
});

const on = (date: string, ...lines: DocumentLineInput[]) =>
  calculateDocument({ date, lines });

const codes = (result: { issues: readonly { code: string }[] }): string[] =>
  result.issues.map((issue) => issue.code);

describe("withholding shares: every share GİB accepts with the code", () => {
  test("a 2020 document with 601 at 3/10 is valid, as is 4/10; 5/10 is not", () => {
    const result = on(
      "2020-06-01",
      withheld("601", 3, 10),
      withheld("601", 4, 10),
      withheld("601", 5, 10)
    );
    expect(result.lines.map((line) => line.withholding)).toEqual([
      tl(60),
      tl(80),
      tl(100),
    ]);
    expect(result.issues.map((x) => [x.code, x.line])).toEqual([
      ["WITHHOLDING_FRACTION_MISMATCH", 2],
    ]);
  });

  test("the other codes the schematron pairs with a second share", () => {
    for (const [code, tenths] of [
      ["603", 5],
      ["609", 5],
      ["612", 7],
      ["613", 7],
      ["615", 5],
      ["627", 4],
    ] as const) {
      expect(codes(on("2026-11-12", withheld(code, tenths, 10))), code).toEqual(
        []
      );
    }
  });

  test("650 is refused whatever its share: GİB's code check lacks it; the share is still applied", () => {
    for (const tenths of [2, 3, 5, 7, 9]) {
      const result = on("2020-06-01", withheld("650", tenths, 10));
      expect(codes(result), String(tenths)).toEqual([
        "WITHHOLDING_CODE_REJECTED",
      ]);
      expect(result.lines[0]).toMatchObject({
        withholdingCode: "650",
        withholdingNumerator: tenths,
        withholdingDenominator: 10,
        withholding: tl(20 * tenths),
      });
    }
    const missing = on("2026-11-12", withheld("650"));
    expect(missing.lines[0]).toMatchObject({
      withholdingCode: "650",
      withholdingNumerator: null,
      withholding: 0,
    });
    expect(codes(missing)).toEqual(["WITHHOLDING_CODE_REJECTED"]);
  });

  test("every pair of tr-codes' WITHHOLDING_SHARES passes, in its own spelling or reduced; 650's are refused", () => {
    for (const share of WITHHOLDING_SHARES) {
      const result = on(
        "2026-11-12",
        withheld(share.withholdingCode, share.numerator, share.denominator),
        withheld(
          share.withholdingCode,
          share.numerator * 10,
          share.denominator * 10
        )
      );
      expect(codes(result), share.code).toEqual(
        share.withholdingCode === "650"
          ? ["WITHHOLDING_CODE_REJECTED", "WITHHOLDING_CODE_REJECTED"]
          : []
      );
    }
    expect(WITHHOLDING_SHARES).toHaveLength(64);
  });
});

describe("withholding shares in a dated tax rule", () => {
  const rule = (extra: Partial<TaxRule>): TaxRule => ({
    scope: "fatura",
    condition: "yapım",
    name: "Yapım işi",
    vatRate: pct(20),
    stopajRate: null,
    withholdingCode: "601",
    validFrom: "2020-01-01",
    validTo: "2021-02-28",
    ...extra,
  });

  test("a rule keeps the share it was in force with, among GİB's", () => {
    expect(
      validateTaxRule(
        rule({ withholdingNumerator: 3, withholdingDenominator: 10 })
      )
    ).toEqual([]);
    expect(validateTaxRule(rule({}))).toEqual([]);
  });

  test("a share GİB does not accept, 650 with or without a share, a share without a code", () => {
    const fields = (extra: Partial<TaxRule>) =>
      validateTaxRule(rule(extra)).map((x) => x.field);
    expect(
      fields({ withholdingNumerator: 5, withholdingDenominator: 10 })
    ).toEqual(["withholdingShare"]);
    expect(fields({ withholdingCode: "650" })).toEqual(["withholdingCode"]);
    expect(
      fields({
        withholdingCode: "650",
        withholdingNumerator: 5,
        withholdingDenominator: 10,
      })
    ).toEqual(["withholdingCode"]);
    expect(
      fields({
        withholdingCode: null,
        withholdingNumerator: 3,
        withholdingDenominator: 10,
      })
    ).toEqual(["withholdingShare"]);
    expect(
      fields({ withholdingNumerator: 3, withholdingDenominator: null })
    ).toEqual(["withholdingShare"]);
    expect(
      fields({ withholdingNumerator: 11, withholdingDenominator: 10 })
    ).toEqual(["withholdingShare"]);
    expect(
      fields({ withholdingNumerator: 1.5, withholdingDenominator: 10 })
    ).toEqual(["withholdingShare"]);
  });
});
